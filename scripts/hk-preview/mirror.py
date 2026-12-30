#!/usr/bin/env python3
"""Publish verified snapshots to two independent, read-only preview origins."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import fcntl
import http.client
import io
import json
import os
from pathlib import Path
import re
import shutil
import socket
import ssl
import subprocess
import sys
import tarfile
import tempfile
import threading
import time

# On a preview host both reviewed files live in the same read-only directory.
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE if (HERE / "asset_tree.py").is_file() else HERE.parent / "edge"))
from asset_tree import (  # noqa: E402
    LIMIT, MIME, check_id, checked_name, game_files, inventory, release_id, require, sha, verified, write,
)

ROOT = Path("/srv/web-preview")
SITES = ("gomoku2d", "yupu")
CLIENT = threading.local()


def origin(site):
    require(site in SITES, "unknown site")
    return site + ".byebyebryan.com"


def manifest_path(version):
    require(re.fullmatch(r"\d+\.\d+\.\d+", version), "specify a numeric game release")
    return "docs/archive/v" + version.replace(".", "_") + "_release_manifest.json"


def local_plan(site, repo, revision, version):
    def git(*args):
        return subprocess.check_output(["git", "-C", str(repo), *args])
    rev = git("rev-parse", "--verify", "--end-of-options", revision + "^{commit}").decode().strip()
    if site == "gomoku2d":
        files = game_files(git("show", rev + ":" + manifest_path(version)))
    else:
        require(not version, "book version is its Git revision")
        files = {}
        for entry in git("ls-tree", "-r", "-z", rev, "--", "docs/").split(b"\0"):
            if not entry:
                continue
            attrs, name = entry.decode().split("\t", 1)
            mode, kind, oid = attrs.split()
            require(kind == "blob" and mode in ("100644", "100755") and name.startswith("docs/"),
                    "book contains a link or unexpected entry")
            data = git("cat-file", "blob", oid)
            files[checked_name(name[5:])] = len(data), sha(data)
        require(git("show", rev + ":docs/CNAME").decode().strip() == origin(site), "book CNAME changed")
    return dict(site=site, commit=rev, version=version, release=release_id(files), files=len(files))


def download(host, path, limit):
    """Use only the fixed public release sources. No redirects, cookies or credentials."""
    for attempt in range(3):
        client = getattr(CLIENT, "http", None)
        if client is None or client.host != host:
            if client:
                client.close()
            client = CLIENT.http = http.client.HTTPSConnection(host, timeout=20)
        try:
            client.request("GET", path, headers={"User-Agent": "static-release-check/1.0", "DNT": "1",
                                                "Accept-Encoding": "identity"})
            res = client.getresponse()
            if res.status >= 500:
                raise OSError("upstream unavailable")
            require(res.status == 200 and res.getheader("Content-Encoding", "identity") == "identity",
                    "source returned " + str(res.status) + " for " + path)
            data = res.read(limit + 1)
            require(len(data) <= limit, "source larger than declared")
            return data
        except (OSError, http.client.HTTPException):
            client.close()
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def fetch_game(stage, commit, version, target):
    data = download("raw.githubusercontent.com", "/byebyebryan/gomoku2d/" + commit +
                    "/" + manifest_path(version), 4 * 1024 * 1024)
    files = game_files(data)
    require(release_id(files) == target, "release manifest differs from local pin")

    def fetch(name):
        size, digest = files[name]
        body = download(origin("gomoku2d"), "/" + name, size)
        require(len(body) == size and sha(body) == digest, "live file mismatch: " + name)
        write(stage, name, body)

    with ThreadPoolExecutor(max_workers=6) as executor:
        list(executor.map(fetch, files))


def fetch_book(stage, commit):
    data = download("codeload.github.com", "/byebyebryan/yupu/tar.gz/" + commit, LIMIT)
    prefix = "yupu-" + commit + "/docs/"
    remaining = LIMIT
    with tarfile.open(fileobj=io.BytesIO(data), mode="r|gz") as tf:
        for item in tf:
            if item.isdir() or not item.name.startswith(prefix):
                continue
            name = checked_name(item.name[len(prefix):])
            require(item.type in (tarfile.REGTYPE, tarfile.AREGTYPE) and 0 <= item.size <= remaining,
                    "expected bounded regular files only")
            body = tf.extractfile(item).read()
            require(len(body) == item.size, "truncated file")
            remaining -= len(body)
            write(stage, name, body)


def prepare(base, site, commit, version, target):
    require(re.fullmatch(r"[a-f0-9]{40}", commit), "expected a full Git commit")
    releases = base / "releases"
    releases.mkdir(exist_ok=True)
    dest = releases / check_id(target)
    if dest.exists():
        return verified(dest, target)
    stage = Path(tempfile.mkdtemp(dir=base, prefix=".stage-"))
    try:
        if site == "gomoku2d":
            fetch_game(stage, commit, version, target)
        else:
            require(not version and site == "yupu", "invalid book source")
            fetch_book(stage, commit)
        files = verified(stage, target)
        stage.chmod(0o755)
        stage.rename(dest)
        return files
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def current(base):
    ptr = base / "current"
    if not ptr.is_symlink():
        require(not ptr.exists(), "unmanaged web root")
        return "empty"
    link = os.readlink(ptr)
    require(re.fullmatch(r"releases/[0-9a-f]{64}", link), "unmanaged release link")
    return link.split("/")[1]


def point(base, target):
    # The temporary link and current always live on the same filesystem.
    with tempfile.TemporaryDirectory(dir=base, prefix=".pointer-") as tmp:
        link = Path(tmp) / "new"
        link.symlink_to("releases/" + check_id(target))
        os.replace(link, base / "current")


def probe(site, files):
    name = site + "-hk.byebyebryan.com"
    paths = ["index.html", "jiqiren.html", "assets/reader.css"] if site == "yupu" else [
        "index.html", "match/local/index.html", "replay/shared/index.html",
        next(p for p in files if p.startswith("assets/") and p.endswith(".wasm"))]
    client = http.client.HTTPSConnection(name, timeout=8)
    try:
        with socket.create_connection(("127.0.0.1", 443), timeout=8) as raw:
            client.sock = ssl.create_default_context().wrap_socket(raw, server_hostname=name)
            for path in paths:
                client.request("GET", "/" + path.removesuffix("index.html"), headers={"DNT": "1"})
                res = client.getresponse()
                require(res.status == 200 and "noindex" in res.getheader("X-Robots-Tag", "")
                        and sha(res.read(files[path][0] + 1)) == files[path][1],
                        "HTTPS smoke check failed for " + path)
    finally:
        client.close()


def activate(base, site, target, expect, bootstrap=False):
    old = current(base)
    require(old == expect, "current version changed")
    require(bootstrap == (old == "empty"), "bootstrap only applies to initial publication")
    files = verified(base / "releases" / check_id(target), target)
    if old != "empty" and old != target:
        verified(base / "releases" / old, old)
    if old != target:
        point(base, target)
    try:
        if not bootstrap:
            probe(site, files)
    except BaseException:
        if old != target:
            point(base, old)
        raise
    return dict(site=site, previous=old, active=target, files=len(files), https=not bootstrap)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cmds = cli.add_subparsers(dest="action", required=True)
    for action in ("plan", "publish", "activate", "status"):
        c = cmds.add_parser(action)
        c.add_argument("site", choices=SITES)
        if action == "plan":
            c.add_argument("repo", type=Path)
            c.add_argument("--revision", default="HEAD")
        if action in ("plan", "publish"):
            c.add_argument("--version", default="")
        if action == "publish":
            c.add_argument("--commit", required=True)
            c.add_argument("--bootstrap", action="store_true")
        if action in ("publish", "activate"):
            c.add_argument("--target", required=True)
            c.add_argument("--expect", required=True)
    args = cli.parse_args()
    if args.action == "plan":
        return local_plan(args.site, args.repo.resolve(), args.revision, args.version)
    os.umask(0o022)
    require(os.geteuid() != 0, "run as the unprivileged publisher")
    base = ROOT / args.site
    require(base.is_dir() and base.resolve() == base and base.stat().st_uid == os.geteuid(),
            "unexpected publisher or site base")
    with (base / ".publish.lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if args.action == "status":
            active = current(base)
            if active == "empty":
                return dict(active=active)
            files = verified(base / "releases" / active, active)
            probe(args.site, files)
            return dict(site=args.site, active=active, files=len(files), https=True)
        require(current(base) == args.expect, "stale release precondition")
        if args.action == "publish":
            prepare(base, args.site, args.commit, args.version, args.target)
        return activate(base, args.site, args.target, args.expect, getattr(args, "bootstrap", False))


if __name__ == "__main__":
    print(json.dumps(main(), sort_keys=True))
