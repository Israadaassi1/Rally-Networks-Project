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
        self.dashboard = LiveServer(self.dash.ThreadingHTTPServer, self.dash.DashboardHandler)
        self.dashboard.__enter__()
        self.upstream_addr = self.upstream.address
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
        # port 1 is reserved and nothing will ever listen there
        status, body = request_json(
            self.dash_addr, "GET", "/api/health?server=127.0.0.1:1")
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
