# Automated tests

Std-lib `unittest` only — no `pip install`, consistent with the rest of
the project. Tests use real sockets on ephemeral ports and real HTTP
requests (via `http.client`); nothing is mocked, so a passing suite means
the actual request/response behavior is correct, not just that a mock was
configured correctly.

## Run everything

```bash
python -m unittest discover -s tests
```

## Run one file

```bash
python -m unittest tests.test_server -v
python -m unittest tests.test_capture_bridge -v
python -m unittest tests.test_dashboard_server -v
```

## What's covered

| File | Covers | Approach |
|---|---|---|
| `test_server.py` | `server.py` — all 7 graded scenarios plus edge cases (non-numeric rider id, missing telemetry field, bad token, state actually persists across requests, the 500 handler never leaks a traceback) | Real `ThreadingHTTPServer` + `RaceControl` on an ephemeral port per test |
| `test_capture_bridge.py` | `mitm/capture_bridge.py`'s `extract_event()` and `is_duplicate()` — must never fire on a partial match or noise line, must debounce a repeated real capture correctly | Pure unit tests, no sockets needed |
| `test_dashboard_server.py` | `dashboard/server.py` — proxying real upstream responses (including an unreachable upstream reporting `NO SIGNAL` instead of crashing), all 7+1 trigger scenarios, the MITM event ingest/read endpoints, static file serving, path traversal rejection | Real dashboard server + real upstream race-control server, both on ephemeral ports |

Each test file reloads the module under test fresh per test (see
`tests/helpers.py: load_module`) rather than importing it once, because
both `server.py` and `dashboard/server.py` keep their state in
module-level globals (`RIDERS`, `_events`, …) — reusing one import would
let one test's mutation leak into the next.

## What's not covered

- `dashboard/app.js` — browser-only canvas/SVG/fetch code with no test
  runner in this stack. Verified manually (see the dashboard's own
  smoke-test steps in `dashboard/README.md`) rather than automated.
- Anything requiring actual VMs, a real hotspot, or a real ARP spoof —
  that's what `docs/ping-matrix.md` and `docs/screenshot-checklist.md`
  are for. Automated tests can't substitute for the live network demo.

## A known flake (and how it's handled)

Running dozens of real `ThreadingHTTPServer` instances back-to-back on a
Windows dev machine occasionally hits transient loopback-connection noise
— most likely security/AV software inspecting a burst of local socket
activity and briefly aborting an otherwise-healthy connection
(`ConnectionAbortedError`, Windows error 10053, with no application-level
cause: the exact same request succeeds on a retry). It reproduced at a
consistent position in repeated stress runs, not randomly, which is what
pointed at an external, rate-sensitive cause rather than a logic bug in
`server.py`/`dashboard/server.py`/`capture_bridge.py`.

Two narrow, documented mitigations in the test infra absorb this without
masking a real regression:

- `tests/helpers.py: request()` retries up to twice, only on
  `ConnectionAbortedError`/`ConnectionResetError` — never on a timeout or
  connection-refused, which would indicate an actual problem.
- `tests/test_capture_bridge.py: _wait_until()` uses a 12s budget for the
  MITM-event-propagation tests, since a loaded system can be briefly slow
  without actually being broken. A real failure (`watch()` never firing)
  still times out and fails the test.

If a test still fails after these, treat it as a real finding, not
environment noise — these mitigations are intentionally narrow.
