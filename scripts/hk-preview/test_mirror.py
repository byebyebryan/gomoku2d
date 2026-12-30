"""Offline checks for the publisher. Never contact the two real sites."""
import io
import json
from pathlib import Path
import sys
import tarfile
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bundle  # noqa: E402
import mirror  # noqa: E402
import ship  # noqa: E402

REV = "a" * 40
OLD = "1" * 64
NEW = "2" * 64


def fixture(content):
    return {"index.html": content, "robots.txt": b"User-agent: *\n"}


def digest(blobs):
    return mirror.release_id({k: (len(v), mirror.sha(v)) for k, v in blobs.items()})


class PublicationTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name)
        (self.base / "releases").mkdir()
        self.old = self.install(fixture(b"old"))
        self.new = self.install(fixture(b"new"))
        mirror.point(self.base, self.old)

    def install(self, blobs):
        target = digest(blobs)
        root = self.base / "releases" / target
        for name, data in blobs.items():
            mirror.write(root, name, data)
        return target

    def test_activate_probe_and_restore(self):
        with patch.object(mirror, "probe") as https:
            receipt = mirror.activate(self.base, "yupu", self.new, self.old)
            self.assertEqual(receipt["active"], self.new)
            self.assertEqual(receipt["previous"], self.old)
            self.assertTrue(receipt["https"])
            self.assertEqual((self.base / "current/index.html").read_bytes(), b"new")
            mirror.activate(self.base, "yupu", self.new, self.new)
            mirror.activate(self.base, "yupu", self.old, self.new)
            self.assertEqual(https.call_count, 3)
        self.assertEqual(mirror.current(self.base), self.old)

    def test_probe_failure_restores_pointer(self):
        def unhealthy(*_):
            self.assertEqual(mirror.current(self.base), self.new)
            raise OSError("TLS failure")
        with patch.object(mirror, "probe", unhealthy), self.assertRaises(OSError):
            mirror.activate(self.base, "yupu", self.new, self.old)
        self.assertEqual(mirror.current(self.base), self.old)
        self.assertEqual(list(self.base.glob(".pointer-*")), [])

    def test_failed_staging_never_changes_active_release(self):
        def partial(stage, _):
            mirror.write(stage, "index.html", b"truncated")
        target = digest(fixture(b"next"))
        with patch.object(mirror, "fetch_book", partial), self.assertRaises(ValueError):
            mirror.prepare(self.base, "yupu", REV, "", target)
        self.assertFalse((self.base / "releases" / target).exists())
        self.assertEqual(mirror.current(self.base), self.old)
        self.assertEqual(list(self.base.glob(".stage-*")), [])

    def test_stale_or_unmanaged_pointer_and_bootstrap(self):
        with self.assertRaisesRegex(ValueError, "changed"):
            mirror.activate(self.base, "yupu", self.new, self.new)
        with self.assertRaisesRegex(ValueError, "bootstrap"):
            mirror.activate(self.base, "yupu", self.new, self.old, bootstrap=True)
        (self.base / "current").unlink()
        (self.base / "current").symlink_to("releases/../other")
        with self.assertRaisesRegex(ValueError, "unmanaged"):
            mirror.current(self.base)

    def test_corrupt_release_and_symlinks(self):
        f = self.base / "releases" / self.new / "index.html"
        f.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "mismatch"):
            mirror.activate(self.base, "yupu", self.new, self.old)
        f.unlink()
        f.symlink_to("robots.txt")
        with self.assertRaisesRegex(ValueError, "linked"):
            mirror.prepare(self.base, "yupu", REV, "", self.new)
        self.assertEqual(mirror.current(self.base), self.old)

    def test_untrusted_paths_and_tar_members(self):
        for name in ("", "/absolute", "a/../b", ".", "docs/.", ".git", "a//b", "a\\b", "x#fragment"):
            with self.subTest(name=name), self.assertRaises(ValueError):
                mirror.checked_name(name)
        for name, kind in (("../x", tarfile.REGTYPE), ("x", tarfile.SYMTYPE), ("x", tarfile.LNKTYPE)):
            buf = io.BytesIO()
            with tarfile.open(fileobj=buf, mode="w:gz") as archive:
                member = tarfile.TarInfo("yupu-" + REV + "/docs/" + name)
                member.type = kind
                member.linkname = "/outside" if kind != tarfile.REGTYPE else ""
                archive.addfile(member)
            with patch.object(mirror, "download", return_value=buf.getvalue()), self.assertRaises(ValueError):
                mirror.fetch_book(self.base, REV)
        self.assertFalse((self.base / "x").exists())

    def test_downloaded_game_must_match_manifest_and_pin(self):
        blobs = fixture(b"game")
        host = "https://gomoku2d.byebyebryan.com/"
        records = [dict(path="/" + path, matches=True, http_status=200, final_url=host + path,
                        artifact_sha256=mirror.sha(data), served_sha256=mirror.sha(data),
                        bytes=len(data), served_bytes=len(data)) for path, data in blobs.items()]
        manifest = dict(origin=host, all_checks_match=True, files=records, artifact_file_count=2,
                        artifact_payload_bytes=sum(map(len, blobs.values())))

        def source(domain, path, _):
            if domain == "raw.githubusercontent.com":
                return json.dumps(manifest).encode()
            return b"changed"

        with patch.object(mirror, "download", source):
            with self.assertRaisesRegex(ValueError, "pin"):
                mirror.prepare(self.base, "gomoku2d", REV, "0.8.2", NEW)
            with self.assertRaisesRegex(ValueError, "file mismatch"):
                mirror.prepare(self.base, "gomoku2d", REV, "0.8.2", digest(blobs))
            records[0]["final_url"] = "https://other.invalid/index.html"
            with self.assertRaisesRegex(ValueError, "inconsistent"):
                mirror.game_files(json.dumps(manifest))
        self.assertEqual(mirror.current(self.base), self.old)

    def test_bundle_separates_sites_and_omits_publish_metadata(self):
        builds = {}
        for site in mirror.SITES:
            files = fixture(site.encode())
            files.update({"CNAME": b"host", ".nojekyll": b"", "assets/a.css": b"shared"})
            folder = self.base / site
            for path, body in files.items():
                mirror.write(folder, path, body)
            builds[site] = (dict(site=site, release=digest(files)), folder)
        stage = self.base / "package"
        stage.mkdir()
        r = bundle.emit(stage, builds)
        self.assertEqual((r["publicPaths"], r["uniqueObjects"]), (4, 3))
        manifest = json.loads((stage / "manifest.json").read_text())
        self.assertEqual(set(manifest), {"/" + site + "/" + path for site in mirror.SITES
                                         for path in ("index.html", "assets/a.css")})
        self.assertNotEqual(manifest["/gomoku2d/index.html"], manifest["/yupu/index.html"])
        self.assertEqual(manifest["/gomoku2d/assets/a.css"], manifest["/yupu/assets/a.css"])
        script = (stage / "worker.mjs").read_text()
        for item in manifest.values():
            self.assertIn('"' + item["hash"] + '":' + str(item["size"]), script)
            self.assertEqual((stage / "objects" / item["hash"]).stat().st_size, item["size"])
        meta = json.loads((stage / "metadata.json").read_text())
        self.assertTrue(meta["assets"]["config"]["run_worker_first"])
        self.assertNotIn("jwt", meta["assets"])
        (builds["gomoku2d"][1] / "index.html").write_text("unexpected")
        with self.assertRaisesRegex(ValueError, "mismatch"):
            bundle.emit(self.base / "other", builds)


    def test_print_mode_is_pinned_and_offline(self):
        args = ship.arguments(["--print-command", "publish", "yupu", str(self.base)])
        with self.assertRaisesRegex(ValueError, "expect"):
            ship.run(args)
        args.expect = OLD
        with patch.object(mirror, "local_plan", return_value=dict(commit=REV, release=NEW, version="")):
            result = ship.run(args, lambda *_: self.fail("contacted host in print mode"))
        self.assertEqual(result.split(), [*ship.REMOTE, "publish", "yupu", "--commit", REV,
                                          "--target", NEW, "--expect", OLD])

    def test_ship_uses_exact_expected_release_and_rejects_a_bad_receipt(self):
        actions = []

        def execute(_, command):
            self.assertEqual(command[:len(ship.REMOTE)], ship.REMOTE)
            action, site, *flags = command[len(ship.REMOTE):]
            actions.append(action)
            if action == "status":
                return dict(active=OLD, site=site, https=True)
            self.assertEqual(flags[flags.index("--target") + 1], NEW)
            self.assertEqual(flags[flags.index("--expect") + 1], OLD)
            return dict(active=NEW, previous=OLD, site=site, https=True, files=2)

        plan = dict(commit=REV, release=NEW, version="", files=2)
        args = ship.arguments(["--ssh", "preview", "publish", "yupu", str(self.base)])
        with patch.object(mirror, "local_plan", return_value=plan):
            self.assertEqual(ship.run(args, execute)["active"], NEW)
        args = ship.arguments(["--ssh", "preview", "rollback", "yupu", "--target", NEW, "--expect", OLD])
        ship.run(args, execute)
        self.assertEqual(actions, ["status", "publish", "activate"])
        with self.assertRaisesRegex(ValueError, "receipt"):
            ship.run(args, lambda *_: dict(site="yupu", https=True, previous=NEW, active=NEW))
        args.ssh = "-oProxyCommand=invalid"
        with self.assertRaisesRegex(ValueError, "SSH"):
            ship.run(args)


if __name__ == "__main__":
    unittest.main()
