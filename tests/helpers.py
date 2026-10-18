"""
Shared test helpers. Std-lib only, like the rest of the project.

The project's runnable scripts (server.py, dashboard/server.py,
mitm/capture_bridge.py) are plain scripts, not an installable package, and
the repo path contains spaces -- `importlib.util.spec_from_file_location`
sidesteps both issues cleanly. Importing them this way also means their
`if __name__ == "__main__":` block never runs (the loaded module's
`__name__` is whatever we pass in, not `"__main__"`), so importing never
starts a real server by accident.
"""
import http.client
import importlib.util
import json
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def load_module(name: str, relative_path: str):
    path = ROOT / relative_path
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class LiveServer:
    """Runs a BaseHTTPRequestHandler-based server on an ephemeral port in
    a background thread, for the duration of a `with` block. Real sockets,
    real HTTP -- no mocking of the handler under test.

    Binds straight to port 0 and asks the OS afterwards which port it
    picked, rather than probing a free port on a throwaway socket and
    reusing that number -- the latter has a real TOCTOU race (another
    process, or even this one's next bind, can grab the same port in the
    gap between probing it and the real server claiming it). Worth fixing
    on its own merits, though it turned out not to be the main source of
    this suite's occasional ConnectionAbortedError under repeated runs --
    see the retry note on `request()` below for that."""

    def __init__(self, server_class, handler_class, host="127.0.0.1"):
        self.httpd = server_class((host, 0), handler_class)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.httpd.shutdown()
        self.httpd.server_close()

    @property
    def address(self):
        return f"127.0.0.1:{self.port}"


def request(host_port: str, method: str, path: str, headers=None, body=None, timeout=3,
            retries=2):
    """Minimal real HTTP client -- returns (status, body_text).

    Retries a couple of times, briefly, on ConnectionAbortedError/
    ConnectionResetError only: on this dev machine, security software
    intermittently aborts an otherwise-healthy loopback connection after a
    burst of local socket activity (observed as Windows error 10053 on an
    established connection, with no application-level cause -- server.py
    and dashboard/server.py behave identically whether or not it happens).
    It never retries on a real failure mode like connection-refused or a
    timeout, so it can't paper over an actual regression -- only over this
    one documented environment quirk. See tests/README.md."""
    host, port = host_port.split(":")
    attempt = 0
    while True:
        attempt += 1
        conn = http.client.HTTPConnection(host, int(port), timeout=timeout)
        try:
            data = body.encode("utf-8") if isinstance(body, str) else body
            conn.request(method, path, body=data, headers=headers or {})
            resp = conn.getresponse()
            return resp.status, resp.read().decode("utf-8", errors="replace")
        except (ConnectionAbortedError, ConnectionResetError):
            if attempt > retries:
                raise
            time.sleep(0.2)
        finally:
            conn.close()


def request_json(host_port: str, method: str, path: str, headers=None, body=None):
    status, text = request(host_port, method, path, headers, body)
    return status, (json.loads(text) if text else None)
