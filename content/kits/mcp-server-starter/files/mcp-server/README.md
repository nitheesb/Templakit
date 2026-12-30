# devops-readonly MCP server

Two read-only tools:

- `check_endpoint(url)`: HTTP status, latency and TLS certificate expiry.
- `tail_log(name, lines)`: last lines of a log you have allow-listed.

## Install

Run from your project root. Needs Python 3.11 or later.

    python3 -m venv .venv
    .venv/bin/pip install -r mcp-server/requirements.txt
    .venv/bin/python -m pytest mcp-server

## Add to Claude Code

`.mcp.json` in the project root already declares the server. Run `claude` in the
project root and approve the server when asked. Check it with `/mcp`.

On Windows, change `.venv/bin/python` to `.venv/Scripts/python.exe`.

## Allow-list your logs

Set `LOG_FILES` in `.mcp.json` as `name=path` pairs, separated by commas.
Relative paths start at the project root. The model can only pass a name.

## Know the limits

- `check_endpoint` will call any host this machine can reach, including
  internal ones. Only link-local addresses (cloud metadata) are refused.
  It connects directly and ignores `HTTP_PROXY` and `HTTPS_PROXY`.
- Log lines go to the model. Do not list logs that hold secrets or personal data.
- Log text is untrusted input: it can contain instructions aimed at the model.
