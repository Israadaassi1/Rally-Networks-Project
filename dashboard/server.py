#!/usr/bin/env python3
"""
Rally dashboard server -- presentation layer only, NOT the graded server.

Standard library only. Runs on its own port (default 9090) and does two
unrelated jobs:

  1. Serves the static dashboard (index.html / style.css / app.js).
  2. Same-origin-proxies a handful of read/trigger calls to the REAL
     race-control server (server.py, port 8080) so the browser never has
     to make a cross-origin request and server.py never needs a CORS
     header added to it. Every number the dashboard shows is read live
     from the real server through this proxy -- nothing here is mocked.

It also exposes /api/mitm-events, a tiny in-memory + on-disk event log
that mitm/capture_bridge.py posts to when it reads a REAL captured
credential out of a bettercap/ettercap/tshark log. If no bridge is
running, that list just stays empty -- the dashboard never invents one.

Run:  python3 dashboard/server.py
Then: open http://localhost:9090/  (or http://<this-machine-ip>:9090/
      from another machine on intnet, e.g. a projector laptop)
"""
import json
import mimetypes
import threading
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "0.0.0.0"
PORT = 9090
STATIC_DIR = Path(__file__).parent
DEFAULT_RACE_CONTROL = "192.168.100.10:8080"
EVENTS_FILE = Path(__file__).parent.parent / "mitm" / "events.jsonl"
PROXY_TIMEOUT = 3  # seconds -- a dead server should read as "NO SIGNAL" fast

# The 7 graded scenarios (+ the real plaintext login) as real requests the
# dashboard can fire on demand. Nothing here is a new server.py route --
# these are exactly the requests test_all.sh already makes.
SCENARIOS = {
    "200": {"method": "GET", "path": "/riders/7", "headers": {}, "body": None,
             "label": "GET /riders/7 (rider exists)"},
    "400": {"method": "POST", "path": "/riders/7/telemetry",
             "headers": {"Content-Type": "application/json"}, "body": "not-json",
             "label": "POST /riders/7/telemetry (broken JSON)"},
    "401": {"method": "GET", "path": "/admin", "headers": {}, "body": None,
             "label": "GET /admin (no token)"},
    "403": {"method": "GET", "path": "/admin",
             "headers": {"Authorization": "Bearer token-rider7"}, "body": None,
             "label": "GET /admin (rider token)"},
    "404": {"method": "GET", "path": "/riders/999", "headers": {}, "body": None,
             "label": "GET /riders/999 (no such rider)"},
    "405": {"method": "DELETE", "path": "/health", "headers": {}, "body": None,
             "label": "DELETE /health (wrong verb)"},
    "500": {"method": "GET", "path": "/crash", "headers": {}, "body": None,
             "label": "GET /crash (deliberate crash)"},
    "login": {"method": "POST", "path": "/login",
               "headers": {"Content-Type": "application/json"},
               "body": json.dumps({"username": "official", "password": "rally2026"}),
               "label": "POST /login (real plaintext credentials -- "
                        "this is the request the MITM attack captures)"},
}

_events_lock = threading.Lock()
_events = []  # in-memory cache; also appended to EVENTS_FILE


def _load_existing_events():
    if EVENTS_FILE.exists():
        with EVENTS_FILE.open("r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line:
                    try:
                        _events.append(json.loads(line))
                    except json.JSONDecodeError:
                        pass


def _proxy(method, server, path, headers=None, body=None):
    """Make a real HTTP request to the race-control server and return
    (status_code, text). status_code 0 means unreachable (NO SIGNAL) --
    distinct from any real HTTP status."""
    url = f"http://{server}{path}"
    data = body.encode("utf-8") if isinstance(body, str) else body
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=PROXY_TIMEOUT) as resp:
            return resp.status, resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as e:
        # A 4xx/5xx is a real, successful proxy -- not a failure.
        return e.code, e.read().decode("utf-8", errors="replace")
    except (urllib.error.URLError, OSError, TimeoutError) as e:
        return 0, str(e)


class DashboardHandler(BaseHTTPRequestHandler):

    def _json(self, code, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _static(self, path):
        if path == "/":
            path = "/index.html"
        file_path = (STATIC_DIR / path.lstrip("/")).resolve()
        if STATIC_DIR not in file_path.parents and file_path != STATIC_DIR:
            return self._json(404, {"error": "not found"})
        if not file_path.is_file():
            return self._json(404, {"error": "not found"})
        ctype = mimetypes.guess_type(str(file_path))[0] or "application/octet-stream"
        data = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _query(self):
        if "?" not in self.path:
            return {}
        q = self.path.split("?", 1)[1]
        out = {}
        for pair in q.split("&"):
            if "=" in pair:
                k, v = pair.split("=", 1)
                out[k] = urllib.parse.unquote(v)
        return out

    def do_GET(self):
        path = self.path.split("?")[0]
        params = self._query()
        server = params.get("server", DEFAULT_RACE_CONTROL)

        if path == "/api/health":
            code, text = _proxy("GET", server, "/health")
            return self._json(200, {"status_code": code, "body": text})

        if path == "/api/leaderboard":
            code, text = _proxy("GET", server, "/leaderboard")
            return self._json(200, {"status_code": code, "body": text})

        if path == "/api/mitm-events":
            with _events_lock:
                return self._json(200, {"events": list(_events)})

        return self._static(path)

    def do_POST(self):
        path = self.path.split("?")[0]
        params = self._query()
        server = params.get("server", DEFAULT_RACE_CONTROL)
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length else b""

        if path == "/api/trigger":
            try:
                req = json.loads(raw or b"{}")
            except json.JSONDecodeError:
                return self._json(400, {"error": "bad request body"})
            scenario = SCENARIOS.get(req.get("id"))
            if not scenario:
                return self._json(404, {"error": "unknown scenario id"})
            code, text = _proxy(scenario["method"], server, scenario["path"],
                                 scenario["headers"], scenario["body"])
            return self._json(200, {
                "label": scenario["label"],
                "method": scenario["method"],
                "path": scenario["path"],
                "status_code": code,
                "body": text,
            })

        if path == "/api/mitm-events":
            try:
                event = json.loads(raw)
            except json.JSONDecodeError:
                return self._json(400, {"error": "bad event body"})
            with _events_lock:
                _events.append(event)
                EVENTS_FILE.parent.mkdir(parents=True, exist_ok=True)
                with EVENTS_FILE.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(event) + "\n")
            return self._json(200, {"ok": True})

        return self._json(404, {"error": "unknown route"})

    def log_message(self, fmt, *args):
        print(f"[dashboard] {self.address_string()} {fmt % args}")


if __name__ == "__main__":
    _load_existing_events()
    print(f"Rally dashboard listening on http://{HOST}:{PORT}")
    print(f"Proxying to race-control at {DEFAULT_RACE_CONTROL} by default "
          f"(override per-request with ?server=ip:port)")
    ThreadingHTTPServer((HOST, PORT), DashboardHandler).serve_forever()
