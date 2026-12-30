#!/usr/bin/env python3
"""PreToolUse hook: keep Claude from reading or editing secret files.

Exit 0 means no opinion. Exit 2 blocks the call and stderr goes to Claude.
"""

import fnmatch
import json
import os
import sys

sys.dont_write_bytecode = True
from shell_words import segments  # noqa: E402

SECRET_NAMES = (".env", ".env.*", "*.pem", "id_rsa", "id_ed25519", "id_ecdsa")
ALLOWED_NAMES = (".env.example",)


def is_secret(path):
    name = os.path.basename(path.replace("\\", "/").rstrip("/")).lower()
    if name in ALLOWED_NAMES:
        return False
    return any(fnmatch.fnmatchcase(name, pattern) for pattern in SECRET_NAMES)


def secret_in_command(command):
    for words in segments(command):
        prints_text = os.path.basename(words[0]) in ("echo", "printf")
        previous = ""
        for word in words:
            redirected = previous.startswith(("<", ">"))
            previous = word
            if prints_text and not redirected:
                continue  # echo ".env" >> .gitignore is fine
            # Cover --env-file=.env, @.env and HEAD:.env
            for part in word.replace("=", ":").split(":"):
                if is_secret(part.lstrip("@")):
                    return part
    return None


def find_secret(tool, tool_input):
    if tool in ("Bash", "PowerShell"):
        return secret_in_command(tool_input.get("command", ""))
    keys = ["file_path"] if tool != "Grep" else ["path", "glob"]
    for key in keys:
        value = tool_input.get(key)
        if value and is_secret(value):
            return value
    return None


def main():
    try:
        event = json.load(sys.stdin)
        found = find_secret(event.get("tool_name", ""), event.get("tool_input", {}))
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
