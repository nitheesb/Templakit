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
from shell_words import segments  # noqa: E402

SHELLS = {"bash", "sh", "zsh", "dash"}
PROGRAMS = SHELLS | {"rm", "terraform", "tofu", "kubectl", "git", "eval", "ssh"}
WRAPPERS = {"sudo", "doas", "env", "nohup", "time", "nice", "timeout", "xargs",
            "command", "exec", "then", "do", "else", "if", "while", "!", "{"}
SQL_CLIENTS = {"psql", "mysql", "mariadb", "sqlite3", "sqlcmd"}
PROTECTED_BRANCHES = {"main", "master"}
ASSIGNMENT = re.compile(r"^[A-Za-z_]\w*=")


def name_of(word):
    return os.path.basename(word)


def program_and_args(words):
    """Skip VAR=x prefixes and wrappers such as sudo to find the program."""
    while words and ASSIGNMENT.match(words[0]):
        words = words[1:]
    if words and name_of(words[0]) in WRAPPERS:
        for i, word in enumerate(words[1:], 1):
            if name_of(word) in PROGRAMS | SQL_CLIENTS:
                return name_of(word), words[i + 1:]
        return "", []
    return (name_of(words[0]), words[1:]) if words else ("", [])


def is_root_or_home(target):
    home = os.path.expanduser("~")
    for prefix in ("${HOME}", "$HOME", home, "~"):
        if target == prefix or target.startswith(prefix + "/"):
            target = "~" + target[len(prefix):]
            break
    target = re.sub(r"/+", "/", target)
    while target.endswith(("/*", "/.")) or (len(target) > 1 and target.endswith("/")):
        target = target[:-2] if target.endswith(("/*", "/.")) else target[:-1]
        target = target or "/"
    return target in ("/", "~")


def check_rm(args):
    recursive = any(
        a == "--recursive" or (re.match(r"^-[^-]", a) and ("r" in a or "R" in a))
        for a in args
    )
    if recursive and any(is_root_or_home(a) for a in args if not a.startswith("-")):
        return "recursive delete of / or the home directory"


def check_terraform(args):
    words = [a for a in args if not a.startswith("-")]
    if words[:1] == ["destroy"] or (words[:1] == ["apply"] and "-destroy" in args):
        return "terraform destroy"


def check_kubectl(args):
    takes_value = {"-n", "--namespace", "--context", "--cluster", "--kubeconfig",
                   "--user", "-l", "--selector", "-f", "--filename"}
    words, skip = [], False
    for arg in args:
        if skip:
            skip = False
        elif arg in takes_value:
            skip = True
        elif not arg.startswith("-"):
            words.append(arg)
    if words[:1] == ["delete"] and len(words) > 1:
        kinds = {w.split("/")[0] for w in words[1].lower().split(",")}
        if kinds & {"namespace", "namespaces", "ns"}:
            return "kubectl delete namespace"


def current_branch(cwd):
    try:
        return subprocess.run(
            ["git", "-C", cwd, "branch", "--show-current"],
            capture_output=True, text=True, timeout=5,
        ).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return ""


def check_git(args, cwd):
    while args and args[0].startswith("-"):  # global options before "push"
        if args[0] == "-C" and len(args) > 1:
            cwd = os.path.join(cwd, args[1])
        args = args[2:] if args[0] in ("-C", "-c") else args[1:]
    if args[:1] != ["push"]:
        return
    flags = [a for a in args[1:] if a.startswith("-")]
    positional = [a for a in args[1:] if not a.startswith("-")]
    refspecs = positional[1:]  # the first is the remote
    forced = any(
        f.startswith("--force") or f == "--mirror" or re.match(r"^-[^-]*f", f)
        for f in flags
    ) or any(r.startswith("+") for r in refspecs)
    if not forced:
        return
    targets = {r.lstrip("+").split(":")[-1].removeprefix("refs/heads/") for r in refspecs}
    if not targets or "HEAD" in targets:
        targets.add(current_branch(cwd))
    if targets & PROTECTED_BRANCHES or {"--all", "--mirror"} & set(flags):
        return "force push to main or master"


def reason_to_block(command, cwd, depth=0):
    parsed = [program_and_args(words) for words in segments(command)]
    if any(p in SQL_CLIENTS for p, _ in parsed) and re.search(
        r"\bdrop\s+table\b", command, re.IGNORECASE
    ):
        return "DROP TABLE sent to a database client"
    for program, args in parsed:
        reason, nested = None, None
        if program == "rm":
            reason = check_rm(args)
        elif program in ("terraform", "tofu"):
            reason = check_terraform(args)
        elif program == "kubectl":
            reason = check_kubectl(args)
        elif program == "git":
            reason = check_git(args, cwd)
        elif program in SHELLS:
            for i, arg in enumerate(args[:-1]):
                if re.match(r"^-[a-z]*c$", arg):
                    nested = args[i + 1]
                    break
        elif program == "eval":
            nested = " ".join(args)
        elif program == "ssh" and len(args) > 1:
            nested = args[-1]
        if nested and depth < 3:
            reason = reason_to_block(nested, cwd, depth + 1)
        if reason:
            return reason


def main():
    try:
        event = json.load(sys.stdin)
        command = event.get("tool_input", {}).get("command", "")
        reason = reason_to_block(command, event.get("cwd") or ".")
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
