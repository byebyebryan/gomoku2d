from http.client import HTTPMessage
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
from deploy import Publisher  # noqa: E402
from release import NO_INDEX, ORIGIN, ROBOTS, TARGETS, load, prepare  # noqa: E402
from upload import upload_assets  # noqa: E402
from verify import PAGES, pages_socket, read, verify  # noqa: E402


def artifact(root, suffix):
    root.mkdir()
    home = '<meta name="robots" content="index,follow" /><link rel="canonical" href="' + ORIGIN + '/" />'
    pages = {
        "index.html": home + suffix,
        "robots.txt": ROBOTS.decode(),
        "sitemap.xml": f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>{ORIGIN}/</loc></url></urlset>',
        f"assets/main-{suffix}.js": suffix,
        f"assets/gomoku-{suffix}.wasm": "binary",
        "assets/logo.png": "current-only-" + suffix,
    }
    for name in ("404.html", "match/local/index.html", "profile/index.html", "replay/shared/index.html"):
        pages[name] = '<meta name="robots" content="noindex,nofollow" />'
    for name, body in pages.items():
        path = root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(body)
    return root


class Packages(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.old = artifact(self.root / "old", "1111abcd")
        self.current = artifact(self.root / "new", "2222abcd")

    def bundle(self, target="candidate"):
        out = self.root / target
        release = prepare(out, target, self.current, self.old)
        return out, load(out, target, release["artifact"])

    def test_archived_edge_directory_can_package_without_other_tools(self):
        archived = self.root / "archive" / "scripts" / "edge"
        shutil.copytree(Path(__file__).resolve().parent, archived)
        out = self.root / "standalone"
        run = subprocess.run([
            sys.executable, "-IB", archived / "release.py", "--target", "production",
            "--artifact", self.current, "--retain", self.old, "--out", out,
        ], cwd=self.root, check=True, text=True, stdout=subprocess.PIPE)
        digest = json.loads(run.stdout)["artifact"]
        _, expected = self.bundle("production")
        self.assertEqual(load(out, "production", digest), expected)

    def test_two_way_release_keeps_async_chunks_and_current_documents(self):
        out, forward = self.bundle()
        old = self.root / "bridge"
        info = prepare(old, "candidate", self.old, self.current)
        bridge = load(old, "candidate", info["artifact"])
        self.assertEqual(set(forward["manifest"]), set(bridge["manifest"]))
        self.assertEqual(forward["release"]["retained"], ["assets/gomoku-1111abcd.wasm", "assets/main-1111abcd.js"])
        self.assertNotEqual(forward["manifest"]["/index.html"], bridge["manifest"]["/index.html"])
        self.assertNotEqual(forward["manifest"]["/assets/logo.png"], bridge["manifest"]["/assets/logo.png"])
        self.assertEqual(forward["metadata"]["assets"]["config"]["run_worker_first"], [
            "/api/public-profiles/*", "/assets/gomoku-1111abcd.wasm", "/assets/gomoku-2222abcd.wasm",
        ])
        self.assertEqual((out / "objects" / forward["manifest"]["/robots.txt"]["hash"]).read_bytes(), NO_INDEX)
        self.assertEqual((self.current / "robots.txt").read_bytes(), ROBOTS)

    def test_static_assets_cannot_shadow_visitor_reads(self):
        (self.current / "api/public-profiles").mkdir(parents=True)
        (self.current / "api/public-profiles/index.html").write_text("not a published profile")
        with self.assertRaisesRegex(ValueError, "reserved API path"):
            self.bundle("production")

    def test_production_never_inherits_preview_policy(self):
        _, preview = self.bundle()
        out, public = self.bundle("production")
        self.assertEqual(public["release"]["artifact"], preview["release"]["artifact"])
        self.assertEqual((out / "objects" / public["manifest"]["/robots.txt"]["hash"]).read_bytes(), ROBOTS)
        self.assertNotIn("X-Robots-Tag", json.dumps(public["metadata"]))
        self.assertNotIn(TARGETS["candidate"][1], json.dumps(public["metadata"]))
        with self.assertRaises(ValueError):
            load(out, "candidate", public["release"]["artifact"])

    def test_pages_socket_changes_only_the_destination(self):
        host = TARGETS["production"][1]
        with patch("verify.socket.create_connection") as connect:
            pages_socket((host, 443), 18, None)
            connect.assert_called_once_with((PAGES, 443), 18, None)
        with self.assertRaisesRegex(ValueError, "production HTTPS"):
            read(host, "/", secure=False, pages_origin=True)
        with self.assertRaisesRegex(ValueError, "production HTTPS"):
            read(TARGETS["candidate"][1], "/", pages_origin=True)

    def test_pages_checks_the_whole_original_tree_and_rejects_edge_responses(self):
        (self.current / "favicon.ico").write_bytes(b"icon")
        out, data = self.bundle("production")
        digest = data["release"]["artifact"]
        with self.assertRaisesRegex(ValueError, "no candidate"):
            verify(out, "candidate", digest, pages_origin=True)
        seen = set()
        server = "GitHub.com"

        def origin(host, path, *, pages_origin):
            self.assertEqual(host, TARGETS["production"][1])
            self.assertTrue(pages_origin)
            seen.add(path)
            status = 200
            if path in ("/replay/portable-not-a-real-id", "/api/public-profiles/check/pages/4"):
                status, path = 404, "/404.html"
            if path.endswith("/"):
                path += "index.html"
            obj = data["objects"][data["manifest"][path]["hash"]]
            headers = HTTPMessage()
            headers["Server"] = server
            headers["Content-Type"] = "image/vnd.microsoft.icon" if path.endswith(".ico") else obj["mime"]
            return status, headers, (self.current / path[1:]).read_bytes()

        with patch("verify.read", side_effect=origin):
            result = verify(out, "production", digest, pages_origin=True)
            self.assertEqual(result["origin"], PAGES)
            self.assertEqual(result["wasm"], 1)
            self.assertIn("/assets/main-2222abcd.js", seen)
            self.assertIn("/profile/", seen)
            self.assertIn("/api/public-profiles/check/pages/4", seen)
            self.assertIn("/replay/portable-not-a-real-id", seen)
            self.assertTrue(all("/" + name not in seen for name in data["release"]["retained"]))
            server = "cloudflare"
            with self.assertRaisesRegex(ValueError, "did not reach Pages"):
                verify(out, "production", digest, pages_origin=True)

    def test_blocks_symlinks_hidden_files_stale_directories_and_different_bytes_under_same_name(self):
        for name in (".env", "assets/_headers", "test.map"):
            bad = self.current / name
            bad.write_text("not part of the build")
            with self.assertRaises(ValueError):
                self.bundle()
            bad.unlink()
        linked = self.current / "image.png"
        linked.symlink_to(self.old / "assets/logo.png")
        with self.assertRaises(ValueError):
            self.bundle()
        linked.unlink()
        (self.old / "assets/main-2222abcd.js").write_text("different")
        with self.assertRaisesRegex(ValueError, "reused chunk"):
            self.bundle()
        (self.old / "assets/main-2222abcd.js").unlink()
        self.bundle()
        with self.assertRaisesRegex(ValueError, "new output"):
            self.bundle()

    def test_requires_an_indexable_sitemap_and_private_noindex(self):
        path = self.current / "profile/index.html"
        path.write_text("public")
        with self.assertRaisesRegex(ValueError, "private route"):
            self.bundle()
        (self.current / "sitemap.xml").write_text("<urlset/>")
        with self.assertRaisesRegex(ValueError, "sitemap"):
            self.bundle()

    def test_integrity_pins_the_manifest_policy_module_and_object_payloads(self):
        out, data = self.bundle()
        key = data["manifest"]["/index.html"]["hash"]
        for path in ("metadata.json", "manifest.json", "worker.mjs", "objects/" + key):
            file = out / path
            original = file.read_bytes()
            if path == "manifest.json":
                values = json.loads(original)
                values["/index.html"] = values["/404.html"]
                file.write_text(json.dumps(values))
            else:
                file.write_bytes(b"{}")
            with self.assertRaises((ValueError, KeyError)):
                load(out, "candidate", data["release"]["artifact"])
            file.write_bytes(original)

    def test_upload_session_is_scoped_and_completes_once(self):
        out, data = self.bundle()
        keys = list(data["objects"])[:2]
        calls = []

        def send(method, path, token, body, mime):
            self.assertEqual(method, "POST")
            self.assertTrue(path.endswith("/workers/assets/upload?base64=true"))
            self.assertEqual(token, "session")
            self.assertIn("multipart/form-data", mime)
            self.assertIn(keys[len(calls)].encode(), body)
            calls.append(path)
            return {"jwt": "complete"} if len(calls) == 2 else None

        def upload(buckets):
            return upload_assets("a" * 32, {"buckets": buckets, "jwt": "session"}, data["objects"], out, send=send)

        self.assertEqual(upload([]), "session")
        with self.assertRaisesRegex(ValueError, "unknown upload"):
            upload([["bad"]])
        self.assertEqual(upload([[keys[0]], [keys[1]]]), "complete")
        self.assertEqual(len(calls), 2)

    def test_publish_and_rollback_have_no_route_or_dns_operation(self):
        out, data = self.bundle()
        artifact_id = data["release"]["artifact"]
        versions = ["00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-000000000002"]
        active = versions[0]
        writes = []

        def send(method, path, token, body=None, mime=None):
            nonlocal active
            self.assertEqual(token, "operator")
            self.assertIn("/workers/scripts", path)
            if method == "GET":
                if path.endswith("/scripts"):
                    return [{"id": "gomoku2d-candidate"}]
                if path.endswith("/deployments"):
                    return {"deployments": [{"versions": [{"version_id": v, "percentage": 100}]}
                                            for v in (active, *versions)]}
                self.assertTrue(path.endswith(tuple(versions)))
                return {"resources": {"bindings": data["metadata"]["bindings"]}}
            writes.append((method, path.rsplit("/", 1)[1]))
            if path.endswith("assets-upload-session"):
                self.assertEqual(body["manifest"], data["manifest"])
                return {"jwt": "complete", "buckets": []}
            if method == "PUT":
                self.assertIn(b'"jwt": "complete"', body)
                self.assertNotIn(b"operator", body)
                self.assertIn("multipart/form-data", mime)
                active = versions[1]
            elif path.endswith("/deployments"):
                self.assertEqual(body["versions"], [{"version_id": versions[0], "percentage": 100}])
                active = versions[0]

        publisher = Publisher("candidate", "a" * 32, "operator", send=send)
        with self.assertRaisesRegex(ValueError, "active deployment changed"):
            publisher.publish(out, artifact_id, "empty")
        self.assertEqual(writes, [])
        self.assertEqual(publisher.publish(out, artifact_id, versions[0])["current"]["active"], versions[1])
        with self.assertRaisesRegex(ValueError, "artifact mismatch"):
            publisher.rollback(versions[0], "0" * 64, versions[1])
        self.assertEqual(publisher.rollback(versions[0], artifact_id, versions[1])["current"]["active"], versions[0])
        self.assertEqual(writes, [("POST", "assets-upload-session"), ("PUT", "gomoku2d-candidate"),
                                  ("POST", "deployments")])

    def test_intervening_release_cancels_activation_after_upload(self):
        out, data = self.bundle()
        publisher = Publisher("candidate", "a" * 32, "operator",
                              send=lambda *args: {"jwt": "complete", "buckets": []})
        with patch.object(publisher, "status", side_effect=[{"active": "empty"}, {"active": "changed"}]):
            with self.assertRaisesRegex(ValueError, "active deployment changed"):
                publisher.publish(out, data["release"]["artifact"], "empty")


if __name__ == "__main__":
    unittest.main()
