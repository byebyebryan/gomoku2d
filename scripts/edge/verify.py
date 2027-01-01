#!/usr/bin/env python3
"""Verify a deployed build against its local immutable package, without redirects."""
import argparse
import concurrent.futures
import http.client
import json
import socket
import sys
from pathlib import Path
import threading
import time

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import TARGETS, load, require, sha

local = threading.local()
PAGES = "byebyebryan.github.io"


def pages_socket(address, *args, **kwargs):
    # Override the TCP destination only. HTTPSConnection still sends the
    # game hostname in Host and SNI and verifies its certificate.
    return socket.create_connection((PAGES, address[1]), *args, **kwargs)


def read(host, path, method="GET", headers=None, secure=True, *, pages_origin=False):
    if pages_origin:
        require(secure and host == TARGETS["production"][1], "Pages requires the production HTTPS host")
    hint = "pages" if pages_origin else ("https" if secure else "http")
    for attempt in range(3):
        if not getattr(local, hint, None) or getattr(local, hint).host != host:
            client = (http.client.HTTPSConnection if secure else http.client.HTTPConnection)(host, timeout=18)
            if pages_origin:
                client._create_connection = pages_socket
            setattr(local, hint, client)
        conn = getattr(local, hint)
        try:
            conn.request(method, path, headers={
                "DNT": "1", "User-Agent": "Gomoku2D-release-check/1", "Accept-Encoding": "identity",
                **(headers or {}),
            })
            r = conn.getresponse()
            data = r.read(26 * 1024 * 1024)
            if r.status >= 500:
                raise OSError("server returned " + str(r.status))
            return r.status, r.headers, data
        except (OSError, http.client.HTTPException):
            conn.close()
            if attempt == 2:
                raise
            time.sleep(0.5 * (attempt + 1))


def verify(package, target, expected, *, full=False, pages_origin=False):
    require(not pages_origin or target == "production", "Pages has no candidate origin")
    data = load(package, target, expected)
    host = TARGETS[target][1]
    paths = data["manifest"]
    contract = json.loads(data["metadata"]["bindings"][1]["text"])
    if pages_origin:
        # The Pages artifact does not include the Worker's extra chunks
        # from an adjacent release, which can include a second Wasm file.
        retained = set(data["release"]["retained"])
        paths = {name: item for name, item in paths.items() if name[1:] not in retained}
        full = True

    def check_headers(headers):
        if pages_origin:
            require(headers.get("Server", "").lower() == "github.com"
                    and not headers.get("X-Gomoku-Build"), "did not reach Pages directly")
        else:
            for name, value in contract["headers"].items():
                require(headers.get(name) == value, "incorrect " + name)
        if target == "production":
            require(not headers.get("X-Robots-Tag"), "unexpected production indexing restriction")

    def check(item):
        request, path = item
        status, headers, body = read(host, request, pages_origin=pages_origin)
        require(status == 200, f"{request} returned {status}")
        check_headers(headers)
        row = data["objects"][paths[path]["hash"]]
        require(sha(body) == row["sha256"], "different bytes")
        mime = headers.get_content_type()
        want = row["mime"].split(";")[0]
        require(mime == want or (want == "text/javascript" and mime == "application/javascript")
                or (pages_origin and want == "image/x-icon" and mime == "image/vnd.microsoft.icon"),
                "unexpected type " + mime)
        return len(body)

    checks = {name: name for name in paths} if full else {}
    for name in paths:
        if name.endswith("/index.html") and (full or name in (
            "/index.html", "/profile/index.html", "/match/local/index.html", "/replay/shared/index.html",
        )):
            checks[name[:-len("index.html")]] = name
    wasm = {name: size for name, size in contract["wasm"].items() if name in paths}
    for name in ("/robots.txt", "/sitemap.xml", "/404.html", *wasm):
        checks[name] = name
    problems, total = [], 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(check, pair): pair[0] for pair in checks.items()}
        for job in concurrent.futures.as_completed(futures):
            try:
                total += job.result()
            except (OSError, http.client.HTTPException, ValueError) as error:
                problems.append(futures[job] + " " + str(error))
    require(not problems, f"{len(problems)} mismatches: {problems[:5]}")
    status, headers, body = read(host, "/replay/portable-not-a-real-id", pages_origin=pages_origin)
    require(status == 404 and sha(body) == data["objects"][paths["/404.html"]["hash"]]["sha256"],
            "missing client router on unknown deep links")
    check_headers(headers)
    result = {"host": host, "artifact": expected, "publicReads": len(checks), "bytes": total,
              "wasm": len(wasm), "full": full}
    # This out-of-range page must never reach Firestore. Only static hosting
    # returns the unmarked HTML 404 that enables the browser's SDK fallback.
    status, headers, body = read(host, "/api/public-profiles/check/pages/4", pages_origin=pages_origin)
    if pages_origin:
        check_headers(headers)
        require(status == 404 and not headers.get("X-Gomoku-Public") and headers.get_content_type() == "text/html"
                and sha(body) == data["objects"][paths["/404.html"]["hash"]]["sha256"], "broken static API fallback")
        return {**result, "origin": PAGES}
    require(status == 404 and body == b"{}" and headers.get("X-Gomoku-Public") == "1"
            and headers.get("X-Gomoku-Build") == expected and headers.get_content_type() == "application/json"
            and headers.get("Cache-Control") == "private, no-store"
            and headers.get("Cross-Origin-Resource-Policy") == "same-origin"
            and "noindex" in headers.get("X-Robots-Tag", ""), "broken visitor API boundary")
    for path in ["/", "/index.html", "/robots.txt?x=1&y=2", *wasm]:
        status, headers, _ = read(host, path, secure=False)
        require(status in (301, 308) and headers.get("Location") == "https://" + host + path,
                "missing HTTPS redirect on " + path)
    status, headers, _ = read(host, "/guide?lang=laocheng")
    require(status in (301, 308) and headers.get("Location") == "https://" + host + "/guide/?lang=laocheng",
            "lost path or query on directory redirect")
    for path, size in wasm.items():
        payload = (package / "objects" / paths[path]["hash"]).read_bytes()
        status, headers, body = read(host, path, "HEAD")
        check_headers(headers)
        require(status == 200 and not body, "bad HEAD")
        for spec, first, end in (("0-11", 0, 12), ("-16", size - 16, size), ("57-76", 57, 77)):
            status, headers, body = read(host, path, headers={"Range": "bytes=" + spec})
            check_headers(headers)
            require(status == 206 and body == payload[first:end] and
                    headers.get("Content-Range") == f"bytes {first}-{end-1}/{size}", "bad range " + spec)
        status, headers, body = read(host, path, headers={"Range": f"bytes={size}-"})
        check_headers(headers)
        require(status == 416 and not body and headers.get("Content-Range") == f"bytes */{size}", "bad 416")
    return result


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--package", type=Path, required=True)
    cli.add_argument("--target", choices=TARGETS, required=True)
    cli.add_argument("--artifact-id", required=True)
    cli.add_argument("--full", action="store_true")
    cli.add_argument("--pages-origin", action="store_true",
                     help="check every production file directly on Pages, keeping the game hostname and TLS")
    cli.add_argument("--stable", action="store_true", help="require two complete passes, three seconds apart")
    args = cli.parse_args()
    try:
        passes = 2 if args.stable else 1
        for index in range(passes):
            if index:
                time.sleep(3)
            result = verify(args.package, args.target, args.artifact_id, full=args.full or args.stable,
                            pages_origin=args.pages_origin)
        print(json.dumps({**result, "passes": passes}, sort_keys=True))
    except (ValueError, KeyError, OSError, http.client.HTTPException) as exc:
        raise SystemExit(str(exc)) from exc
