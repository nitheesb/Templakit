"""Starts server.py over stdio with the SDK client and calls both tools.

Needs the openssl command line tool to make a throwaway test certificate.
"""

import asyncio
import os
import socket
import ssl
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from mcp import Client, StdioServerParameters
from mcp.server.mcpserver.exceptions import ToolError

import server as server_module

SERVER = Path(__file__).with_name("server.py")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


@pytest.fixture
def https_url(tmp_path):
    key, cert = tmp_path / "key.pem", tmp_path / "cert.pem"
    subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes",
         "-keyout", key, "-out", cert, "-days", "30", "-subj", "/CN=localhost",
         "-addext", "subjectAltName=DNS:localhost,IP:127.0.0.1"],
        check=True, capture_output=True,
    )
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(cert, key)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"https://127.0.0.1:{server.server_port}/health", str(cert)
    server.shutdown()
    server.server_close()


def call(env, calls):
    """Run a list of (tool, arguments) against a fresh server process."""
    async def run():
        params = StdioServerParameters(
            command=sys.executable, args=[str(SERVER)], env={**os.environ, **env}
        )
        async with Client(params) as client:
            tools = [tool.name for tool in (await client.list_tools()).tools]
            results = [await client.call_tool(name, args) for name, args in calls]
            return tools, results

    return asyncio.run(run())


def test_lists_both_tools():
    tools, _ = call({}, [])
    assert sorted(tools) == ["check_endpoint", "tail_log"]


def test_check_endpoint_reports_status_and_expiry(https_url):
    url, cert = https_url
    _, [result] = call({"SSL_CERT_FILE": cert}, [("check_endpoint", {"url": url})])
    data = result.structured_content
    assert data["status"] == 204
    assert data["tls_days_left"] in (29, 30)


def test_check_endpoint_reports_untrusted_certificate(https_url):
    url, _ = https_url
    _, [result] = call({}, [("check_endpoint", {"url": url})])
    assert "TLS verification failed" in result.structured_content["error"]


@pytest.mark.parametrize("url", ["file:///etc/passwd", "http://169.254.169.254/"])
def test_check_endpoint_refuses(url):
    _, [result] = call({}, [("check_endpoint", {"url": url})])
    assert result.is_error


def resolve_to(monkeypatch, *addresses):
    monkeypatch.setattr(server_module.socket, "getaddrinfo", lambda host, port, *a, **k: [
        (socket.AF_INET6 if ":" in ip else socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, port))
        for ip in (addresses if host == "app.test" else [host])
    ])


def test_check_endpoint_tries_the_next_address(monkeypatch):
    web = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    resolve_to(monkeypatch, "::1", "127.0.0.1")
    result = server_module.check_endpoint(f"http://app.test:{web.server_port}/")
    web.shutdown()
    web.server_close()
    assert result.get("status") == 204, result


def test_check_endpoint_refuses_if_any_address_is_link_local(monkeypatch):
    resolve_to(monkeypatch, "127.0.0.1", "169.254.169.254")
    with pytest.raises(ToolError, match="link-local"):
        server_module.check_endpoint("http://app.test/")


def test_tail_log_returns_last_lines(tmp_path):
    log = tmp_path / "app.log"
    log.write_text("one\ntwo\nthree\n")
    _, [result] = call(
        {"LOG_FILES": f"app={log}"}, [("tail_log", {"name": "app", "lines": 2})]
    )
    assert result.content[0].text == "two\nthree"


@pytest.mark.parametrize("name", ["../../etc/passwd", "/etc/passwd", "other"])
def test_tail_log_refuses_anything_not_listed(tmp_path, name):
    _, [result] = call(
        {"LOG_FILES": f"app={tmp_path / 'app.log'}"}, [("tail_log", {"name": name})]
    )
    assert result.is_error
    assert "Allowed: app" in result.content[0].text
