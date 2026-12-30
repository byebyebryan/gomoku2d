"""Cloudflare direct upload. The only credential for the asset POST is the session JWT."""
import base64
import http.client
import json
import sys
import re
import secrets
from pathlib import Path
from urllib.parse import quote

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import require, sha


def api(method, path, token, body=None, content_type="application/json"):
    if isinstance(body, dict):
        body = json.dumps(body, separators=(",", ":")).encode()
    headers = {"Authorization": "Bearer " + token, "User-Agent": "Gomoku2D-release/1"}
    if body is not None:
        headers["Content-Type"] = content_type
    conn = http.client.HTTPSConnection("api.cloudflare.com", timeout=150)
    try:
        conn.request(method, "/client/v4" + path, body=body, headers=headers)
        response = conn.getresponse()
        data = json.loads(response.read())
        if not (200 <= response.status < 300 and data.get("success") is True):
            codes = [e.get("code") for e in data.get("errors", [])]
            raise ValueError(f"Cloudflare {method} failed: HTTP {response.status}, codes {codes}")
        return data["result"]
    finally:
        conn.close()


def multipart(fields):
    boundary = "gomoku-" + secrets.token_hex(24)
    body = bytearray()
    for name, mime, content in fields:
        require(re.fullmatch(r"[a-zA-Z0-9.]+", name) and not re.search(r"[\r\n]", mime), "invalid part")
        filename = '; filename="metadata.json"' if name == "metadata" else f'; filename="{name}"'
        body.extend((f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"{filename}\r\n'
                     f"Content-Type: {mime}\r\n\r\n").encode())
        body.extend(content)
        body.extend(b"\r\n")
    body.extend(f"--{boundary}--\r\n".encode())
    return body, "multipart/form-data; boundary=" + boundary


def upload_assets(account, session, objects, folder, *, send=api):
    require(re.fullmatch("[a-f0-9]{32}", account), "invalid account id")
    buckets = session["buckets"]
    token = session["jwt"]
    require(isinstance(buckets, list) and isinstance(token, str) and token, "invalid upload session")
    if not buckets:
        return token
    require(all(key in objects for bucket in buckets for key in bucket), "unknown upload key")

    def parts(bucket):
        for key in bucket:
            path = folder / "objects" / key
            require(re.fullmatch("[a-f0-9]{32}", key) and not path.is_symlink(), "invalid object path")
            data = path.read_bytes()
            record = objects[key]
            require(sha(data) == record["sha256"] and len(data) == record["size"], "asset changed before upload")
            yield key, record["mime"], base64.b64encode(data)

    for i, bucket in enumerate(buckets):
        body, mime = multipart(parts(bucket))
        result = send("POST", f"/accounts/{quote(account)}/workers/assets/upload?base64=true", token, body, mime)
        if result and result.get("jwt"):
            require(i == len(buckets) - 1, "early upload completion")
            return result["jwt"]
    raise ValueError("missing upload completion token")


def worker_form(folder, data, completion):
    module = (folder / "worker.mjs").read_bytes()
    require(sha(module) == data["release"]["worker"], "worker changed before upload")
    metadata = {**data["metadata"], "assets": {**data["metadata"]["assets"], "jwt": completion}}
    return multipart([
        ("metadata", "application/json", json.dumps(metadata).encode()),
        ("worker.mjs", "application/javascript+module", module),
    ])
