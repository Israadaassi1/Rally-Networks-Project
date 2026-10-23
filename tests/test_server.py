"""
Tests for server.py -- the graded race-control server. Spins up the real
ThreadingHTTPServer with the real RaceControl handler on an ephemeral
port and drives it with real HTTP requests. No mocking: if these pass,
`curl` against the real server will behave identically.
"""
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from helpers import LiveServer, load_module, request, request_json  # noqa: E402

_reload_counter = 0


class RaceControlTestCase(unittest.TestCase):
    """One freshly-loaded module + one live server per test. RIDERS/USERS
    are module-level globals in server.py, so re-executing the module
    (rather than reusing one import) is what actually gives each test its
    own pristine dicts -- otherwise a telemetry-update test would leak
    mutated state into every test that runs after it."""

    def setUp(self):
        global _reload_counter
        _reload_counter += 1
        self.rc = load_module(f"rc_server_{_reload_counter}", "server.py")
        self.srv = LiveServer(self.rc.ThreadingHTTPServer, self.rc.RaceControl)
        self.srv.__enter__()
        self.addr = self.srv.address

    def tearDown(self):
        self.srv.__exit__()


class TestTheSevenGradedScenarios(RaceControlTestCase):
    """Exactly the 7 scenarios from the project reference."""

    def test_200_rider_exists(self):
        status, body = request_json(self.addr, "GET", "/riders/7")
        self.assertEqual(status, 200)
        self.assertEqual(body["name"], "A. Ben Salah")

    def test_400_broken_json_telemetry(self):
        status, _ = request(self.addr, "POST", "/riders/7/telemetry", body="not-json")
        self.assertEqual(status, 400)

    def test_401_admin_no_token(self):
        status, _ = request(self.addr, "GET", "/admin")
        self.assertEqual(status, 401)

    def test_403_admin_rider_token(self):
        status, _ = request(self.addr, "GET", "/admin",
                             headers={"Authorization": "Bearer token-rider7"})
        self.assertEqual(status, 403)

    def test_404_rider_missing(self):
        status, _ = request(self.addr, "GET", "/riders/999")
        self.assertEqual(status, 404)

    def test_405_wrong_verb_on_health(self):
        status, _ = request(self.addr, "DELETE", "/health")
        self.assertEqual(status, 405)

    def test_500_crash_route(self):
        status, body = request_json(self.addr, "GET", "/crash")
        self.assertEqual(status, 500)
        # the 500 wrapper must never leak a raw traceback to the client
        self.assertEqual(body, {"error": "internal server error"})


class TestEdgeCasesAndTheRestOfTheSurface(RaceControlTestCase):

    def test_health_ok(self):
        status, body = request_json(self.addr, "GET", "/health")
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "up")

    def test_put_also_405_like_delete(self):
        status, _ = request(self.addr, "PUT", "/health")
        self.assertEqual(status, 405)

    def test_leaderboard_sorted_by_km_descending(self):
        status, body = request_json(self.addr, "GET", "/leaderboard")
        self.assertEqual(status, 200)
        kms = [r["km"] for r in body["leaderboard"]]
        self.assertEqual(kms, sorted(kms, reverse=True))

    def test_rider_id_non_numeric_is_400_not_404(self):
        status, _ = request(self.addr, "GET", "/riders/abc")
        self.assertEqual(status, 400)

    def test_unknown_get_route_is_404(self):
        status, _ = request(self.addr, "GET", "/does-not-exist")
        self.assertEqual(status, 404)

    def test_unknown_post_route_is_404(self):
        status, _ = request(self.addr, "POST", "/does-not-exist")
        self.assertEqual(status, 404)

    def test_login_success_returns_token_and_role(self):
        status, body = request_json(self.addr, "POST", "/login",
                                     headers={"Content-Type": "application/json"},
                                     body=json.dumps({"username": "official", "password": "rally2026"}))
        self.assertEqual(status, 200)
        self.assertEqual(body, {"token": "token-official", "role": "admin"})

    def test_login_wrong_password_is_401_not_400(self):
        status, _ = request(self.addr, "POST", "/login",
                             headers={"Content-Type": "application/json"},
                             body=json.dumps({"username": "official", "password": "wrong"}))
        self.assertEqual(status, 401)

    def test_login_unknown_username_is_401(self):
        status, _ = request(self.addr, "POST", "/login",
                             headers={"Content-Type": "application/json"},
                             body=json.dumps({"username": "nobody", "password": "x"}))
        self.assertEqual(status, 401)

    def test_login_broken_json_is_400(self):
        status, _ = request(self.addr, "POST", "/login", body="{not json")
        self.assertEqual(status, 400)

    def test_admin_with_admin_token_is_200(self):
        status, body = request_json(self.addr, "GET", "/admin",
                                     headers={"Authorization": "Bearer token-official"})
        self.assertEqual(status, 200)
        self.assertEqual(body["user"], "official")

    def test_admin_with_garbage_token_is_401_not_403(self):
        status, _ = request(self.addr, "GET", "/admin",
                             headers={"Authorization": "Bearer not-a-real-token"})
        self.assertEqual(status, 401)

    def test_telemetry_updates_km_and_is_visible_on_next_read(self):
        status, body = request_json(self.addr, "POST", "/riders/12/telemetry",
                                     headers={"Content-Type": "application/json"},
                                     body=json.dumps({"km": 210}))
        self.assertEqual(status, 200)
        self.assertEqual(body, {"ok": True, "rider": 12, "km": 210})

        status, body = request_json(self.addr, "GET", "/riders/12")
        self.assertEqual(status, 200)
        self.assertEqual(body["km"], 210)

    def test_telemetry_missing_km_field_is_400(self):
        status, _ = request(self.addr, "POST", "/riders/7/telemetry",
                             headers={"Content-Type": "application/json"},
                             body=json.dumps({"not_km": 1}))
        self.assertEqual(status, 400)

    def test_telemetry_unknown_rider_is_404(self):
        status, _ = request(self.addr, "POST", "/riders/999/telemetry",
                             headers={"Content-Type": "application/json"},
                             body=json.dumps({"km": 1}))
        self.assertEqual(status, 404)

    def test_telemetry_non_numeric_rider_id_is_400(self):
        status, _ = request(self.addr, "POST", "/riders/abc/telemetry",
                             headers={"Content-Type": "application/json"},
                             body=json.dumps({"km": 1}))
        self.assertEqual(status, 400)

    def test_telemetry_non_numeric_km_is_400(self):
        status, _ = request(self.addr, "POST", "/riders/7/telemetry",
                             headers={"Content-Type": "application/json"},
                             body=json.dumps({"km": "abc"}))
        self.assertEqual(status, 400)

    def test_leaderboard_stays_sorted_after_valid_telemetry(self):
        # regression guard: a valid update must not break /leaderboard's
        # sorted() (a non-numeric km slipping in would crash it with a 500).
        status, _ = request_json(self.addr, "POST", "/riders/7/telemetry",
                                 headers={"Content-Type": "application/json"},
                                 body=json.dumps({"km": 300}))
        self.assertEqual(status, 200)
        status, body = request_json(self.addr, "GET", "/leaderboard")
        self.assertEqual(status, 200)
        kms = [r["km"] for r in body["leaderboard"]]
        self.assertEqual(kms, sorted(kms, reverse=True))

    def test_delete_unknown_route_is_404_not_405(self):
        status, _ = request(self.addr, "DELETE", "/nonexistent")
        self.assertEqual(status, 404)

    def test_put_unknown_route_is_404_not_405(self):
        status, _ = request(self.addr, "PUT", "/nonexistent")
        self.assertEqual(status, 404)

    def test_delete_known_route_is_405(self):
        status, _ = request(self.addr, "DELETE", "/health")
        self.assertEqual(status, 405)


class TestRootServiceInfo(RaceControlTestCase):
    """GET / returns a JSON service directory (the 'blank page' fix)."""

    def test_root_is_200_json_service_info(self):
        status, body = request_json(self.addr, "GET", "/")
        self.assertEqual(status, 200)
        self.assertEqual(body["service"], "rally-race-control")
        self.assertIn("endpoints", body)
        self.assertIn("QUERY /riders", body["endpoints"])
        self.assertEqual(body["rider_count"], 3)   # default field, un-seeded

    def test_root_wrong_verb_is_405(self):
        status, _ = request(self.addr, "DELETE", "/")
        self.assertEqual(status, 405)


class TestSeedDemo(RaceControlTestCase):
    """POST /admin/seed-demo: admin-gated, idempotent, non-destructive."""

    ADMIN = {"Authorization": "Bearer token-official"}

    def test_seed_requires_admin_token(self):
        status, _ = request(self.addr, "POST", "/admin/seed-demo")
        self.assertEqual(status, 401)

    def test_seed_rider_token_is_403(self):
        status, _ = request(self.addr, "POST", "/admin/seed-demo",
                            headers={"Authorization": "Bearer token-rider7"})
        self.assertEqual(status, 403)

    def test_seed_adds_demo_riders_once(self):
        status, body = request_json(self.addr, "POST", "/admin/seed-demo", headers=self.ADMIN)
        self.assertEqual(status, 200)
        self.assertEqual(len(body["seeded"]), 6)        # all demo ids added
        self.assertEqual(body["already_present"], [])
        self.assertEqual(body["rider_count"], 9)        # 3 real + 6 demo

        # the demo riders are now visible on the leaderboard
        _, lb = request_json(self.addr, "GET", "/leaderboard")
        self.assertEqual(len(lb["leaderboard"]), 9)

    def test_seed_is_idempotent(self):
        request(self.addr, "POST", "/admin/seed-demo", headers=self.ADMIN)
        status, body = request_json(self.addr, "POST", "/admin/seed-demo", headers=self.ADMIN)
        self.assertEqual(status, 200)
        self.assertEqual(body["seeded"], [])            # nothing new on the 2nd run
        self.assertEqual(len(body["already_present"]), 6)
        self.assertEqual(body["rider_count"], 9)        # not 15 -- no duplicates

    def test_seed_does_not_overwrite_existing_or_user_data(self):
        # a real rider id (7) and a "user-created" rider sharing a demo id must
        # both survive a seed untouched.
        self.rc.RIDERS[101] = {"id": 101, "name": "User Rider", "km": 1, "status": "racing"}
        request(self.addr, "POST", "/admin/seed-demo", headers=self.ADMIN)
        self.assertEqual(self.rc.RIDERS[7]["name"], "A. Ben Salah")       # real rider intact
        self.assertEqual(self.rc.RIDERS[101]["name"], "User Rider")       # user rider not overwritten

    def test_seed_demo_function_is_idempotent_in_isolation(self):
        # unit-level: seed_demo() on a fresh dict, twice.
        store = dict(self.rc.RIDERS)
        added1, skipped1 = self.rc.seed_demo(store)
        added2, skipped2 = self.rc.seed_demo(store)
        self.assertEqual(len(added1), 6)
        self.assertEqual(added2, [])
        self.assertEqual(len(skipped2), 6)


class TestQueryRiders(RaceControlTestCase):
    """QUERY /riders -- RFC 9110 safe, read-only filtering via a JSON body."""

    JSON = {"Content-Type": "application/json"}

    def _query(self, obj, headers=None):
        return request_json(self.addr, "QUERY", "/riders",
                            headers=headers if headers is not None else self.JSON,
                            body=json.dumps(obj))

    def test_query_by_team_returns_matches(self):
        status, body = self._query({"team": "Chevron"})
        self.assertEqual(status, 200)
        self.assertTrue(all(r["team"] == "Chevron" for r in body["results"]))
        self.assertEqual(body["count"], len(body["results"]))
        self.assertGreaterEqual(body["count"], 2)       # riders 7 and 12

    def test_query_team_is_case_insensitive(self):
        status, body = self._query({"team": "chevron"})
        self.assertEqual(status, 200)
        self.assertGreaterEqual(body["count"], 2)

    def test_query_min_km_filters(self):
        status, body = self._query({"min_km": 200})
        self.assertEqual(status, 200)
        self.assertTrue(all(r["km"] >= 200 for r in body["results"]))

    def test_query_status_and_sort_name(self):
        status, body = self._query({"status": "racing", "sort": "name"})
        self.assertEqual(status, 200)
        names = [r["name"] for r in body["results"]]
        self.assertEqual(names, sorted(names))

    def test_query_default_sort_is_km_desc(self):
        status, body = self._query({})
        self.assertEqual(status, 200)
        kms = [r["km"] for r in body["results"]]
        self.assertEqual(kms, sorted(kms, reverse=True))

    def test_query_limit_caps_results(self):
        status, body = self._query({"limit": 1})
        self.assertEqual(status, 200)
        self.assertEqual(len(body["results"]), 1)

    def test_query_no_match_returns_empty_list_not_404(self):
        status, body = self._query({"team": "NoSuchTeam"})
        self.assertEqual(status, 200)
        self.assertEqual(body["results"], [])
        self.assertEqual(body["count"], 0)

    def test_query_missing_content_type_is_415(self):
        status, _ = request(self.addr, "QUERY", "/riders", body=json.dumps({"team": "Chevron"}))
        self.assertEqual(status, 415)

    def test_query_malformed_json_is_400(self):
        status, _ = request(self.addr, "QUERY", "/riders", headers=self.JSON, body="{not json")
        self.assertEqual(status, 400)

    def test_query_unknown_field_is_400(self):
        status, _ = self._query({"teamm": "Chevron"})
        self.assertEqual(status, 400)

    def test_query_invalid_status_value_is_400(self):
        status, _ = self._query({"status": "exploded"})
        self.assertEqual(status, 400)

    def test_query_non_numeric_min_km_is_400(self):
        status, _ = self._query({"min_km": "far"})
        self.assertEqual(status, 400)

    def test_query_bad_sort_is_400(self):
        status, _ = self._query({"sort": "team"})
        self.assertEqual(status, 400)

    def test_query_array_body_is_400(self):
        status, _ = request(self.addr, "QUERY", "/riders", headers=self.JSON, body=json.dumps([1, 2]))
        self.assertEqual(status, 400)

    def test_query_does_not_mutate_store(self):
        before = {rid: dict(r) for rid, r in self.rc.RIDERS.items()}
        self._query({"team": "Chevron", "min_km": 100, "limit": 2})
        after = {rid: dict(r) for rid, r in self.rc.RIDERS.items()}
        self.assertEqual(before, after)                 # QUERY is read-only

    def test_query_wrong_path_is_404(self):
        status, _ = request(self.addr, "QUERY", "/nonexistent", headers=self.JSON, body="{}")
        self.assertEqual(status, 404)

    def test_query_on_get_route_is_405(self):
        status, _ = request(self.addr, "QUERY", "/health", headers=self.JSON, body="{}")
        self.assertEqual(status, 405)


if __name__ == "__main__":
    unittest.main()
