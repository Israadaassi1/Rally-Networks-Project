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
import os
import re
import threading
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HOST = "0.0.0.0"
# Port + static root are env-overridable so the SAME server can run a second
# instance for the client-facing site (GUI 2) without a separate backend:
#   RALLY_PORT=8090 RALLY_STATIC_DIR=../public-site RALLY_PUBLIC_MODE=1 python dashboard/server.py
# Both instances share the identical, already-tested proxy + allowlist. The
# public site only ever calls the read-only /api/leaderboard + rider-lookup op.
PORT = int(os.environ.get("RALLY_PORT", 9090))
_static_override = os.environ.get("RALLY_STATIC_DIR")
STATIC_DIR = (Path(_static_override).resolve() if _static_override
              else Path(__file__).parent)
# Public mode (the client-facing site, GUI 2): serve static + the read-only
# leaderboard proxy ONLY. Admin/trigger/crash/login/telemetry and the MITM
# capture feed are hard-404'd so the public instance can never expose internal
# diagnostics or captured credentials, even to someone hitting the URLs by hand.
PUBLIC_MODE = os.environ.get("RALLY_PUBLIC_MODE", "").strip().lower() in ("1", "true", "yes")
PUBLIC_GET_ROUTES = {"/api/leaderboard", "/api/health"}
# Local single-machine demo is the default. Multi-machine lab runs override it
# with RALLY_RACE_CONTROL=192.168.100.10:8080 (and must also allowlist it, see
# RALLY_ALLOWED_SERVERS below). Validated at import so a typo fails loudly.
LOCAL_RACE_CONTROL = "127.0.0.1:8080"
DEFAULT_RACE_CONTROL = os.environ.get("RALLY_RACE_CONTROL", LOCAL_RACE_CONTROL).strip() or LOCAL_RACE_CONTROL
EVENTS_FILE = Path(__file__).parent.parent / "mitm" / "events.jsonl"
PROXY_TIMEOUT = 3  # seconds -- a dead server should read as "NO SIGNAL" fast

# Destination allowlist. The proxy will only forward to an upstream whose
# host:port is on this list -- so even a syntactically valid ?server= can't
# point the dashboard at an unintended machine (an internal host, someone
# else's laptop, a service on a different port). It always contains the
# configured default + loopback for single-machine use; teammates add their
# own reachable server addresses via RALLY_ALLOWED_SERVERS (comma-separated
# host:port list) rather than editing this file -- keeps it portable.
#   e.g.  RALLY_ALLOWED_SERVERS="10.42.0.5:8080,192.168.0.23:8080"
def _build_allowlist():
    # Loopback is always allowed (single-machine demo). The lab server stays on
    # the list so multi-machine mode works by just setting RALLY_RACE_CONTROL,
    # no allowlist edit needed. The configured default is always allowlisted.
    allowed = {DEFAULT_RACE_CONTROL, "127.0.0.1:8080", "localhost:8080",
               "192.168.100.10:8080"}
    extra = os.environ.get("RALLY_ALLOWED_SERVERS", "")
    for item in extra.split(","):
        item = item.strip()
        if item:
            allowed.add(item)
    return allowed


ALLOWED_SERVERS = _build_allowlist()

# host[:port] only -- a hostname/IPv4 and an optional port. No scheme, no path,
# no userinfo, no query. This is the whole open-proxy guard: the proxy only ever
# forwards our own fixed project paths (see SCENARIOS + the two read routes), so
# the only attacker-controllable part is this upstream address. Reject anything
# that isn't a plain host:port and the dashboard can't be pointed at ssh ports,
# credential endpoints, or arbitrary external hosts via a crafted ?server=.
_SERVER_RE = re.compile(r"^[A-Za-z0-9.\-]{1,255}(:\d{1,5})?$")


def valid_server(server: str) -> bool:
    """True if `server` is a syntactically valid bare host or host:port
    (port 1..65535). Syntax only -- see allowed_server() for the policy gate."""
    if not server or not _SERVER_RE.match(server):
        return False
    if ":" in server:
        port = int(server.rsplit(":", 1)[1])
        return 1 <= port <= 65535
    return True


if not valid_server(DEFAULT_RACE_CONTROL):
    raise SystemExit(
        f"RALLY_RACE_CONTROL is not a valid host:port: {DEFAULT_RACE_CONTROL!r}")


def allowed_server(server: str) -> bool:
    """The actual gate the proxy uses: a destination must be syntactically
    valid AND on the allowlist. Syntax alone isn't enough -- 'evil.com:8080'
    parses fine but must still be refused unless an operator opted it in via
    RALLY_ALLOWED_SERVERS."""
    return valid_server(server) and server in ALLOWED_SERVERS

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


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Do NOT follow redirects. Default urllib follows 3xx automatically, which
    would let an allowlisted upstream bounce the proxy to an off-allowlist host
    (the allowlist is only checked on the first hop) -- defeating the whole
    destination restriction. We surface the 3xx as a plain status code instead,
    so a redirect is visible, never silently followed."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_OPENER = urllib.request.build_opener(_NoRedirect)


def _proxy(method, server, path, headers=None, body=None):
    """Make a real HTTP request to the race-control server and return
    (status_code, text). status_code 0 means unreachable (NO SIGNAL) --
    distinct from any real HTTP status. Redirects are not followed (see
    _NoRedirect) so the destination can never leave the allowlist."""
    url = f"http://{server}{path}"
    data = body.encode("utf-8") if isinstance(body, str) else body
    req = urllib.request.Request(url, data=data, method=method, headers=headers or {})
    try:
        with _OPENER.open(req, timeout=PROXY_TIMEOUT) as resp:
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

    def _public_blocked(self, path):
        """In public mode, any /api route not on the read-only allowlist is
        404'd (indistinguishable from a nonexistent route). Static files are
        always fine. Returns True if it handled (blocked) the request."""
        if PUBLIC_MODE and path.startswith("/api/") and path not in PUBLIC_GET_ROUTES:
            self._json(404, {"error": "not found"})
            return True
        return False

    def do_GET(self):
        path = self.path.split("?")[0]
        params = self._query()
        server = params.get("server", DEFAULT_RACE_CONTROL)

        if self._public_blocked(path):
            return

        if path in ("/api/health", "/api/leaderboard"):
            if not allowed_server(server):
                return self._bad_server(server)
            upstream = "/health" if path == "/api/health" else "/leaderboard"
            code, text = _proxy("GET", server, upstream)
            return self._json(200, {"status_code": code, "body": text})

        if path == "/api/config":
            # One source of truth for the HQ address: the frontend seeds its
            # input from here, so app.js/index.html never hardcode an IP that
            # could drift from the proxy's actual default/allowlist.
            return self._json(200, {"default_server": DEFAULT_RACE_CONTROL,
                                    "allowed_servers": sorted(ALLOWED_SERVERS)})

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

        # Public site never writes: in public mode every POST /api route is
        # 404'd (blocks trigger/call/crash/mitm-events ingestion).
        if PUBLIC_MODE and path.startswith("/api/"):
            return self._json(404, {"error": "not found"})

        if path == "/api/trigger":
            try:
                req = json.loads(raw or b"{}")
            except json.JSONDecodeError:
                return self._json(400, {"error": "bad request body"})
            scenario = SCENARIOS.get(req.get("id"))
            if not scenario:
                return self._json(404, {"error": "unknown scenario id"})
            if not allowed_server(server):
                return self._bad_server(server)
            code, text = _proxy(scenario["method"], server, scenario["path"],
                                 scenario["headers"], scenario["body"])
            return self._json(200, {
                "label": scenario["label"],
                "method": scenario["method"],
                "path": scenario["path"],
                "status_code": code,
                "body": text,
            })

        if path == "/api/call":
            return self._handle_call(server, raw)

        if path == "/api/mitm-events":
            try:
                event = json.loads(raw)
            except json.JSONDecodeError:
                return self._json(400, {"error": "bad event body"})
            # A capture event is a JSON object. Reject arrays/scalars so the
            # feed can't be polluted with junk the consumer renders as blank
            # rows (and the on-disk log stays one-object-per-line).
            if not isinstance(event, dict):
                return self._json(400, {"error": "event must be a JSON object"})
            with _events_lock:
                _events.append(event)
                EVENTS_FILE.parent.mkdir(parents=True, exist_ok=True)
                with EVENTS_FILE.open("a", encoding="utf-8") as f:
                    f.write(json.dumps(event) + "\n")
            return self._json(200, {"ok": True})

        return self._json(404, {"error": "unknown route"})

    def _bad_server(self, server):
        """Uniform refusal for a disallowed upstream. status_code 0 keeps the
        UI's 'disconnected' contract (never mistakable for a real HTTP code)."""
        return self._json(400, {"status_code": 0,
                                "body": f"server address not allowed: {server!r}"})

    def _handle_call(self, server, raw):
        """Parameterized project API calls for the dashboard's interactive
        forms (rider lookup, telemetry, login, crash). The caller picks an
        `op` from a FIXED allowlist and supplies validated params -- it never
        supplies a path, so this is not a general path proxy. Each op maps to
        exactly one real server.py route, built here from clean params."""
        try:
            req = json.loads(raw or b"{}")
        except json.JSONDecodeError:
            return self._json(400, {"error": "bad request body"})
        if not allowed_server(server):
            return self._bad_server(server)

        op = req.get("op")
        try:
            method, upstream, headers, body = self._build_call(op, req)
        except ValueError as e:
            return self._json(400, {"error": str(e)})

        code, text = _proxy(method, server, upstream, headers, body)
        return self._json(200, {"op": op, "method": method, "path": upstream,
                                "status_code": code, "body": text})

    @staticmethod
    def _build_call(op, req):
        """Translate an allowlisted op + params into (method, path, headers,
        body). Raises ValueError (-> 400) on an unknown op or a bad param --
        the same validation the real server does, done early so a typo shows
        as a clear dashboard error instead of a confusing upstream response."""
        if op == "rider":
            rid = str(req.get("rider_id", "")).strip()
            if not rid.isdigit():
                raise ValueError("rider_id must be a positive integer")
            return "GET", f"/riders/{rid}", {}, None
        if op == "telemetry":
            rid = str(req.get("rider_id", "")).strip()
            if not rid.isdigit():
                raise ValueError("rider_id must be a positive integer")
            km = req.get("km")
            if not isinstance(km, (int, float)) or isinstance(km, bool):
                raise ValueError("km must be a number")
            return ("POST", f"/riders/{rid}/telemetry",
                    {"Content-Type": "application/json"}, json.dumps({"km": km}))
        if op == "login":
            user = req.get("username", "")
            pw = req.get("password", "")
            if not isinstance(user, str) or not isinstance(pw, str):
                raise ValueError("username and password must be strings")
            return ("POST", "/login", {"Content-Type": "application/json"},
                    json.dumps({"username": user, "password": pw}))
        if op == "crash":
            return "GET", "/crash", {}, None
        if op == "query":
            # Forward a real QUERY /riders. The dashboard passes the filter
            # object straight through; server.py does the authoritative field
            # validation (unknown field -> 400 etc.), so we don't duplicate it
            # here. `filters` must be a JSON object, nothing else.
            filters = req.get("filters", {})
            if not isinstance(filters, dict):
                raise ValueError("filters must be a JSON object")
            return ("QUERY", "/riders",
                    {"Content-Type": "application/json"}, json.dumps(filters))
        raise ValueError(f"unknown op: {op!r}")

    def log_message(self, fmt, *args):
        print(f"[dashboard] {self.address_string()} {fmt % args}")


if __name__ == "__main__":
    _load_existing_events()
    print(f"Rally dashboard listening on http://{HOST}:{PORT}")
    print(f"Proxying to race-control at {DEFAULT_RACE_CONTROL} by default "
          f"(set RALLY_RACE_CONTROL=host:port for multi-machine; "
          f"override per-request with ?server=ip:port)")
    ThreadingHTTPServer((HOST, PORT), DashboardHandler).serve_forever()
