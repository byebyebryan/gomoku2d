#!/usr/bin/env python3
"""Package a Pages artifact for one independent Gomoku2D Worker."""
import argparse
import json
from pathlib import Path
import re
import shutil
import sys
import tempfile
from xml.etree import ElementTree

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from asset_tree import (  # noqa: E402
    GAME_HOST, MIME, check_id, game_files, inventory, release_id, require, sha, write,
)

TARGETS = {
    "candidate": ("gomoku2d-candidate", "gomoku2d-rc.byebyebryan.com"),
    "production": ("gomoku2d-web", GAME_HOST),
}
ORIGIN = "https://" + TARGETS["production"][1]
HASHED = re.compile(r"assets/[\w.-]+-[a-zA-Z0-9_-]{8}\.(?:js|css|wasm|woff2|ttf|svg|png|webp)")
MAX_WASM = 4 * 1024 * 1024
VISITOR_ROUTE = "/api/public-profiles/*"
ROBOTS = ("User-agent: *\nAllow: /\n\nSitemap: " + ORIGIN + "/sitemap.xml\n").encode()
NO_INDEX = b"User-agent: *\nDisallow: /\n"


def check_artifact(root, evidence=None):
    files = inventory(root)
    digest = release_id(files)
    if evidence:
        require(files == game_files(evidence.read_bytes()), "artifact does not match Pages evidence")
    for name in files:
        require(not name.startswith("api/"), "reserved API path in static artifact")
        require(Path(name).suffix in MIME and name not in ("_headers", "_redirects"),
                "unexpected artifact type: " + name)
    for name in ("index.html", "match/local/index.html", "profile/index.html",
                 "replay/shared/index.html", "404.html", "robots.txt", "sitemap.xml"):
        require(name in files, "missing " + name)
    # Preserve the release's public URL policy, including non-indexable game routes.
    sitemap = ElementTree.parse(root / "sitemap.xml")
    urls = [item.text for item in sitemap.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
    require(urls and ORIGIN + "/" in urls and len(urls) == len(set(urls)), "invalid sitemap")
    require((root / "robots.txt").read_bytes() == ROBOTS, "review changed indexing policy")
    for url in urls:
        require(url.startswith(ORIGIN + "/") and url.endswith("/"), "unexpected sitemap origin")
        filename = url[len(ORIGIN) + 1:] + "index.html"
        require(filename in files, "missing canonical page")
        page = (root / filename).read_text()
        require('<link rel="canonical" href="' + url + '" />' in page
                and '<meta name="robots" content="index,follow"' in page, "invalid public metadata")
    for path in ("404.html", "replay/shared/index.html", "profile/index.html", "match/local/index.html"):
        require('name="robots" content="noindex' in (root / path).read_text(), "private route is indexable")
    return files, digest


def config(target, digest, wasm):
    script, host = TARGETS[target]
    headers = {
        "Cache-Control": "no-cache",
        "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Content-Type-Options": "nosniff",
        "X-Gomoku-Build": digest,
    }
    if target == "candidate":
        headers["X-Robots-Tag"] = "noindex, nofollow, noarchive"
    policy = {"hostname": host, "headers": headers, "wasm": wasm}
    meta = {
        "main_module": "worker.mjs",
        "compatibility_date": "2026-12-30",
        "bindings": [
            {"name": "ASSETS", "type": "assets"},
            {"name": "RELEASE", "type": "plain_text",
             "text": json.dumps(policy, sort_keys=True, separators=(",", ":"))},
        ],
        "assets": {"config": {
            "html_handling": "none",
            "not_found_handling": "none",
            "run_worker_first": [VISITOR_ROUTE, *sorted(wasm)],
            "_headers": "/*\n" + "".join("  " + k + ": " + v + "\n" for k, v in headers.items()),
        }},
        "tags": ["gomoku2d", "gomoku2d-" + target],
    }
    return script, host, meta


def emit(stage, target, artifact, retain=None, evidence=None):
    files, digest = check_artifact(artifact, evidence)
    sources = {name: artifact for name in files}
    previous = None
    carried = []
    if retain:
        other, previous = check_artifact(retain)
        # Old HTML may still be open in a tab. Never replace current bytes or
        # carry over old entry points, metadata, reports or unhashed filenames.
        for name, record in other.items():
            if not HASHED.fullmatch(name):
                continue
            if name in files:
                require(files[name] == record, "changed bytes under a reused chunk name: " + name)
                continue
            carried.append(name)
            files[name] = record
            sources[name] = retain
    manifest, objects, wasm = {}, {}, {}
    for name, (size, fingerprint) in sorted(files.items()):
        data = (sources[name] / name).read_bytes()
        require(sha(data) == fingerprint and len(data) == size, "source changed while packaging")
        if target == "candidate" and name == "robots.txt":
            data = NO_INDEX
            fingerprint, size = sha(data), len(data)
        mime = MIME[Path(name).suffix]
        key = sha((fingerprint + ";" + mime).encode())[:32]
        path = "/" + name
        if name.endswith(".wasm"):
            require(HASHED.fullmatch(name) and 0 < size <= MAX_WASM, "unexpected Wasm artifact")
            wasm[path] = size
        manifest[path] = {"hash": key, "size": size}
        record = {"mime": mime, "sha256": fingerprint, "size": size}
        if key in objects:
            require(record == objects[key], "conflicting asset key")
        else:
            write(stage, "objects/" + key, data)
            objects[key] = record
    require(wasm, "missing Wasm binary")
    script, host, meta = config(target, digest, wasm)
    module = (HERE / "worker.mjs").read_bytes()
    write(stage, "worker.mjs", module)
    release = {
        "target": target, "host": host, "script": script,
        "artifact": digest, "retainedFrom": previous, "retained": sorted(carried),
        "worker": sha(module), "paths": len(manifest), "uniqueObjects": len(objects),
    }
    for name, value in (("release", release), ("manifest", manifest), ("objects", objects), ("metadata", meta)):
        write(stage, name + ".json", (json.dumps(value, indent=2, sort_keys=True) + "\n").encode())
    return release


def prepare(out, target, artifact, retain=None, evidence=None):
    require(not out.exists() and not out.is_symlink(), "use a new output directory")
    for folder in (artifact, retain, HERE.parents[1]):
        if folder:
            require(not out.resolve().is_relative_to(folder.resolve()), "output inside a source tree")
    stage = Path(tempfile.mkdtemp(prefix=".edge-", dir=out.parent))
    try:
        release = emit(stage, target, artifact, retain, evidence)
        stage.rename(out)
        return release
    finally:
        if stage.exists():
            shutil.rmtree(stage)


def load(directory, target, expected):
    """Revalidate a package against its pinned source artifact before use."""
    require(directory.is_dir() and not directory.is_symlink(), "invalid package directory")
    data = {}
    for name in ("release", "metadata", "manifest", "objects"):
        path = directory / (name + ".json")
        require(not path.is_symlink(), "linked metadata")
        data[name] = json.loads(path.read_text())
    release = data["release"]
    require(target == release["target"] and check_id(expected) == release["artifact"], "wrong target or artifact")
    require(not (directory / "worker.mjs").is_symlink() and
            (directory / "worker.mjs").read_bytes() == (HERE / "worker.mjs").read_bytes()
            and sha((HERE / "worker.mjs").read_bytes()) == release["worker"], "worker module changed")
    require(not (directory / "objects").is_symlink(), "linked objects")
    for key, obj in data["objects"].items():
        require(re.fullmatch("[0-9a-f]{32}", key), "invalid key")
        path = directory / "objects" / key
        require(path.is_file() and not path.is_symlink(), "invalid object")
        require(path.stat().st_size == obj["size"] and sha(path.read_bytes()) == obj["sha256"]
                and sha((obj["sha256"] + ";" + obj["mime"]).encode())[:32] == key, "object mismatch")
    files = {}
    wasm = {}
    for path, item in data["manifest"].items():
        name = path[1:]
        obj = data["objects"][item["hash"]]
        require(path.startswith("/") and obj["mime"] == MIME[Path(name).suffix]
                and obj["size"] == item["size"], "invalid asset mapping")
        files[name] = obj["size"], obj["sha256"]
        if path.endswith(".wasm"):
            require(HASHED.fullmatch(name) and 0 < obj["size"] <= MAX_WASM, "invalid Wasm")
            wasm[path] = obj["size"]
    require(wasm and len(files) == release["paths"], "incomplete manifest")
    require(set(data["objects"]) == {r["hash"] for r in data["manifest"].values()}, "unreferenced object")
    release_id(files)
    script, host, meta = config(target, expected, wasm)
    require(script == release["script"] and host == release["host"] and meta == data["metadata"],
            "unexpected target or policy")
    require(all(HASHED.fullmatch(name) and name in files for name in release["retained"]),
            "non-chunk in retained set")
    if target == "candidate":
        require(files["robots.txt"] == (len(NO_INDEX), sha(NO_INDEX)), "candidate indexing policy changed")
        files["robots.txt"] = len(ROBOTS), sha(ROBOTS)
    for name in release["retained"]:
        del files[name]
    require(release_id(files) == expected, "release manifest mismatch")
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=TARGETS, required=True)
    parser.add_argument("--artifact", type=Path, required=True)
    parser.add_argument("--retain", type=Path, help="adjacent artifact with hashed assets to keep available")
    parser.add_argument("--evidence", type=Path, help="optional archived Pages release manifest to verify")
    parser.add_argument("--out", type=Path, required=True)
    try:
        args = parser.parse_args()
        result = prepare(args.out, args.target, args.artifact, args.retain, args.evidence)
        load(args.out, args.target, result["artifact"])
        print(json.dumps({**result, "retained": len(result["retained"])}, sort_keys=True))
    except (ValueError, KeyError, OSError, ElementTree.ParseError) as exc:
        raise SystemExit(str(exc)) from exc
