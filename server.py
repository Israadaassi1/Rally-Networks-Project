#!/usr/bin/env python3
"""
Rally Race-Control HTTP server.
Standard library only -- no pip install needed.
Run:  python3 server.py
Then: curl -i http://localhost:8080/health
"""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HOST = "0.0.0.0"   # listen on ALL interfaces so clients on the LAN can reach us
# Port: default 8080, override with `python server.py <port>` or PORT=<port>.
# (Windows reserves some ranges that include 8080 -- see WinError 10013.)
PORT = int(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("PORT", 8080))

# ---- in-memory "database" --------------------------------------------------
RIDERS = {
    7:  {"id": 7,  "name": "A. Ben Salah", "km": 182, "status": "racing"},
    12: {"id": 12, "name": "L. Trabelsi",  "km": 205, "status": "racing"},
    23: {"id": 23, "name": "M. Haddad",    "km": 150, "status": "retired"},
}
USERS = {
    "official": {"password": "rally2026", "role": "admin",  "token": "token-official"},
    "rider7":   {"password": "bike7",     "role": "rider",  "token": "token-rider7"},
}
# reverse lookup: token -> user record
TOKENS = {u["token"]: {"user": name, "role": u["role"]} for name, u in USERS.items()}


class RaceControl(BaseHTTPRequestHandler):

    # -- helper: send a JSON response with a given status code ----------------
    def _send(self, code, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)                      # <-- the status code
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # -- helper: read and parse a JSON request body ---------------------------
    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length else b""
        return json.loads(raw)   # raises ValueError if malformed -> we map to 400

    # ========================= GET routes ===================================
    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/") or "/"

        # Request 1: GET /health
        # Simple liveness check -- no auth, no params. Lets a monitor or the
        # grader confirm the server is up before exercising the real routes.
        if path == "/health":
            return self._send(200, {"status": "up", "service": "race-control"})

        # Request 2: GET /leaderboard
        # Returns every rider sorted by distance covered (km), furthest first.
        # Read-only snapshot of the in-memory RIDERS dict -- always 200.
        if path == "/leaderboard":
            board = sorted(RIDERS.values(), key=lambda r: r["km"], reverse=True)
            return self._send(200, {"leaderboard": board})

        # Request 3: GET /riders/<id>
        # Looks up a single rider by the numeric id in the URL path.
        # Demonstrates three outcomes: 400 (id isn't a number),
        # 404 (no rider with that id), 200 (rider found).
        if path.startswith("/riders/"):
            try:
                rider_id = int(path.split("/")[2])
            except (IndexError, ValueError):
                return self._send(400, {"error": "rider id must be a number"})
            rider = RIDERS.get(rider_id)
            if rider is None:
                return self._send(404, {"error": f"no rider {rider_id}"})   # 404
            return self._send(200, rider)                                   # 200

        # Request 4: GET /admin
        # Protected route -- requires a Bearer token with the admin role.
        # Delegates to _admin() which returns 401 (no/bad token), 403 (not
        # admin), or 200 (authorized). See _admin() below.
        if path == "/admin":
            return self._admin()        # handles 401 / 403 / 200

        # Demo-only route: deliberately throws so handle_one_request() can
        # show the 500 fallback path instead of a raw traceback.
        if path == "/crash":
            raise RuntimeError("boom")  # unhandled -> 500 (see do_* wrapper)

        return self._send(404, {"error": "unknown route"})

    # ========================= POST routes ==================================
    def do_POST(self):
        path = self.path.split("?")[0].rstrip("/") or "/"

        # Request 5a: POST /login
        # Authenticates a username/password pair from the USERS table and
        # hands back that user's bearer token + role. 400 if the body isn't
        # valid JSON, 401 if the credentials don't match, else 200 + token.
        if path == "/login":
            try:
                data = self._read_json()
            except ValueError:
                return self._send(400, {"error": "body must be valid JSON"})  # 400
            user = USERS.get(data.get("username"))
            if not user or user["password"] != data.get("password"):
                return self._send(401, {"error": "bad credentials"})          # 401
            return self._send(200, {"token": user["token"], "role": user["role"]})

        # Request 5b: POST /riders/<id>/telemetry
        # Simulates a rider's device pushing a live position update (km
        # covered) into the in-memory store. Validates the id (400), checks
        # the rider exists (404), then requires a JSON body with a "km"
        # field (400 if missing/malformed) before applying the update (200).
        if path.startswith("/riders/") and path.endswith("/telemetry"):
            try:
                rider_id = int(path.split("/")[2])
            except (IndexError, ValueError):
                return self._send(400, {"error": "rider id must be a number"})
            if rider_id not in RIDERS:
                return self._send(404, {"error": f"no rider {rider_id}"})
            try:
                data = self._read_json()
                km = data["km"]                    # KeyError if missing -> 400
            except (ValueError, KeyError):
                return self._send(400, {"error": "need JSON with a 'km' field"})  # 400
            # km must be a real number, else /leaderboard's sorted() later blows
            # up comparing str vs int. Exclude bool (a subclass of int).
            if not isinstance(km, (int, float)) or isinstance(km, bool):
                return self._send(400, {"error": "km must be a number"})          # 400
            RIDERS[rider_id]["km"] = km
            return self._send(200, {"ok": True, "rider": rider_id, "km": km})

        return self._send(404, {"error": "unknown route"})

    # ========================= /admin auth logic ============================
    def _admin(self):
        auth = self.headers.get("Authorization", "")
        token = auth.replace("Bearer ", "").strip()
        if not token:
            return self._send(401, {"error": "login required"})      # 401: no identity
        who = TOKENS.get(token)
        if who is None:
            return self._send(401, {"error": "invalid token"})       # 401: bad identity
        if who["role"] != "admin":
            return self._send(403, {"error": "officials only"})      # 403: known, not allowed
        return self._send(200, {"panel": "officials", "user": who["user"]})

    # ========================= 405 + 500 handling ===========================
    def _is_known_route(self, path):
        """True if `path` is a route some GET/POST handler serves. Used by the
        wrong-verb handlers so an existing route answers 405 (method not
        allowed) while a truly unknown path answers 404."""
        if path in ("/health", "/leaderboard", "/login", "/admin", "/crash"):
            return True
        if path.startswith("/riders/"):
            parts = path.split("/")
            # /riders/<id>
            if len(parts) == 3 and parts[2]:
                return True
            # /riders/<id>/telemetry
            if len(parts) == 4 and parts[2] and parts[3] == "telemetry":
                return True
        return False

    def do_DELETE(self):
        # wrong verb on a real route -> 405; otherwise the route doesn't
        # exist at all -> 404 (same path normalization as do_GET/do_POST).
        path = self.path.split("?")[0].rstrip("/") or "/"
        if self._is_known_route(path):
            return self._send(405, {"error": "method not allowed here"})  # 405
        return self._send(404, {"error": "unknown route"})                # 404
    do_PUT = do_DELETE

    # turn any unhandled exception into a clean 500 instead of a stack dump
    def handle_one_request(self):
        try:
            super().handle_one_request()
        except Exception:
            try:
                self._send(500, {"error": "internal server error"})  # 500
            except Exception:
                pass

    # quieter, tidier log line (nice during the demo)
    def log_message(self, fmt, *args):
        print(f"[race-control] {self.address_string()} {fmt % args}")


if __name__ == "__main__":
    print(f"Race-control listening on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), RaceControl).serve_forever()
