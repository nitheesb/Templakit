#!/usr/bin/env python3
"""PreToolUse hook: keep Claude from reading or editing secret files.

Exit 0 means no opinion. Exit 2 blocks the call and stderr goes to Claude.
"""

import fnmatch
import json
import os
import sys

sys.dont_write_bytecode = True
from shell_words import from_powershell, pipelines  # noqa: E402

SECRET_NAMES = (".env", ".env.*", ".env[*?{[]*", "*.pem", "id_rsa", "id_ed25519", "id_ecdsa")
ALLOWED_NAMES = (".env.example", ".env.sample", ".env.template", ".env.dist")
# These show a file's name or details, never what is in it.
NAME_ONLY = {"echo", "printf", "test", "[", "[[", "ls", "stat", "chmod", "test-path"}
GIT_NAME_ONLY = {"check-ignore", "commit", "ls-files"}
# The value of these options is a pattern to leave out, or a public certificate.
HARMLESS_OPTIONS = ("--exclude", "--exclude-dir", "--cacert")


def is_secret(path):
    name = os.path.basename(path.rstrip("/")).lower()
    if name in ALLOWED_NAMES:
        return False
    return any(fnmatch.fnmatchcase(name, pattern) for pattern in SECRET_NAMES)


def words_that_matter(command, cwd):
    """The words that could make this command read or change a file."""
    program, args = command.program, command.args
    if program in NAME_ONLY:
        return []
    if program == "git" and (GIT_NAME_ONLY & set(args) or {"rm", "--cached"} <= set(args)):
        return []
    if program == "cp" and args and not os.path.exists(os.path.join(cwd, args[-1])):
        args = args[:-1]  # cp .env.example .env, when there is no .env to lose
    return [word for before, word in zip([""] + args, args)
            if before not in HARMLESS_OPTIONS
            and not word.startswith(tuple(f"{o}=" for o in HARMLESS_OPTIONS))]


def secret_in_command(text, cwd):
    for pipeline in pipelines(text):
        for command in pipeline:
            for word in words_that_matter(command, cwd) + command.files:
                # Cover --env-file=.env, @.env and HEAD:.env
                for part in word.replace("=", ":").split(":"):
                    if is_secret(part.lstrip("@")):
                        return part
    return None


def find_secret(tool, tool_input, cwd):
    if tool == "Bash":
        return secret_in_command(tool_input.get("command", ""), cwd)
    if tool == "PowerShell":
        return secret_in_command(from_powershell(tool_input.get("command", "")), cwd)
    keys = ["file_path"] if tool != "Grep" else ["path", "glob"]
    for key in keys:
        value = tool_input.get(key)
        if value and is_secret(value.replace("\\", "/")):
            return value
    return None


def main():
    try:
        event = json.load(sys.stdin)
        found = find_secret(event.get("tool_name", ""), event.get("tool_input", {}),
                            event.get("cwd") or ".")
    except Exception as error:  # fail closed
        print(f"Blocked: the guard could not check this call ({error!r})", file=sys.stderr)
        return 2
    if found:
        print(f"Blocked by guard_secrets: {found} looks like a secret file. "
              "Do not read it another way. Use .env.example or ask the user.",
              file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
