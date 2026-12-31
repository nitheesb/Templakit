#!/usr/bin/env python3
"""PreToolUse hook: block a short list of destructive shell commands.

Exit 0 means no opinion. Exit 2 blocks the call and stderr goes to Claude.
"""

import json
import os
import re
import subprocess
import sys

sys.dont_write_bytecode = True
from shell_words import SQL_CLIENTS, from_powershell, pipelines  # noqa: E402

PROTECTED_BRANCHES = {"main", "master"}
REMOVE_ITEM = {"remove-item", "ri", "rm", "rmdir", "rd", "del", "erase"}
UNKNOWN = "?"  # a directory or branch we cannot work out from the text


def positionals(args, takes_value=()):
    """The arguments that are not options or the values of options."""
    words, skip = [], False
    for arg in args:
        if skip:
            skip = False
        elif arg.startswith("-"):
            skip = arg in takes_value
        else:
            words.append(arg)
    return words


def resolve(path, cwd):
    """An absolute path, or UNKNOWN if it depends on a variable."""
    path = re.sub(r"^(\$HOME|\$\{HOME\}|\$env:USERPROFILE)(?=/|$)", "~", path, flags=re.I)
    path = os.path.join(cwd, os.path.expanduser(path))
    return UNKNOWN if "$" in path or UNKNOWN in path else os.path.normpath(path)


def check_rm(args, cwd, powershell):
    if powershell:
        recursive = any(re.match(r"-r|/s$", a, re.I) for a in args)
    else:
        recursive = any(re.match(r"--recursive$|-[^-]*[rR]", a) for a in args)
    if not recursive:
        return
    home = os.path.normpath(os.path.expanduser("~"))
    for target in positionals(args):
        target = re.sub(r"(^|/)\.?\*$", r"\1", target)  # x/* and x/.* empty x
        path = resolve(target, cwd)
        inside = path.rstrip(os.sep) + os.sep
        if home == path or home.startswith(inside) or re.match(r"[A-Za-z]:/?$", target):
            return "recursive delete of / or the home directory"


def check_terraform(args):
    words = positionals(args)
    destroy_flag = any(re.match(r"--?destroy(=true)?$", a) for a in args)
    if words[:1] == ["destroy"] or (words[:1] == ["apply"] and destroy_flag):
        return "terraform destroy"


def check_terragrunt(args):
    words = [w for w in positionals(args) if w not in ("run", "run-all")]
    return check_terraform(words[:1] + [a for a in args if a.startswith("-")])


def check_kubectl(args):
    words = positionals(args, {
        "-n", "--namespace", "--context", "--cluster", "--kubeconfig", "--user", "-l",
        "--selector", "-f", "--filename", "--timeout", "--grace-period", "-o", "--output",
        "--field-selector", "--request-timeout", "--as", "-v", "-s", "--server"})
    dry_run = any(re.match(r"--dry-run(=client|=server)?$", a) for a in args)
    if words[:1] == ["delete"] and not dry_run:
        named = words[1:2] + [w for w in words[2:] if "/" in w]
        kinds = {k.split("/")[0] for w in named for k in w.lower().split(",")}
        if kinds & {"namespace", "namespaces", "ns"}:
            return "kubectl delete namespace"


class Git:
    """Follows `git checkout` in earlier commands, to know what a bare push sends."""

    def __init__(self):
        self.branches = {}  # directory -> branch checked out by this command line

    def current_branch(self, cwd):
        if cwd in self.branches or cwd == UNKNOWN:
            return self.branches.get(cwd, UNKNOWN)
        try:
            return subprocess.run(
                ["git", "-C", cwd, "branch", "--show-current"],
                capture_output=True, text=True, timeout=5,
            ).stdout.strip()
        except (OSError, subprocess.SubprocessError):
            return ""

    def check(self, args, cwd):
        while args and args[0].startswith("-"):  # global options come first
            if args[0] == "-C" and len(args) > 1:
                cwd = resolve(args[1], cwd)
            args = args[2:] if args[0] in ("-C", "-c") else args[1:]
        if args[:1] == ["push"]:
            return self.check_push(args[1:], cwd)
        if args[:1] in (["checkout"], ["switch"]) and "--" not in args:
            names = [a for a in args[1:] if a == "-" or not a.startswith("-")]
            if names and not os.path.exists(os.path.join(cwd, names[0])):  # not a file
                self.branches[cwd] = UNKNOWN if re.search(r"^-$|\$", names[0]) else names[0]

    def check_push(self, args, cwd):
        flags = [a for a in args if a.startswith("-")]
        refs = positionals(args, {"-o", "--push-option"})[1:]  # the first is the remote
        targets = {r.lstrip("+").split(":")[-1].removeprefix("refs/heads/") for r in refs}
        deleted = {r[1:].removeprefix("refs/heads/") for r in refs if r.startswith(":")}
        if {"-d", "--delete"} & set(flags):
            deleted = targets
        if deleted & PROTECTED_BRANCHES:
            return "deleting main or master on the remote"

        forced = any(re.match(r"--force|--mirror$|-[^-]*f", f) for f in flags)
        if not forced and not any(r.startswith("+") for r in refs):
            return
        # "$()" is how the parser writes $(git branch --show-current)
        if {"HEAD", "@", "$()"} & targets or (not refs and "--tags" not in flags):
            targets.add(self.current_branch(cwd))
        if targets & PROTECTED_BRANCHES or {"--all", "--mirror"} & set(flags):
            return "force push to main or master"
        if UNKNOWN in targets:
            return "force push to a branch the guard cannot work out. Name the branch"


def reason_to_block(command, cwd, powershell=False):
    git = Git()
    for pipeline in pipelines(from_powershell(command) if powershell else command):
        if any(c.program in SQL_CLIENTS for c in pipeline):
            text = "\n".join("\n".join(c.words) + "\n" + c.stdin for c in pipeline)
            if re.search(r"\bdrop\s+table\b", text, re.IGNORECASE):
                return "DROP TABLE sent to a database client"
        for item in pipeline:
            reason, program, args = None, item.program, item.args
            if program in ("cd", "pushd", "set-location"):
                target = (positionals(args) or ["~"])[0]
                cwd = UNKNOWN if "-" in args else resolve(target, cwd)
            elif program == "rm" or powershell and program in REMOVE_ITEM:
                reason = check_rm(args, cwd, powershell)
            elif program in ("terraform", "tofu"):
                reason = check_terraform(args)
            elif program == "terragrunt":
                reason = check_terragrunt(args)
            elif program == "kubectl":
                reason = check_kubectl(args)
            elif program == "git":
                reason = git.check(args, cwd)
            if reason:
                return reason


def main():
    try:
        event = json.load(sys.stdin)
        command = event.get("tool_input", {}).get("command", "")
        cwd = os.path.abspath(event.get("cwd") or ".")
        reason = reason_to_block(command, cwd, event.get("tool_name") == "PowerShell")
    except Exception as error:  # fail closed
        print(f"Blocked: the guard could not check this call ({error!r})", file=sys.stderr)
        return 2
    if reason:
        print(f"Blocked by guard_commands: {reason}. Do not work around this. "
              "Ask the user to run it themselves if it is really needed.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
