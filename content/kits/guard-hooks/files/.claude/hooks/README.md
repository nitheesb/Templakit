# Guard hooks

Two `PreToolUse` hooks that stop common mistakes before they run.

- `guard_commands.py`: recursive delete of `/` or home, `terraform destroy`,
  `kubectl delete namespace`, force push to `main` or `master`, and
  `DROP TABLE` sent to `psql`, `mysql`, `mariadb`, `sqlite3` or `sqlcmd`.
- `guard_secrets.py`: reading or editing `.env`, `.env.*`, `*.pem`, `id_rsa`,
  `id_ed25519` and `id_ecdsa`. `.env.example` is allowed.

Test them with `python3 .claude/hooks/test_guard_hooks.py`.

## This is a seat belt, not a security boundary

The hooks match patterns in text. They do not understand your shell. These get
through, and so will other things:

- A script that does the damage: `python3 cleanup.py`, `make nuke`.
- Indirection: `T=/; rm -rf "$T"`, `cat .en*`, `find / -delete`.
- A search over a whole folder that happens to include a secret file.
- SQL run from application code or a migration tool.

The `permissions.deny` rules in `settings.json` are a second layer for Claude's
file tools. For real protection use credentials that cannot do the damage,
branch protection, and a sandbox or container without the secrets in it.

## Notes

- `onFailure: "block"` needs Claude Code 2.1.295 or later. On older versions a
  crashed or missing hook lets the call through.
- On Windows, change `python3` in `settings.json` to your Python executable.
- False positives happen. Run the command yourself, or edit the script.
