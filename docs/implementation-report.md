# Implementation report

What was changed to take the repo from "audited" to "demo-ready", with exact
evidence. Status labels used throughout:

- **AUTO** — implemented and automated-tested (passes in the unit suite here)
- **MANUAL** — implemented and manually verified on this machine
- **UNVERIFIED** — implemented but needs real multi-machine / lab verification
- **DECISION** — a documented choice, nothing to run

Environment for all results below: Windows 11, Python 3.14.3, Node present.
CI additionally targets Ubuntu + Python 3.10/3.13 (`.github/workflows/tests.yml`).

---

## 1. Bugs fixed

### 1a. Test suite (and CI) was 100% red — import-time `sys.argv` parse  **AUTO**
`server.py` parsed `PORT = int(sys.argv[1] ...)` **at import**. Every
`python -m unittest ...` command imported the module with `discover` /
`tests.test_server` sitting in `argv[1]` → `ValueError`, crashing `setUp` on
every socket test. This failed on all platforms, so CI had been red since the
tests landed.

Fix: moved the parse into `resolve_port(argv=None)`, called only under
`if __name__ == "__main__"`. Importing no longer touches `argv`. No route,
status code, auth, data model, or startup behavior changed.

- Before: `python -m unittest discover -s tests` → `FAILED (errors=29)`
- After: `Ran 72 tests ... OK`
- Startup still honors argv/`PORT=`/default 8080 (verified: 9999, 7777, 8080).

---

## 2. Features implemented

### 2a. Dashboard open-proxy hardening — destination allowlist  **AUTO**
The `?server=` upstream was the only caller-controlled part of the proxy and
was unvalidated. Added:
- `valid_server()` — syntax gate (bare host or host:port, port 1–65535; no
  scheme/path/userinfo).
- `allowed_server()` — syntax **and** an allowlist. Default allows
  `DEFAULT_RACE_CONTROL` + `127.0.0.1:8080` + `localhost:8080`; teammates add
  their own via `RALLY_ALLOWED_SERVERS="host:port,..."`.
- All proxying routes (`/api/health`, `/api/leaderboard`, `/api/trigger`,
  `/api/call`) refuse a disallowed address with a 400 and `status_code: 0`
  (never mistakable for a real HTTP code).

A syntactically valid but un-allowlisted `evil.com:8080` is refused — tested.

### 2b. Interactive API forms + `/api/call` + Response Inspector  **AUTO + MANUAL**
New Console-page forms, each a **real** request via a new allowlisted-op proxy
route `POST /api/call` (op ∈ `rider|telemetry|login|crash`; the op maps to a
fixed server.py path — the caller never supplies a path, so it is not a general
proxy). Params are validated early (→ 400 with a clear message).

- **Rider lookup** `GET /riders/<id>` — AUTO (200 / real 404 / early-400).
- **Login** `POST /login` — AUTO; uses user-typed creds; password never stored,
  logged, or echoed to the inspector (only username shown).
- **Telemetry** `POST /riders/<id>/telemetry` — AUTO; labelled MUTATES STATE;
  a real 200 refreshes the live leaderboard; non-numeric km rejected.
- **Crash** `GET /crash` — AUTO; requires a confirmation checkbox, re-armed
  each use, never auto-fires.
- **Response Inspector** — shows real method, endpoint, status (color by
  family), duration, pretty JSON body; honest timeout (10 s AbortController)
  and failure states; duplicate in-flight clicks ignored.

Visual identity preserved (existing CSS vars/classes reused); responsive +
keyboard-focusable + reduced-motion already handled by the page.

### 2c. Smoke-test harness `test_all.sh` rewrite  **MANUAL**
Now: reachability pre-check (exit 2 if the server can't be reached, with a
cause hint), per-check PASS/FAIL asserting each expected code, a summary, and
**nonzero exit** on any failure (exit 1). Host/port via args or `SERVER`/`PORT`
env, no source edits. The plaintext login is still *sent* (so the MITM demo has
something to intercept) but the password is **not printed** by our tooling —
it's exposed on the wire, shown via Wireshark.

Verified live: `./test_all.sh 127.0.0.1 8080` → `11 passed, 0 failed`, exit 0;
against a dead server → exit 2.

---

## 3. Reviewed, left as-is (with reason)

- **`server.py`** — unchanged except the import fix (§1a). Correct and fully
  covered; no reason to touch graded behavior.  **AUTO**
- **`mitm/capture_bridge.py`** — already robust and well-tested: rejects
  partial/noise lines, dedupes, ISO-UTC timestamps, waits for the file, records
  locally even if the dashboard is down, never fabricates. Meets Phase F. Its
  tests use clearly-labelled synthetic fixtures, not real captures.  **AUTO**
  - Known ceiling (documented, not fixed): the tailer does not detect log
    **truncation/rotation**. Irrelevant for a single bettercap run appending to
    one file during the demo. Upgrade path noted in `docs/multi-machine-guide.md`.

---

## 4. Decisions

### 4a. DNS spoofing — NOT implemented  **DECISION**
Clients connect by direct IP, so DNS spoofing has nothing to attack without
first re-architecting the clients, and it would only reproduce the plaintext
interception the ARP MITM already shows. Off-rubric. Full reasoning and a
safer alternative (plaintext-vs-HTTPS comparison) in
`docs/dns-spoofing-decision.md`.

---

## 5. Files changed

| File | Change |
|---|---|
| `server.py` | import-time port parse → `resolve_port()` called at startup |
| `dashboard/server.py` | `valid_server`/`allowed_server` + `RALLY_ALLOWED_SERVERS` allowlist; `/api/call` route with op allowlist + param validation |
| `dashboard/app.js` | `call()` helper; Console forms (rider/login/telemetry/crash); Response Inspector; busy-guard |
| `dashboard/style.css` | styles for forms + inspector; responsive stacking |
| `test_all.sh` | reachability check, PASS/FAIL asserts, nonzero exit, configurable host/port, password not printed |
| `tests/test_dashboard_server.py` | +allowlist tests, +`/api/call` tests, upstream opted into allowlist in setUp |
| `README.md` | `/health` status codes include 501; links to new guide + allowlist + DNS note |
| `dashboard/README.md` | interactive forms + allowlist sections |
| `docs/multi-machine-guide.md` | **new** — single getting-started guide (Modes A/B/C, troubleshooting, Mermaid topology, config reference) |
| `docs/dns-spoofing-decision.md` | **new** — feasibility + decision |
| `docs/implementation-report.md` | **new** — this file |

No secrets, tokens, credentials, or captures committed; `mitm/events.jsonl`
remains gitignored. Diff scanned for debug statements/secrets — clean.

---

## 6. Tests actually executed (exact)

```
python -m unittest discover -s tests   →  Ran 72 tests in ~49s   OK   (0 failures, 0 errors)
node --check dashboard/app.js          →  OK
./test_all.sh 127.0.0.1 8080           →  11 passed, 0 failed   RESULT: PASS   (exit 0)
./test_all.sh <dead server>            →  UNREACHABLE            (exit 2)
```

Live end-to-end through the dashboard proxy (both servers up), observed:
```
/api/call login official/rally2026 → 200 {"token":"token-official","role":"admin"}
/api/call telemetry id=12 km=333   → 200 {"ok":true,"rider":12,"km":333}
/api/call rider 999                → 404 {"error":"no rider 999"}
/api/call rider abc                → 400 {"error":"rider_id must be a positive integer"}
/api/call crash                    → 500 {"error":"internal server error"}
/api/call server=evil.com:8080     → refused {"status_code":0,"body":"server address not allowed..."}
```

---

## 7. Still to verify manually (NOT YET VERIFIED here)

These need hardware/lab this environment doesn't have:

1. **Dashboard rendered in a browser.** Backend + data layer verified by curl +
   unit tests; the page itself has not been opened visually. Do one browser
   pass: open `:9090`, Console (key 2), exercise all four forms, confirm the
   inspector shows real responses and the crash checkbox gates the button.
2. **Three-physical-laptop run** (GOOD tier) — follow
   `docs/multi-machine-guide.md` Mode B; fill `docs/ping-matrix.md` with real
   IPs; `./test_all.sh <A_IP>` from a client laptop → RESULT: PASS.
3. **Hotspot peer-to-peer** — confirm the hotspot doesn't isolate clients
   (Mode B §5) *before* the demo; have the travel-router/switch fallback ready.
4. **Live ARP MITM** (PRESTIGIOUS) — `mitm/attack-runbook.md`; capture one real
   `POST /login` in Wireshark (Follow HTTP Stream); optionally wire
   `capture_bridge.py` to light the dashboard panel from the real event.
5. **CI green on GitHub** — the fix is platform-independent and local runs pass;
   confirm the Actions run after pushing.

Never present a single-machine PASS as proof of the multi-machine demo.

---

## 8. Final demonstration sequence (recommended)

1. `python server.py` on the server laptop; note its IP.
2. `RALLY_ALLOWED_SERVERS="<server_ip>:8080" python dashboard/server.py` on the
   presenting laptop; open `:9090`, set HQ SERVER to `<server_ip>:8080`.
3. From a client laptop: `./test_all.sh <server_ip>` → show RESULT: PASS (the
   graded HTTP evidence, cross-machine).
4. Dashboard Console: RUN ALL (tier climbs as all 7 codes fire live), then the
   interactive forms + inspector for a live, typed request.
5. MITM (PRESTIGIOUS): run the ARP spoof per the runbook; capture the plaintext
   `POST /login` in Wireshark; show the fix (TLS → ciphertext).
6. Land on slide 14 (Why It Works, and the Fix) for Q&A / fallback.

---

## 9. Security notes

- Dashboard is not an open proxy: op-allowlisted paths + host:port allowlist.
- Demo credentials are intentional and confined to the lab; the smoke harness
  no longer prints the password.
- All security experiments stay on the isolated internal network / own
  machines (`infra/`, `mitm/ethics-banner.md`). No public/campus/third-party
  targets. DNS spoofing explicitly not implemented.
