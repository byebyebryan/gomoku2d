#!/usr/bin/env python3
"""Release one pinned static site or restore one installed snapshot."""
import argparse
import json
from pathlib import Path
import re
import shlex
import subprocess
import sys

# Only import the sibling utility. This also works with Python isolated mode.
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mirror  # noqa: E402

REMOTE = ["sudo", "-n", "-u", "mirrorpub", "--", "/usr/bin/python3", "-IB",
          "/usr/local/lib/web-preview/mirror.py"]


def transport(args, command):
    if args.ssh:
        mirror.require(re.fullmatch(r"[a-zA-Z0-9_][a-zA-Z0-9@_.-]{0,127}", args.ssh),
                       "use an SSH config alias")
        argv = ["ssh", "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
                "-o", "ConnectTimeout=12", "--", args.ssh, shlex.join(command)]
    else:
        # A trusted local executable can use the provider's existing remote console.
        # It receives an argument vector, never user input or a shell snippet.
        argv = [str(args.runner.resolve(strict=True)), *command]
    data = subprocess.check_output(argv, stdin=subprocess.DEVNULL, timeout=600)
    return json.loads(data)


def run(args, execute=transport):
    def remote(action, *flags):
        command = [*REMOTE, action, args.site, *flags]
        if args.print_command:
            return shlex.join(command)
        result = execute(args, command)
        mirror.require(result.get("site") == args.site and result.get("https") is True,
                       "unexpected site or no verified HTTPS response")
        mirror.check_id(result["active"])
        return result

    if args.action == "status":
        return remote("status")
    mirror.require(not args.print_command or args.expect, "--expect is required for a console command")
    if args.action == "rollback":
        # This path works even if the current release fails its HTTPS check.
        expected, target = mirror.check_id(args.expect), mirror.check_id(args.target)
        reply = remote("activate", "--target", target, "--expect", expected)
    else:
        plan = mirror.local_plan(args.site, args.repo.resolve(), args.revision, args.version)
        target = plan["release"]
        expected = mirror.check_id(args.expect) if args.expect else remote("status")["active"]
        version = ["--version", plan["version"]] if plan["version"] else []
        reply = remote("publish", "--commit", plan["commit"], "--target", target,
                       "--expect", expected, *version)
    if args.print_command:
        return reply
    if args.action == "publish":
        mirror.require(reply["files"] == plan["files"], "unexpected number of files")
    mirror.require(reply.get("previous") == expected and reply["active"] == target,
                   "unexpected release receipt, check status before retrying")
    return reply


def arguments(argv):
    cli = argparse.ArgumentParser(description=__doc__)
    method = cli.add_mutually_exclusive_group(required=True)
    method.add_argument("--ssh", metavar="ALIAS", help="known host with existing publishing access")
    method.add_argument("--runner", type=Path, help="local remote-execution adapter")
    method.add_argument("--print-command", action="store_true", help="print a console command and exit")
    sub = cli.add_subparsers(dest="action", required=True)
    for action in ("status", "publish", "rollback"):
        cmd = sub.add_parser(action)
        cmd.add_argument("site", choices=mirror.SITES)
        if action == "publish":
            cmd.add_argument("repo", type=Path)
            cmd.add_argument("--revision", default="HEAD")
            cmd.add_argument("--version", default="")
        if action == "rollback":
            cmd.add_argument("--target", required=True)
        if action != "status":
            cmd.add_argument("--expect", required=action == "rollback")
    return cli.parse_args(argv)


if __name__ == "__main__":
    opts = arguments(sys.argv[1:])
    try:
        result = run(opts)
        print(result if opts.print_command else json.dumps(result, sort_keys=True))
    except (ValueError, OSError, subprocess.SubprocessError) as exc:
        raise SystemExit(str(exc)) from exc
