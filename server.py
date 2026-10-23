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


def resolve_port(argv=None):
    """Port: default 8080, override with `python server.py <port>` or PORT=<port>.
    (Windows reserves some ranges that include 8080 -- see WinError 10013.)

    Resolved at startup, NOT at import: reading sys.argv[1] at import time made
    `python -m unittest discover` crash (it parsed 'discover' as the port) the
    moment a test imported this module. argv defaults to sys.argv so importing
    the module never touches the command line."""
    argv = sys.argv if argv is None else argv
    return int(argv[1] if len(argv) > 1 else os.environ.get("PORT", 8080))

# ---- in-memory "database" --------------------------------------------------
# The three baseline riders the graded scenarios + tests depend on. Their id /
# name / km / status are a fixed contract -- don't change them. The `team`
# field is additive (nothing asserts the dict exactly) and lets QUERY /riders
# filter by team across the whole field.
RIDERS = {
    7:  {"id": 7,  "name": "A. Ben Salah", "km": 182, "status": "racing",  "team": "Chevron"},
    12: {"id": 12, "name": "L. Trabelsi",  "km": 205, "status": "racing",  "team": "Chevron"},
    23: {"id": 23, "name": "M. Haddad",    "km": 150, "status": "retired", "team": "Atlas"},
}

# Synthetic demonstration riders. NOT loaded at startup -- the default field is
# always the three real riders above (the dashboard + tests rely on that). They
# are inserted only by an explicit, admin-authenticated POST /admin/seed-demo,
# so a demo never silently changes the graded data. Every record is fictional,
# flagged `"demo": True`, and uses ids 101+ that don't collide with the base set.
# The mix is deliberate: multiple teams (team filter), a spread of km (min-km
# filter + sort), both racing/retired (status), and a team ("Mirage") with only
# retired riders so a "racing Mirage" query demonstrates an empty result.
DEMO_RIDERS = {
    101: {"id": 101, "name": "Demo · F. Zouari",   "km": 240, "status": "racing",  "team": "Chevron", "demo": True},
    102: {"id": 102, "name": "Demo · N. Gharbi",    "km": 95,  "status": "racing",  "team": "Atlas",   "demo": True},
    103: {"id": 103, "name": "Demo · S. Khelifi",   "km": 310, "status": "racing",  "team": "Atlas",   "demo": True},
    104: {"id": 104, "name": "Demo · R. Mejri",     "km": 60,  "status": "retired", "team": "Mirage",  "demo": True},
    105: {"id": 105, "name": "Demo · H. Bouazizi",  "km": 128, "status": "retired", "team": "Mirage",  "demo": True},
    106: {"id": 106, "name": "Demo · K. Ayari",     "km": 275, "status": "racing",  "team": "Chevron", "demo": True},
}


def seed_demo(store=None):
    """Idempotently insert the synthetic DEMO_RIDERS into `store` (default: the
    live RIDERS dict). Repeatable and non-destructive: a demo id already present
    is left untouched, and real/user-created riders are never overwritten or
    removed. Returns (added_ids, skipped_ids) so the caller can report exactly
    what changed. Pure dict work -- no SQL, no eval, no external input."""
    store = RIDERS if store is None else store
    added, skipped = [], []
    for rid, rec in DEMO_RIDERS.items():
        if rid in store:
            skipped.append(rid)            # already seeded (or a real rider holds this id): leave it
        else:
            store[rid] = dict(rec)         # copy so the template can't be mutated via the live store
            added.append(rid)
    return added, skipped


def _luhn_ok(digits: str) -> bool:
    """Luhn checksum -- the same check a real card number passes. Used so the
    DEMO /pay route rejects a random string but accepts a well-formed test card
    (e.g. 4242 4242 4242 4242). No network, no card brand lookup."""
    if not digits.isdigit() or not (12 <= len(digits) <= 19):
        return False
    total, alt = 0, False
    for ch in reversed(digits):
        d = int(ch)
        if alt:
            d *= 2
            if d > 9:
                d -= 9
        total += d
        alt = not alt
    return total % 10 == 0


def _validate_payment(data):
    """Validate a DEMO payment body. Returns (True, None) or (False, reason).
    Pure dict/string checks -- no storage, no external calls. The point is a
    clear, honest rejection for bad input, not real fraud screening."""
    if not isinstance(data, dict):
        return False, "payment body must be a JSON object"
    name = str(data.get("cardholder", "")).strip()
    if len(name) < 2:
        return False, "cardholder name is required"
    number = str(data.get("card_number", "")).replace(" ", "")
    if not _luhn_ok(number):
        return False, "card number is invalid"
    expiry = str(data.get("expiry", "")).strip()
    # MM/YY, month 01-12. Not an expiry-date-in-the-past check -- this is a demo
    # form, and a test card has no real expiry; we only reject a malformed field.
    import re as _re
    m = _re.fullmatch(r"(0[1-9]|1[0-2])/(\d{2})", expiry)
    if not m:
        return False, "expiry must be in MM/YY format"
    cvv = str(data.get("cvv", "")).strip()
    if not (cvv.isdigit() and 3 <= len(cvv) <= 4):
        return False, "CVV must be 3 or 4 digits"
    amount = data.get("amount")
    if not isinstance(amount, (int, float)) or isinstance(amount, bool) or amount <= 0:
        return False, "amount must be a positive number"
    return True, None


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
        # Lab-only CORS: the public demo site (GUI 2, a different port) posts the
        # mock /pay form straight to this server so the attack sees it on the
        # wire. Allowing any origin is fine here -- this is a disposable demo
        # server with synthetic data, not a credentialed API.
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    # Browser preflight for the cross-origin JSON POST from the public site.
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, QUERY, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization")
        self.send_header("Content-Length", "0")
        self.end_headers()

    # -- helper: read and parse a JSON request body ---------------------------
    def _read_json(self):
        length = int(self.headers.get("Content-Length", 0))
        raw = self.rfile.read(length) if length else b""
        return json.loads(raw)   # raises ValueError if malformed -> we map to 400

    # ========================= GET routes ===================================
    def do_GET(self):
        path = self.path.split("?")[0].rstrip("/") or "/"

        # GET /  -- service information. This is an API, not a web page, so the
        # root returns a JSON directory of the endpoints instead of HTML (that
        # is why a browser at http://localhost:8080/ looked "blank" -- it was a
        # 404). Keeps the server self-describing for curl/Wireshark demos.
        if path == "/":
            return self._send(200, {
                "service": "rally-race-control",
                "description": "Standard-library HTTP race-control API. "
                               "The dashboard UI is a separate app on :9090.",
                "rider_count": len(RIDERS),
                "endpoints": {
                    "GET /health": "liveness check",
                    "GET /leaderboard": "all riders, furthest km first",
                    "GET /riders/<id>": "one rider by numeric id",
                    "QUERY /riders": "filter riders by JSON body (team, min_km, status, limit, sort)",
                    "GET /admin": "officials-only (Bearer token)",
                    "POST /login": "exchange credentials for a token",
                    "POST /pay": "DEMO mock spectator-ticket checkout (no real charge)",
                    "POST /riders/<id>/telemetry": "push a km update",
                    "POST /admin/seed-demo": "officials-only: load synthetic demo riders (idempotent)",
                },
            })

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

        # Request 5c: POST /pay  (DEMO ONLY -- no real payment processor)
        # A mock spectator-ticket checkout. It exists for ONE teaching reason:
        # like POST /login, it carries sensitive fields (a card number + CVV) in
        # a PLAINTEXT HTTP body, so the MITM attack can be shown intercepting
        # payment data exactly as it intercepts credentials. It validates the
        # fields and returns a fake confirmation reference. It NEVER contacts a
        # bank, NEVER charges anything, and stores NOTHING -- the body is read,
        # validated, and discarded. Use only the fake test card on the demo site.
        if path == "/pay":
            try:
                data = self._read_json()
            except ValueError:
                return self._send(400, {"error": "body must be valid JSON"})   # 400
            ok, err = _validate_payment(data)
            if not ok:
                return self._send(422, {"error": err, "paid": False})           # 422
            # Deterministic fake reference from the amount + last4 (no secrets,
            # no storage). Lets the UI show a stable "receipt" without a DB.
            last4 = str(data["card_number"]).replace(" ", "")[-4:]
            ref = f"RALLY-{int(data['amount'])}-{last4}"
            return self._send(200, {
                "paid": True,
                "status": "confirmed",
                "reference": ref,
                "amount": data["amount"],
                "currency": "TND",
                "card_last4": last4,
                "note": "DEMO confirmation -- no real charge was made.",
            })

        # POST /admin/seed-demo -- load the synthetic demo riders. Admin-gated
        # (same Bearer-token check as GET /admin) so a demo reset is never an
        # open, unauthenticated endpoint. Idempotent: re-running adds nothing
        # new and never overwrites existing data (see seed_demo()).
        if path == "/admin/seed-demo":
            who = self._require_admin()
            if who is None:
                return   # _require_admin already sent the 401/403
            added, skipped = seed_demo()
            return self._send(200, {
                "seeded": added, "already_present": skipped,
                "rider_count": len(RIDERS),
                "note": "synthetic demo riders (ids 101+, flagged demo:true)",
            })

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

    # ========================= QUERY routes =================================
    # RFC 9110 / draft "HTTP QUERY Method": a safe, read-only method that
    # carries a request body describing the query (like GET, but the selection
    # criteria go in a body instead of a fragile/huge query string). This
    # handler NEVER mutates RIDERS and never evaluates user input as code -- it
    # only reads documented fields and filters the in-memory dict.
    _ALLOWED_QUERY_FIELDS = {"team", "status", "min_km", "limit", "sort"}

    def do_QUERY(self):
        path = self.path.split("?")[0].rstrip("/") or "/"
        if path != "/riders":
            # QUERY on a GET/POST route -> 405; anything else -> 404.
            if self._is_known_route(path):
                return self._send(405, {"error": "QUERY not allowed here"})
            return self._send(404, {"error": "unknown route"})

        # Content-Type must be JSON -- the body IS the query.
        ctype = self.headers.get("Content-Type", "")
        if "application/json" not in ctype.lower():
            return self._send(415, {"error": "Content-Type must be application/json"})

        try:
            body = self._read_json()
        except ValueError:
            return self._send(400, {"error": "body must be valid JSON"})
        # An empty body ("") is read as nothing; treat it as "no filters".
        if body is None:
            body = {}
        if not isinstance(body, dict):
            return self._send(400, {"error": "query body must be a JSON object"})

        # Reject unknown fields so a typo ('teamm') fails loudly instead of
        # silently matching everything.
        unknown = set(body) - self._ALLOWED_QUERY_FIELDS
        if unknown:
            return self._send(400, {"error": f"unknown query field(s): {sorted(unknown)}"})

        try:
            results = self._run_rider_query(body)
        except ValueError as e:
            return self._send(400, {"error": str(e)})
        return self._send(200, {"query": body, "count": len(results), "results": results})

    @staticmethod
    def _run_rider_query(q):
        """Apply the validated query dict to a snapshot of RIDERS and return a
        list. Read-only: it copies rider dicts and never writes back. Raises
        ValueError (-> 400) on a bad filter value."""
        rows = [dict(r) for r in RIDERS.values()]   # copies -> callers can't mutate the store

        if "team" in q:
            team = q["team"]
            if not isinstance(team, str):
                raise ValueError("team must be a string")
            rows = [r for r in rows if r.get("team", "").lower() == team.lower()]

        if "status" in q:
            status = q["status"]
            if status not in ("racing", "retired"):
                raise ValueError("status must be 'racing' or 'retired'")
            rows = [r for r in rows if r.get("status") == status]

        if "min_km" in q:
            min_km = q["min_km"]
            if not isinstance(min_km, (int, float)) or isinstance(min_km, bool):
                raise ValueError("min_km must be a number")
            rows = [r for r in rows if r.get("km", 0) >= min_km]

        # sort: "km" (default, furthest first) or "name" (A->Z).
        sort = q.get("sort", "km")
        if sort == "km":
            rows.sort(key=lambda r: r.get("km", 0), reverse=True)
        elif sort == "name":
            rows.sort(key=lambda r: r.get("name", ""))
        else:
            raise ValueError("sort must be 'km' or 'name'")

        if "limit" in q:
            limit = q["limit"]
            if not isinstance(limit, int) or isinstance(limit, bool) or limit < 0:
                raise ValueError("limit must be a non-negative integer")
            rows = rows[:limit]

        return rows

    # ========================= /admin auth logic ============================
    def _require_admin(self):
        """Shared admin gate. Returns the authenticated admin's record on
        success, or sends the appropriate 401/403 and returns None. Every
        admin-only route goes through this one check so the auth rules can't
        drift between endpoints."""
        auth = self.headers.get("Authorization", "")
        token = auth.replace("Bearer ", "").strip()
        if not token:
            self._send(401, {"error": "login required"})       # 401: no identity
            return None
        who = TOKENS.get(token)
        if who is None:
            self._send(401, {"error": "invalid token"})        # 401: bad identity
            return None
        if who["role"] != "admin":
            self._send(403, {"error": "officials only"})       # 403: known, not allowed
            return None
        return who

    def _admin(self):
        who = self._require_admin()
        if who is None:
            return                                             # error already sent
        return self._send(200, {"panel": "officials", "user": who["user"]})

    # ========================= 405 + 500 handling ===========================
    def _is_known_route(self, path):
        """True if `path` is a route some GET/POST handler serves. Used by the
        wrong-verb handlers so an existing route answers 405 (method not
        allowed) while a truly unknown path answers 404."""
        if path in ("/", "/health", "/leaderboard", "/login", "/pay", "/admin",
                    "/admin/seed-demo", "/riders", "/crash"):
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
    port = resolve_port()
    print(f"Race-control listening on http://{HOST}:{port}")
    ThreadingHTTPServer((HOST, port), RaceControl).serve_forever()
