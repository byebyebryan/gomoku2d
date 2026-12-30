"""Validate static files and the archived Pages manifest without network access."""
import hashlib
import json
import re

GAME_HOST = "gomoku2d.byebyebryan.com"
LIMIT = 64 * 1024 * 1024

# Keep types stable across build machines. File deduplication includes the type.
MIME = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json",
    ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2",
    ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8", ".ico": "image/x-icon",
    ".xml": "application/xml", ".wasm": "application/wasm", ".webp": "image/webp",
    ".jpg": "image/jpeg", ".epub": "application/epub+zip", ".pdf": "application/pdf",
}


def require(valid, what):
    if not valid:
        raise ValueError(what)


def sha(body):
    return hashlib.sha256(body).hexdigest()


def checked_name(name):
    require(re.fullmatch(r"[a-zA-Z0-9_@./-]{1,250}", name)
            and all(part and (not part.startswith(".") or part == ".nojekyll")
                    for part in name.split("/")), "unexpected static path")
    return name


def release_id(files):
    require("index.html" in files and "robots.txt" in files and 2 <= len(files) <= 3000,
            "incomplete static tree")
    require(sum(size for size, _ in files.values()) <= LIMIT, "static tree too large")
    for name, (size, digest) in files.items():
        checked_name(name)
        require(0 <= size <= LIMIT and re.fullmatch("[a-f0-9]{64}", digest), "bad file record")
    return sha(json.dumps(files, sort_keys=True, separators=(",", ":")).encode())


def game_files(raw):
    manifest = json.loads(raw)
    host = "https://" + GAME_HOST
    require(manifest["origin"] == host + "/" and manifest["all_checks_match"], "unverified release")
    files = {}
    for row in manifest["files"]:
        path = row["path"]
        require(path.startswith("/") and row["matches"] and row["http_status"] == 200
                and row["final_url"] == host + path
                and row["artifact_sha256"] == row["served_sha256"]
                and row["bytes"] == row["served_bytes"], "inconsistent release evidence")
        name = checked_name(path[1:])
        require(name not in files, "duplicate manifest path")
        files[name] = (row["bytes"], row["artifact_sha256"])
    require(len(files) == manifest["artifact_file_count"] and
            sum(x[0] for x in files.values()) == manifest["artifact_payload_bytes"],
            "file totals disagree")
    return files


def write(directory, name, data):
    path = directory / checked_name(name)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("xb") as f:
        f.write(data)


def inventory(directory):
    require(directory.is_dir() and not directory.is_symlink(), "missing or linked release")
    files = {}
    for f in directory.rglob("*"):
        require(not f.is_symlink(), "linked file")
        if f.is_dir():
            continue
        require(f.is_file() and f.stat().st_size <= LIMIT, "non-regular or oversized file")
        data = f.read_bytes()
        files[f.relative_to(directory).as_posix()] = len(data), sha(data)
    return files


def verified(directory, target):
    files = inventory(directory)
    require(release_id(files) == target, "release content hash mismatch")
    return files


def check_id(value):
    require(re.fullmatch(r"[a-f0-9]{64}", value), "expected a complete release digest")
    return value
