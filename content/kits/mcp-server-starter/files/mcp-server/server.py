"""Two read-only MCP tools for DevOps work: endpoint check and log tail."""

import http.client
import ipaddress
import os
import socket
import ssl
import stat
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations

mcp = MCPServer("devops-readonly")

READ_ONLY = ToolAnnotations(read_only_hint=True, destructive_hint=False)
TIMEOUT_SECONDS = 10
MAX_LINES = 500
MAX_BYTES = 64 * 1024


def _checked_addresses(host: str, port: int) -> list[str]:
    """Resolve the host. Refuse it if any address is link-local (cloud metadata)."""
    found = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    addresses = list(dict.fromkeys(entry[4][0] for entry in found))
    for address in addresses:
        ip = ipaddress.ip_address(address.split("%")[0])
        ip = getattr(ip, "ipv4_mapped", None) or ip
        if ip.is_link_local:
            raise ToolError(f"refusing link-local address {ip}")
    return addresses


def _connect_to_first(addresses: list[str], port: int, *args: Any) -> socket.socket:
    """Try each address in turn, as browsers do: localhost is often ::1 first."""
    for address in addresses[:-1]:
        try:
            return socket.create_connection((address, port), *args)
        except OSError:
            continue
    return socket.create_connection((addresses[-1], port), *args)


@mcp.tool(annotations=READ_ONLY)
def check_endpoint(url: str) -> dict[str, Any]:
    """GET an http(s) URL. Report the status, the latency and, for https,
    when the TLS certificate expires. Redirects are not followed."""
    parts = urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.hostname:
        raise ToolError("url must be http:// or https:// with a host")
    if parts.username or parts.password:
        raise ToolError("credentials in the URL are not allowed")

    https = parts.scheme == "https"
    port = parts.port or (443 if https else 80)
    try:
        addresses = _checked_addresses(parts.hostname, port)
    except OSError as error:
        raise ToolError(f"cannot resolve {parts.hostname}: {error}") from error
    path = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
    started = time.monotonic()
    if https:
        conn = http.client.HTTPSConnection(
            parts.hostname, port, timeout=TIMEOUT_SECONDS,
            context=ssl.create_default_context(),
        )
    else:
        conn = http.client.HTTPConnection(parts.hostname, port, timeout=TIMEOUT_SECONDS)
    # Connect to the addresses that were checked, so DNS cannot change in between.
    conn._create_connection = lambda _addr, *args: _connect_to_first(
        addresses, port, *args
    )

    result = {"url": url}
    try:
        conn.connect()
        if https:
            not_after = conn.sock.getpeercert()["notAfter"]
            expires = datetime.fromtimestamp(
                ssl.cert_time_to_seconds(not_after), timezone.utc
            )
            result["tls_expires"] = expires.isoformat()
            result["tls_days_left"] = (expires - datetime.now(timezone.utc)).days
        conn.request("GET", path, headers={"User-Agent": "devops-readonly-mcp"})
        response = conn.getresponse()
        result["status"] = response.status
        result["latency_ms"] = round((time.monotonic() - started) * 1000)
        if response.getheader("Location"):
            result["location"] = response.getheader("Location")
    except ssl.SSLCertVerificationError as error:
        result["error"] = f"TLS verification failed: {error.verify_message}"
    except (OSError, http.client.HTTPException) as error:
        result["error"] = f"{type(error).__name__}: {error}"
    finally:
        conn.close()
    return result


def _allowed_logs() -> dict[str, Path]:
    """Parse LOG_FILES="name=path,name=path". Read on every call."""
    root = Path(os.environ.get("CLAUDE_PROJECT_DIR", "."))
    logs = {}
    for item in os.environ.get("LOG_FILES", "").split(","):
        name, sep, path = item.partition("=")
        if sep and name.strip() and path.strip():
            logs[name.strip()] = root / path.strip()  # absolute paths win
    return logs


@mcp.tool(annotations=READ_ONLY)
def tail_log(name: str, lines: int = 100) -> str:
    """Return the last lines of an allow-listed log. `name` is a key from the
    server's LOG_FILES setting, not a file path."""
    logs = _allowed_logs()
    if name not in logs:
        allowed = ", ".join(sorted(logs)) or "none configured"
        raise ToolError(f"unknown log name. Allowed: {allowed}")
    lines = max(1, min(lines, MAX_LINES))

    # O_NONBLOCK stops a FIFO at the path from hanging the server.
    try:
        fd = os.open(logs[name], os.O_RDONLY | getattr(os, "O_NONBLOCK", 0))
    except OSError as error:
        raise ToolError(f"cannot open log {name}: {error.strerror}") from error
    with os.fdopen(fd, "rb") as handle:
        info = os.fstat(handle.fileno())
        if not stat.S_ISREG(info.st_mode):
            raise ToolError("log path is not a regular file")
        handle.seek(max(0, info.st_size - MAX_BYTES))
        data = handle.read(MAX_BYTES)
    return "\n".join(data.decode("utf-8", errors="replace").splitlines()[-lines:])


if __name__ == "__main__":
    mcp.run()  # stdio transport
