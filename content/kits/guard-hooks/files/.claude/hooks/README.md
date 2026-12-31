# Guard hooks

Two `PreToolUse` hooks that stop common mistakes before they run.

- `guard_commands.py`: recursive delete of `/` or home, `terraform destroy` (also
  `tofu` and `terragrunt`), `kubectl delete namespace`, force push to `main` or
  `master` or deleting them on the remote, and `DROP TABLE` sent to `psql`,
  `mysql`, `mariadb`, `sqlite3` or `sqlcmd`.
- `guard_secrets.py`: reading or editing `.env`, `.env.*`, `*.pem`, `id_rsa`,
  `id_ed25519` and `id_ecdsa`. `.env.example`, `.env.sample`, `.env.template` and
  `.env.dist` are allowed.

Both use `shell_words.py`, which splits a command line into the commands in it. It
skips comments and text written to a file with a here-document. It looks inside
`$(...)`, `bash -c`, `eval`, `ssh`, `docker exec` and `x -- command`. The first hook
also follows `cd` and `git checkout`, so it knows what a later `rm -rf *` or a bare
`git push -f` would hit. If it cannot tell which branch that is, it blocks the push.

Commands that show only a file's name, such as `ls -la .env`, `test -f .env` and
`git rm --cached .env`, are allowed. `cp .env.example .env` is allowed when there is
no `.env` yet.

Test them with `python3 .claude/hooks/test_guard_hooks.py`.

## What gets through

The hooks match patterns in text. They do not understand your shell. These get
through, and so will other things:

- A script or program that does the damage: `python3 cleanup.py`, `make nuke`,
  `python3 -c "open('.env')"`.
- Indirection: `T=/; rm -rf "$T"`, `cat .en*`, `find / -delete`, an alias.
- A `cd` inside brackets is read as lasting: `(cd /tmp/x && ls); rm -rf *` in your home
  directory is let through.
- A command after a launcher the hook does not know, without `--`, `exec` or `run`
  in it: `mytool terraform destroy`.
- A search over a whole folder that happens to include a secret file.
- SQL run from a file, from application code or a migration tool. `DROP DATABASE`
  and `TRUNCATE` are not checked.
- Other secret files, such as `.envrc` or `~/.aws/credentials`. Add yours to
  `SECRET_NAMES`.

PowerShell gets less. The hooks check `Remove-Item` and its aliases, file names with
backslashes, and the same programs as above. They do not understand `cmd /c`,
`Invoke-Expression`, `Start-Process`, `-EncodedCommand`, here-strings, `Join-Path` or
.NET calls such as `[IO.File]::ReadAllText`.

The `permissions.deny` rules in `settings.json` are a second layer for Claude's
file tools. For real protection use credentials that cannot do the damage,
branch protection, and a sandbox or container without the secrets in it.

## Notes

- `onFailure: "block"` needs Claude Code 2.1.295 or later. On older versions a
  crashed or missing hook lets the call through.
- On Windows, change `python3` in `settings.json` to your Python executable.
- False positives happen: `find . -name .env` and `scp -i key.pem` are blocked, for
  example. Run the command yourself, or edit the script.
