"""
Tests for dashboard/server.py. This is the presentation layer, not graded
code, but it still needs to be right: if the proxy silently swallowed a
status code or mis-handled an unreachable upstream, the dashboard would
show the jury something that contradicts the real curl/Wireshark evidence.

Uses two real live servers: a real RaceControl instance as the upstream
(exactly like production) and a real DashboardHandler instance pointed at
it via the same ?server= query param the browser UI uses. No mocking.
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from helpers import LiveServer, load_module, request, request_json  # noqa: E402

rc = load_module("rc_server_for_dashboard", "server.py")

_reload_counter = 0


class DashboardTestCase(unittest.TestCase):
    """Loads a fresh dashboard module per test for two reasons: (1) its
    in-memory `_events` list is a module global, so reusing one import
    would leak MITM events between tests, and (2) we repoint EVENTS_FILE
    at a throwaway temp dir so tests never write into the real
    mitm/events.jsonl that a live demo might be relying on."""

    def setUp(self):
        global _reload_counter
        _reload_counter += 1
        self.dash = load_module(f"dashboard_server_{_reload_counter}", "dashboard/server.py")
        self._tmpdir = tempfile.TemporaryDirectory()
        self.dash.EVENTS_FILE = Path(self._tmpdir.name) / "events.jsonl"

        self.upstream = LiveServer(rc.ThreadingHTTPServer, rc.RaceControl)
        self.upstream.__enter__()
        self.upstream_addr = self.upstream.address
        # The upstream runs on an ephemeral loopback port, so opt it into the
        # destination allowlist for this test's dashboard instance -- exactly
        # how a teammate opts their own server in via RALLY_ALLOWED_SERVERS.
        self.dash.ALLOWED_SERVERS = self.dash.ALLOWED_SERVERS | {self.upstream_addr}
        self.dashboard = LiveServer(self.dash.ThreadingHTTPServer, self.dash.DashboardHandler)
        self.dashboard.__enter__()
        self.dash_addr = self.dashboard.address

    def tearDown(self):
        self.dashboard.__exit__()
        self.upstream.__exit__()
        self._tmpdir.cleanup()


class TestProxiedReads(DashboardTestCase):

    def test_health_proxies_real_upstream_status(self):
        status, body = request_json(
            self.dash_addr, "GET", f"/api/health?server={self.upstream_addr}")
        self.assertEqual(status, 200)  # the dashboard's own call succeeded
        self.assertEqual(body["status_code"], 200)  # and so did the real upstream

    def test_leaderboard_proxies_real_data(self):
        status, body = request_json(
            self.dash_addr, "GET", f"/api/leaderboard?server={self.upstream_addr}")
        self.assertEqual(status, 200)
        self.assertEqual(body["status_code"], 200)
        parsed = json.loads(body["body"])
        self.assertIn("leaderboard", parsed)
        self.assertEqual(len(parsed["leaderboard"]), 3)

    def test_health_against_unreachable_upstream_is_no_signal_not_a_crash(self):
        # An allowlisted but dead address -> NO SIGNAL, distinct from a refused
        # (not-allowlisted) address, which would 400. Use port 1 (nothing ever
        # listens there) rather than :8080, which a real local backend may be
        # occupying during a live demo on the same machine as the test run.
        dead = "127.0.0.1:1"
        self.dash.ALLOWED_SERVERS = self.dash.ALLOWED_SERVERS | {dead}
        status, body = request_json(
            self.dash_addr, "GET", f"/api/health?server={dead}")
        self.assertEqual(status, 200)
        self.assertEqual(body["status_code"], 0)  # 0 == NO SIGNAL, never a real HTTP code


class TestTriggerEndpoint(DashboardTestCase):

    def _trigger(self, scenario_id):
        return request_json(
            self.dash_addr, "POST", f"/api/trigger?server={self.upstream_addr}",
            headers={"Content-Type": "application/json"},
            body=json.dumps({"id": scenario_id}))

    def test_all_seven_scenarios_return_their_graded_code(self):
        expected = {"200": 200, "400": 400, "401": 401, "403": 403,
                    "404": 404, "405": 405, "500": 500}
        for scenario_id, expected_code in expected.items():
            with self.subTest(scenario=scenario_id):
                status, body = self._trigger(scenario_id)
                self.assertEqual(status, 200)  # dashboard call itself
                self.assertEqual(body["status_code"], expected_code)  # real upstream code

    def test_login_scenario_hits_the_real_plaintext_login(self):
        status, body = self._trigger("login")
        self.assertEqual(status, 200)
        self.assertEqual(body["status_code"], 200)
        self.assertIn("token-official", body["body"])

    def test_unknown_scenario_id_is_404(self):
        status, _ = self._trigger("not-a-real-scenario")
        self.assertEqual(status, 404)

    def test_malformed_trigger_body_is_400(self):
        status, _ = request_json(
            self.dash_addr, "POST", f"/api/trigger?server={self.upstream_addr}",
            body="not json")
        self.assertEqual(status, 400)


class TestServerAddressValidation(DashboardTestCase):
    """The ?server= upstream address is the only attacker-controllable part of
    the proxy, so a crafted one must be rejected before any request is made --
    otherwise the dashboard is an open relay to arbitrary host:port."""

    def test_valid_server_accepts_host_and_host_port(self):
        for ok in ("192.168.100.10:8080", "192.168.100.10", "race.hq.lab:9090",
                   "localhost", "127.0.0.1:1"):
            self.assertTrue(self.dash.valid_server(ok), ok)

    def test_valid_server_rejects_junk_and_bad_ports(self):
        for bad in ("", "evil.com/path", "http://x:8080", "x:0", "x:70000",
                    "x:-1", "a b", "x:8080:9090", "user@host:22", "x:abc"):
            self.assertFalse(self.dash.valid_server(bad), bad)

    def test_proxy_route_rejects_bad_server_with_400(self):
        status, body = request_json(
            self.dash_addr, "GET", "/api/health?server=evil.com/steal")
        self.assertEqual(status, 400)
        self.assertEqual(body["status_code"], 0)  # never looks like a real code

    def test_trigger_rejects_bad_server_with_400(self):
        status, body = request_json(
            self.dash_addr, "POST", "/api/trigger?server=http://evil:22",
            headers={"Content-Type": "application/json"},
            body=json.dumps({"id": "200"}))
        self.assertEqual(status, 400)

    def test_syntactically_valid_but_not_allowlisted_is_refused(self):
        # 'evil.com:8080' parses fine yet is not on the allowlist -> refused.
        # This is the open-proxy hardening: syntax alone is not enough.
        self.assertTrue(self.dash.valid_server("evil.com:8080"))
        self.assertFalse(self.dash.allowed_server("evil.com:8080"))
        status, body = request_json(
            self.dash_addr, "GET", "/api/health?server=evil.com:8080")
        self.assertEqual(status, 400)
        self.assertEqual(body["status_code"], 0)

    def test_default_and_loopback_are_always_allowed(self):
        for ok in (self.dash.DEFAULT_RACE_CONTROL, "127.0.0.1:8080", "localhost:8080"):
            self.assertTrue(self.dash.allowed_server(ok), ok)


class TestConnectionConfig(DashboardTestCase):
    """The default local connection: localhost is the default, /api/config is
    the single source of truth the frontend seeds from, an explicit override
    works, and invalid config is rejected at load. The dashboard reports
    healthy only when the real /health endpoint answers 200."""

    def test_default_is_localhost(self):
        self.assertEqual(self.dash.DEFAULT_RACE_CONTROL, "127.0.0.1:8080")
        self.assertTrue(self.dash.allowed_server("127.0.0.1:8080"))

    def test_config_route_reports_default_and_allowlist(self):
        status, body = request_json(self.dash_addr, "GET", "/api/config")
        self.assertEqual(status, 200)
        self.assertEqual(body["default_server"], self.dash.DEFAULT_RACE_CONTROL)
        self.assertIn("127.0.0.1:8080", body["allowed_servers"])
        self.assertIn("192.168.100.10:8080", body["allowed_servers"])  # lab preserved

    def test_explicit_override_env_var(self):
        import os
        os.environ["RALLY_RACE_CONTROL"] = "10.9.8.7:8080"
        try:
            mod = load_module("dash_override", "dashboard/server.py")
            self.assertEqual(mod.DEFAULT_RACE_CONTROL, "10.9.8.7:8080")
            self.assertTrue(mod.allowed_server("10.9.8.7:8080"))  # override is allowlisted
        finally:
            del os.environ["RALLY_RACE_CONTROL"]

    def test_invalid_config_is_rejected_at_load(self):
        import os
        os.environ["RALLY_RACE_CONTROL"] = "not a host:port"
        try:
            with self.assertRaises(SystemExit):
                load_module("dash_bad", "dashboard/server.py")
        finally:
            del os.environ["RALLY_RACE_CONTROL"]

    def test_healthy_only_when_upstream_returns_200(self):
        # real upstream up -> 200
        status, body = request_json(
            self.dash_addr, "GET", f"/api/health?server={self.upstream_addr}")
        self.assertEqual(body["status_code"], 200)
        # allowlisted but nothing listening -> status_code 0 (NO SIGNAL), not 200
        dead = "127.0.0.1:1"
        self.dash.ALLOWED_SERVERS = self.dash.ALLOWED_SERVERS | {dead}
        status, body = request_json(self.dash_addr, "GET", f"/api/health?server={dead}")
        self.assertEqual(body["status_code"], 0)


class TestPublicMode(unittest.TestCase):
    """GUI 2 (client-facing site) runs this same server with RALLY_PUBLIC_MODE
    set. It must serve the read-only leaderboard but hard-404 every internal
    route, so the public instance can never expose diagnostics, trigger ops, or
    captured credentials -- even to someone hitting the URLs by hand."""

    def setUp(self):
        import os
        os.environ["RALLY_PUBLIC_MODE"] = "1"
        try:
            self.dash = load_module("dash_public", "dashboard/server.py")
        finally:
            del os.environ["RALLY_PUBLIC_MODE"]
        self.upstream = LiveServer(rc.ThreadingHTTPServer, rc.RaceControl)
        self.upstream.__enter__()
        self.dash.ALLOWED_SERVERS = self.dash.ALLOWED_SERVERS | {self.upstream.address}
        self.dashboard = LiveServer(self.dash.ThreadingHTTPServer, self.dash.DashboardHandler)
        self.dashboard.__enter__()
        self.addr = self.dashboard.address
        self.up = self.upstream.address

    def tearDown(self):
        self.dashboard.__exit__()
        self.upstream.__exit__()

    def test_public_mode_flag_is_on(self):
        self.assertTrue(self.dash.PUBLIC_MODE)

    def test_leaderboard_still_served(self):
        status, body = request_json(self.addr, "GET", f"/api/leaderboard?server={self.up}")
        self.assertEqual(status, 200)
        self.assertEqual(body["status_code"], 200)
        self.assertIn("leaderboard", body["body"])

    def test_internal_get_routes_are_404(self):
        for route in ("/api/mitm-events", "/api/config"):
            status, _ = request_json(self.addr, "GET", route)
            self.assertEqual(status, 404, route)

    def test_all_post_api_routes_are_404(self):
        for route, payload in (
            ("/api/trigger", {"id": "200"}),
            ("/api/call", {"op": "crash"}),
            ("/api/call", {"op": "login", "username": "official", "password": "rally2026"}),
            ("/api/mitm-events", {"username": "x", "password": "y"}),
        ):
            status, _ = request_json(
                self.addr, "POST", f"{route}?server={self.up}",
                headers={"Content-Type": "application/json"}, body=json.dumps(payload))
            self.assertEqual(status, 404, f"{route} {payload}")

    def test_static_still_served_in_public_mode(self):
        # the public site's own index would be served; here STATIC_DIR is the
        # dashboard dir, but the point is static serving is not blocked.
        status, _ = request(self.addr, "GET", "/")
        self.assertEqual(status, 200)


class TestApiCall(DashboardTestCase):
    """The parameterized /api/call route backs the dashboard's interactive
    forms. It must map a fixed set of ops to real server.py routes, validate
    params early, and never let the caller choose an arbitrary path."""

    def _call(self, payload):
        return request_json(
            self.dash_addr, "POST", f"/api/call?server={self.upstream_addr}",
            headers={"Content-Type": "application/json"}, body=json.dumps(payload))

    def test_rider_lookup_hits_real_route(self):
        status, body = self._call({"op": "rider", "rider_id": "7"})
        self.assertEqual(status, 200)
        self.assertEqual(body["status_code"], 200)
        self.assertEqual(body["path"], "/riders/7")
        self.assertIn("A. Ben Salah", body["body"])

    def test_rider_lookup_missing_is_real_404(self):
        status, body = self._call({"op": "rider", "rider_id": "999"})
        self.assertEqual(body["status_code"], 404)

    def test_rider_lookup_non_numeric_rejected_before_upstream(self):
        status, body = self._call({"op": "rider", "rider_id": "abc"})
        self.assertEqual(status, 400)
        self.assertIn("rider_id", body["error"])

    def test_telemetry_updates_state_and_shows_real_response(self):
        status, body = self._call({"op": "telemetry", "rider_id": "12", "km": 222})
        self.assertEqual(body["status_code"], 200)
        self.assertIn('"km": 222', body["body"])
        # and it really mutated upstream state
        status, body = self._call({"op": "rider", "rider_id": "12"})
        self.assertIn('"km": 222', body["body"])

    def test_telemetry_non_numeric_km_rejected(self):
        status, body = self._call({"op": "telemetry", "rider_id": "7", "km": "fast"})
        self.assertEqual(status, 400)

    def test_login_uses_supplied_credentials_real_200(self):
        status, body = self._call({"op": "login", "username": "official",
                                    "password": "rally2026"})
        self.assertEqual(body["status_code"], 200)
        self.assertIn("token-official", body["body"])

    def test_login_wrong_password_is_real_401(self):
        status, body = self._call({"op": "login", "username": "official",
                                    "password": "nope"})
        self.assertEqual(body["status_code"], 401)

    def test_crash_only_on_explicit_op_returns_real_500(self):
        status, body = self._call({"op": "crash"})
        self.assertEqual(body["status_code"], 500)

    def test_unknown_op_is_400(self):
        status, body = self._call({"op": "wipe-everything"})
        self.assertEqual(status, 400)
        self.assertIn("unknown op", body["error"])

    def test_call_refuses_disallowed_server(self):
        status, body = request_json(
            self.dash_addr, "POST", "/api/call?server=evil.com:8080",
            headers={"Content-Type": "application/json"},
            body=json.dumps({"op": "rider", "rider_id": "7"}))
        self.assertEqual(status, 400)


class TestProxyDoesNotFollowRedirects(DashboardTestCase):
    """The allowlist is checked only on the first hop, so if the proxy followed
    3xx redirects an allowlisted upstream could bounce it to an off-allowlist
    host. _proxy must NOT follow redirects -- a 3xx comes back as a status code,
    not a silent hop to the Location target."""

    def test_redirect_is_returned_not_followed(self):
        from http.server import BaseHTTPRequestHandler

        hit = {"evil": False}

        class Redirector(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == "/evil":
                    hit["evil"] = True
                    self.send_response(200); self.end_headers(); self.wfile.write(b"PWNED")
                else:
                    self.send_response(302)
                    self.send_header("Location", "/evil")
                    self.end_headers()
            def log_message(self, *a): pass

        srv = LiveServer(self.dash.ThreadingHTTPServer, Redirector)
        srv.__enter__()
        try:
            code, text = self.dash._proxy("GET", srv.address, "/")
            self.assertIn(code, (301, 302, 303, 307, 308))  # redirect surfaced, not chased
            self.assertFalse(hit["evil"], "proxy followed the redirect to the off-allowlist target")
            self.assertNotIn("PWNED", text)
        finally:
            srv.__exit__()


class TestMitmEventsEndpoint(DashboardTestCase):

    def test_starts_empty_never_fabricates(self):
        status, body = request_json(self.dash_addr, "GET", "/api/mitm-events")
        self.assertEqual(status, 200)
        self.assertEqual(body["events"], [])

    def test_posted_event_is_retrievable(self):
        event = {"timestamp": "2026-01-01T00:00:00+00:00", "username": "official",
                  "password": "rally2026", "src_ip": "192.168.100.101", "raw": "..."}
        status, _ = request_json(self.dash_addr, "POST", "/api/mitm-events",
                                  body=json.dumps(event))
        self.assertEqual(status, 200)

        status, body = request_json(self.dash_addr, "GET", "/api/mitm-events")
        self.assertEqual(status, 200)
        self.assertEqual(len(body["events"]), 1)
        self.assertEqual(body["events"][0]["username"], "official")

    def test_malformed_event_post_is_400(self):
        status, _ = request_json(self.dash_addr, "POST", "/api/mitm-events", body="not json")
        self.assertEqual(status, 400)

    def test_non_object_event_is_rejected_not_queued(self):
        # Valid JSON that isn't an object (array/scalar) must be refused, so the
        # feed can't be polluted with junk the dashboard renders as blank rows.
        for junk in ("[1, 2, 3]", "42", '"just a string"'):
            status, _ = request_json(self.dash_addr, "POST", "/api/mitm-events", body=junk)
            self.assertEqual(status, 400, f"non-object body {junk!r} should be 400")
        # The feed stays empty: nothing junk was queued.
        status, body = request_json(self.dash_addr, "GET", "/api/mitm-events")
        self.assertEqual(body["events"], [])


class TestStaticFileServing(DashboardTestCase):

    def test_root_serves_index_html(self):
        status, body = request(self.dash_addr, "GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("<title>Rally Race-Control</title>", body)

    def test_unknown_static_path_is_404(self):
        status, _ = request(self.dash_addr, "GET", "/no-such-file.js")
        self.assertEqual(status, 404)

    def test_path_traversal_is_rejected(self):
        status, _ = request(self.dash_addr, "GET", "/../server.py")
        self.assertNotEqual(status, 200)


if __name__ == "__main__":
    unittest.main()
