#!/usr/bin/env python3
"""Explicit release or version rollback. Never changes DNS, routes or custom domains."""
import argparse
import http.client
import json
import os
from pathlib import Path
import re
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from release import TARGETS, check_id, load, require  # noqa: E402
from upload import api, upload_assets, worker_form  # noqa: E402

VERSION = re.compile(r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}")


class Publisher:
    def __init__(self, target, account, token, *, send=api):
        require(re.fullmatch(r"[0-9a-f]{32}", account) and token, "missing Cloudflare account or API token")
        self.target = target
        self.script, self.host = TARGETS[target]
        self.account = account
        self.token = token
        self.send = send
        self.scripts = "/accounts/" + account + "/workers/scripts"
        self.base = self.scripts + "/" + self.script

    def get(self, path):
        return self.send("GET", self.base + path, self.token)

    def version(self, key):
        require(VERSION.fullmatch(key), "expected a full Worker version ID")
        bindings = self.get("/versions/" + key)["resources"]["bindings"]
        require(any(b["name"] == "ASSETS" and b["type"] == "assets" for b in bindings),
                "missing static assets binding")
        values = [b["text"] for b in bindings if b["name"] == "RELEASE" and b["type"] == "plain_text"]
        require(len(values) == 1, "missing release binding")
        config = json.loads(values[0])
        require(config["hostname"] == self.host, "version belongs to another host")
        headers = config["headers"]
        require(("noindex" in headers.get("X-Robots-Tag", "")) == (self.target == "candidate"),
                "unexpected indexing policy")
        return check_id(headers["X-Gomoku-Build"])

    def status(self):
        scripts = self.send("GET", self.scripts, self.token)
        if not any(row["id"] == self.script for row in scripts):
            return {"script": self.script, "active": "empty"}
        deployed = self.get("/deployments")["deployments"][0]
        versions = deployed["versions"]
        require(len(versions) == 1 and versions[0]["percentage"] == 100, "split rollout in progress")
        key = versions[0]["version_id"]
        return {"script": self.script, "active": key, "artifact": self.version(key)}

    def expect(self, expected):
        before = self.status()
        require(before["active"] == expected, "active deployment changed, inspect status first")
        return before

    def publish(self, directory, artifact, expected):
        before = self.expect(expected)
        data = load(directory, self.target, artifact)
        session = self.send("POST", self.base + "/assets-upload-session", self.token, {"manifest": data["manifest"]})
        completion = upload_assets(self.account, session, data["objects"], directory, send=self.send)
        body, mime = worker_form(directory, data, completion)
        self.expect(expected)
        self.send("PUT", self.base, self.token, body, mime)
        current = self.status()
        require(current["active"] != expected and current.get("artifact") == artifact,
                "deployment unconfirmed, inspect status before retrying")
        return {"previous": before, "current": current}

    def rollback(self, version, artifact, expected):
        before = self.expect(expected)
        require(expected not in (version, "empty"), "select a different deployed version")
        require(self.version(version) == artifact, "rollback artifact mismatch")
        history = self.get("/deployments")["deployments"]
        require(any(len(d["versions"]) == 1 and d["versions"][0]["version_id"] == version
                    and d["versions"][0]["percentage"] == 100 for d in history),
                "no recent full deployment for this version")
        self.expect(expected)
        self.send("POST", self.base + "/deployments", self.token,
                  {"strategy": "percentage", "versions": [{"version_id": version, "percentage": 100}]})
        after = self.expect(version)
        return {"previous": before, "current": after}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=TARGETS, required=True)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("status")
    for name in ("publish", "rollback"):
        cmd = sub.add_parser(name)
        cmd.add_argument("--expect", required=True, help="current version ID, or empty for a new script")
        cmd.add_argument("--artifact-id", required=True, help="SHA-256 of the desired Pages artifact tree")
        if name == "publish":
            cmd.add_argument("--package", type=Path, required=True)
        else:
            cmd.add_argument("--to", required=True, help="previously deployed version ID")
    args = parser.parse_args()
    try:
        publisher = Publisher(args.target, os.getenv("CLOUDFLARE_ACCOUNT_ID", ""),
                              os.getenv("CLOUDFLARE_API_TOKEN", ""))
        if args.command == "status":
            result = publisher.status()
        elif args.command == "publish":
            result = publisher.publish(args.package, args.artifact_id, args.expect)
        else:
            result = publisher.rollback(args.to, check_id(args.artifact_id), args.expect)
        print(json.dumps(result, sort_keys=True))
    except (OSError, ValueError, KeyError, IndexError, http.client.HTTPException) as exc:
        raise SystemExit(str(exc)) from exc
