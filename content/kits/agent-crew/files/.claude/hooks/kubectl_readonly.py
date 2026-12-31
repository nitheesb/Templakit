#!/usr/bin/env python3
"""PreToolUse hook for k8s-debugger: allow only read-only kubectl commands.

An allow-list: anything not named here is refused (exit 2).
"""

import json
import re
import shlex
import sys

VERBS = {"get", "describe", "logs", "top", "events", "explain",
         "api-resources", "version"}
PAIRS = {("auth", "can-i"), ("config", "current-context"),
         ("config", "get-contexts"), ("rollout", "status"), ("rollout", "history")}
VALUE_FLAGS = {"-n", "--namespace", "-o", "--output", "-l", "--selector", "-c",
               "--container", "--context", "--tail", "--since", "--sort-by",
               "--field-selector", "--for", "--types", "--revision",
               "--since-time", "--request-timeout"}
SWITCHES = {"-A", "--all-namespaces", "--all-containers", "-p", "--previous",
            "--show-labels", "--containers", "--recursive", "--list",
            "--no-headers", "--timestamps", "--watch=false", "--previous=true",
            "--prefix"}
QUOTED = re.compile(r"""("[^"]*")|'[^'\n]*'""")
SHELL_SYNTAX = re.compile(r"[;&|<>`$\n\\(){}]")


def refusal(command):
    # In single quotes the shell takes everything as it is: '{.items[*].status}'
    if SHELL_SYNTAX.search(QUOTED.sub(r"\1", command)):
        return "shell syntax is not allowed"
    words = shlex.split(command)
    if words[:1] != ["kubectl"]:
        return "only kubectl is allowed"

    positional, rest = [], iter(words[1:])
    for word in rest:
        if not word.startswith("-"):
            positional.append(word)
            continue
        flag = word.split("=", 1)[0]
        if flag in VALUE_FLAGS:
            if "=" not in word:
                next(rest, None)
        elif word[:2] in VALUE_FLAGS and len(word) > 2:
            pass  # attached value, as in -nprod or -oyaml
        elif word not in SWITCHES:
            return f"flag {word} is not on the allow-list"

    if not positional:
        return "no kubectl command found"
    verb = positional[0]
    allowed = (verb in VERBS or tuple(positional[:2]) in PAIRS
               or positional == ["cluster-info"])  # not "cluster-info dump"
    if not allowed:
        return f"'{' '.join(positional[:2])}' is not a read-only command"
    for word in positional[1:]:
        for kind in word.lower().split(","):
            if re.match(r"secrets?($|[./])", kind):
                return "reading Secrets is not allowed"


def main():
    try:
        event = json.load(sys.stdin)
        reason = refusal(event["tool_input"]["command"])
    except Exception as error:  # fail closed
        reason = f"the command could not be checked ({error!r})"
    if reason:
        print(f"Refused: {reason}.", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
