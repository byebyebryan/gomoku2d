#!/usr/bin/env python3
"""Build the two verified releases for a Workers Static Assets direct upload."""
import argparse
import json
from pathlib import Path
import shutil
import sys
import tempfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import mirror  # noqa: E402

OMIT = {"CNAME", ".nojekyll", "robots.txt"}
ASSETS = {"html_handling": "none", "not_found_handling": "none", "run_worker_first": True}


def emit(stage, builds):
    manifest, objects = {}, {}
    for site in mirror.SITES:
        plan, folder = builds[site]
        mirror.require(plan["site"] == site, "unexpected release")
        files = mirror.verified(folder.resolve(strict=True), plan["release"])
        for name, (size, digest) in files.items():
            if name in OMIT:
                continue
            mime = mirror.MIME[Path(name).suffix]
            key = mirror.sha((digest + ";" + mime).encode())[:32]
            manifest["/" + site + "/" + name] = {"hash": key, "size": size}
            record = {"mime": mime, "sha256": digest, "size": size}
            if key in objects:
                mirror.require(objects[key] == record, "conflicting object identifier")
                continue
            data = (folder / name).read_bytes()
            mirror.require(mirror.sha(data) == digest, "source changed during packaging")
            mirror.write(stage, "objects/" + key, data)
            objects[key] = record
    lengths = {key: value["size"] for key, value in objects.items()}
    table = json.dumps(lengths, sort_keys=True, separators=(",", ":"))
    code = (HERE / "route.mjs").read_text(encoding="utf-8").rstrip() + "\n\n"
    marker = "const bundleLengths = {};"
    mirror.require(code.count(marker) == 1, "missing size table marker")
    code = code.replace(marker, "const bundleLengths = " + table + ";")
    metadata = json.loads((HERE / "worker-metadata.json").read_text())
    metadata["bindings"] = [{"name": "MODE", "type": "plain_text", "text": "edge"},
                            {"name": "ASSETS", "type": "assets"}]
    metadata["assets"] = {"config": ASSETS}
    mirror.write(stage, metadata["main_module"], code.encode())
    for path, value in (("manifest", manifest), ("objects", objects), ("metadata", metadata),
                        ("releases", {k: v[0] for k, v in builds.items()})):
        mirror.write(stage, path + ".json", (json.dumps(value, sort_keys=True, indent=2) + "\n").encode())
    return dict(publicPaths=len(manifest), uniqueObjects=len(objects), worker=mirror.sha(code.encode()))


def build(args):
    game = mirror.local_plan("gomoku2d", args.game_repo.resolve(), args.game_revision, args.version)
    book = mirror.local_plan("yupu", args.book_repo.resolve(), args.book_revision, "")
    output = args.out.absolute()
    mirror.require(not output.exists() and not output.is_symlink(), "use a new output directory")
    # Keep the private upload package and a temporary download outside both source trees.
    for source in (args.game_repo, args.book_repo, args.game_dir):
        if source:
            mirror.require(not output.resolve().is_relative_to(source.resolve()), "output inside a source tree")
    work = Path(tempfile.mkdtemp(prefix=".package-", dir=output.parent))
    try:
        game_dir = args.game_dir
        if not game_dir:
            game_dir = work / "download"
            game_dir.mkdir()
            mirror.fetch_game(game_dir, game["commit"], args.version, game["release"])
        stage = work / "bundle"
        stage.mkdir(mode=0o700)
        result = emit(stage, {"gomoku2d": (game, game_dir), "yupu": (book, args.book_repo / "docs")})
        stage.rename(output)
        return result
    finally:
        shutil.rmtree(work)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--version", required=True, help="verified game version")
    cli.add_argument("--game-repo", type=Path, default=HERE.parents[1])
    cli.add_argument("--game-revision", default="HEAD")
    cli.add_argument("--game-dir", type=Path, help="verified Pages artifact, else fetch from Pages")
    cli.add_argument("--book-repo", type=Path, required=True)
    cli.add_argument("--book-revision", default="HEAD", help="must match the checked-out docs tree")
    cli.add_argument("--out", type=Path, required=True)
    try:
        print(json.dumps(build(cli.parse_args()), sort_keys=True))
    except (ValueError, KeyError, OSError) as err:
        raise SystemExit(str(err)) from err
