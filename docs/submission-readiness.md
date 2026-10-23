# Submission readiness

Honest status of the Rally Race-Control project for submission. An item is
only "verified" if it was actually run and observed on this machine — not
because documentation or a test name says so.

Environment of record: Windows 11, Python 3.14.3, Node present. Last checked
2026-10-22.

## Interfaces (two distinct GUIs)

| GUI | What | Served by | Port | Audience |
|---|---|---|---|---|
| **GUI 1 — Showcase** | Race-control dashboard: status, leaderboard, HTTP codes, MITM theatre, evidence | `dashboard/server.py` (default mode) | 9090 | Judges / operators |
| **GUI 2 — Public site** | Realistic rally results website (the MITM *target*) | `dashboard/server.py` + `RALLY_PUBLIC_MODE=1`, static root `public-site/` | 8090 | Riders / public |
| Backend API | Race-control HTTP API | `server.py` | 8080 | internal (both GUIs proxy to it) |

GUI 2 is **public-safe by construction**: in public mode the server serves
static + read-only `/api/leaderboard` only; `/api/config`, `/api/mitm-events`,
`/api/trigger`, `/api/call` are all 404 (verified live and in
`TestPublicMode`). Presentation decks `showcase/` and `web/` are separate and
untouched.

> **Rubric note.** The graded requirements come from
> `docs/Rally_Race-Control_Project_Reference.pdf` (sections: the grading
> ladder, HTTP methods, the rally system design, the MITM attack, presentation
> & team plan). Its embedded-font text does not extract cleanly to plain text,
> so the mapping below is reconstructed from the readable section headings plus
> the tier logic already encoded in the app (FAIL/PASS/GOOD/PRESTIGIOUS, seven
> status codes 200/400/401/403/404/405/500). **Exact per-criterion point
> compliance cannot be conclusively confirmed from the PDF alone — open it and
> check the ladder against the list below before submitting.**

---

## Verified working (run and observed here)

| Area | Evidence |
|---|---|
| Backend: 7 graded status codes + plaintext login | `./test_all.sh 127.0.0.1 8080` → **11 passed, 0 failed, RESULT: PASS** |
| Backend `/health` | `Invoke-RestMethod http://127.0.0.1:8080/health` → `status: up, service: race-control` |
| Python unit suite | `python -m unittest discover -s tests` → **Ran 78 tests, OK** |
| Dashboard JS loads | `node --check dashboard/app.js` → OK |
| Riders table (escaping + states) | `node tests/test_riders_table.mjs` → OK |
| Inspector redaction (token/password hidden) | `node tests/test_redaction.mjs` → OK |
| **Local connection fix** (the reported bug) | Dashboard proxy on :9090 against local backend: `/api/config` → `default_server: 127.0.0.1:8080`; `/api/health` → `status_code: 200` (→ pill reads **HQ ONLINE**, not NO SIGNAL) |
| Config override via `RALLY_RACE_CONTROL` | unit test `test_explicit_override_env_var` + load-time rejection of invalid value (`test_invalid_config_is_rejected_at_load`) |
| Proxy allowlist / redirect / host validation | existing security tests still green (none weakened) |
| Credential masking in capture-bridge console log | `_mask('rally2026')` → `•••(9 chars)`; bridge tests still green (15, OK) |
| `start-local.ps1` launch + tree cleanup | Launched both servers via the script's mechanism; both answered; `taskkill /T` cleanup left **zero orphan python processes**, both ports freed |

## Implemented but not verified (needs a real lab / browser)

- **Browser rendering of the dashboard.** The proxy returns 200 and the JS
  parses, but no browser was driven in this session. The HQ pill, Riders
  table, Console, and MITM Theatre have **not** been visually confirmed in a
  browser after the fix. Open `http://127.0.0.1:9090` and look.
- **Multi-machine run.** `RALLY_RACE_CONTROL` + `RALLY_ALLOWED_SERVERS` +
  per-request `?server=` are implemented and unit-tested, but no run across two
  physical machines was performed. See `docs/multi-machine-guide.md`.
- **`start-local.ps1` full top-to-bottom run.** Its individual pieces (port
  guard, `Start-Process` launch, reachability wait, `taskkill /T` cleanup) are
  each verified; the script was not run start-to-finish because its intentional
  idle loop blocks a non-interactive shell. Run it in a real PowerShell window.

## Simulated / demonstration-only (not live evidence)

- **MITM "Theatre" before/during/fix toggles** in the dashboard are a
  presenter-driven *visualization*, clearly labelled as such in the UI. They
  are **not** a packet capture.
- **Dashboard-triggered HTTP requests** (Console buttons, "real login") are
  genuine requests to the backend, but a request fired from the dashboard is
  **not** proof of a real MITM interception. The only thing that lights the
  "CREDENTIALS INTERCEPTED" panel is a real captured line read by
  `capture_bridge.py` from a real bettercap/ettercap/tshark log.

## Missing evidence / not implemented

- **Packet-capture screenshots** (Wireshark "Follow HTTP Stream" showing the
  plaintext `POST /login`) — required for the PRESTIGIOUS tier per the demo
  runbook. Not present in the repo; must be captured during the live attack.
  See `docs/screenshot-checklist.md`.
- **Dashboard screenshots** after the connection fix (HQ ONLINE, Riders table,
  status scoreboard). None in the repo.
- **DNS spoofing** — deliberately **not** implemented; see
  `docs/dns-spoofing-decision.md`. ARP spoofing is the chosen attack.

## Known limitations & security caveats

- The dashboard proxy is **not** a general proxy: fixed operation map + a
  destination allowlist + no-redirect-follow. Do not "open it up" to make a
  status indicator green.
- The capture-bridge intentionally captures and forwards a real plaintext
  password to the dashboard panel — that is the demonstrated vulnerability.
  The console log now masks it; `events.jsonl` and the panel still hold the
  real value by design. Use only authorized demo accounts; treat
  `mitm/events.jsonl` as sensitive and do not commit real captures.
- In-memory data model (no DB) is a deliberate simplification.

---

## Reproduce the local demo (Windows)

```powershell
# from the repo root
.\start-local.ps1
# then open:  http://127.0.0.1:9090
```

Or manually, in two PowerShell windows:

```powershell
python server.py                 # window 1 -> backend on :8080
python dashboard/server.py       # window 2 -> dashboard on :9090
```

Verify:

```powershell
Invoke-RestMethod http://127.0.0.1:8080/health          # status: up
Invoke-RestMethod http://127.0.0.1:9090/api/config      # default_server: 127.0.0.1:8080
Invoke-RestMethod http://127.0.0.1:9090/api/health      # status_code: 200
```

Multi-machine (authorized lab only): on the dashboard machine, before
launching the dashboard:

```powershell
$env:RALLY_RACE_CONTROL = "192.168.100.10:8080"   # the HQ backend address
python dashboard/server.py
```

`192.168.100.10:8080` is already on the proxy allowlist; other backend
addresses are added with `RALLY_ALLOWED_SERVERS="host:port,host:port"`.
