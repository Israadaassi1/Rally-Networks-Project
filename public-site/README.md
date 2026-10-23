# Public site (GUI 2) — the client-facing target website

A realistic rally results website — the kind a rider or fan would visit. In the
authorized lab demo this is the **target** application: the public-facing site
whose traffic the MITM attack observes. It is deliberately a *different* look
from the dark race-control dashboard (GUI 1) so the two are never confused.

## What it is

- `index.html` / `app.js` / `style.css` — static, vanilla, zero dependencies.
- Served by the **same** `dashboard/server.py`, run as a second instance in
  **public mode** (a different port + static root + `RALLY_PUBLIC_MODE=1`).

## Public-safe by construction

In public mode the server serves static files + the read-only
`/api/leaderboard` (and `/api/health`) **only**. Every other `/api` route —
`/api/config`, `/api/mitm-events`, `/api/trigger`, `/api/call` (incl. crash and
login) — is hard-404'd, so the public instance can never expose internal
diagnostics, trigger operations, or captured credentials, even to someone
typing the URLs by hand. This is covered by `tests/test_dashboard_server.py`
(`TestPublicMode`).

All riders and results are **synthetic demonstration data** from the lab
backend. No telemetry submission, no personal data.

## DEMO checkout (spectator tickets) — a second MITM target

The `#tickets` section is a **demonstration** payment form added so the MITM
attack can be shown intercepting *payment* data, not only a login. It is the
same teaching point as `POST /login`: sensitive fields crossing the wire in
**plaintext HTTP**.

- The form posts `{cardholder, card_number, expiry, cvv, amount}` **directly to
  the race-control backend** (`server.py`, `:8080`) at `POST /pay` — *not*
  through the public proxy. That is deliberate: the backend is where the
  attacker is positioned, so the card body is visible on the wire there.
- `POST /pay` is **mock**: it validates the body (Luhn + field checks), returns
  a fake confirmation reference, and **stores nothing**. No bank, no charge.
- Use the fake test card only: **`4242 4242 4242 4242`**, any valid-format
  expiry/CVV. Never type a real card number.
- `mitm/capture_bridge.py` recognises the payment body and lights the same
  dashboard "CREDENTIALS INTERCEPTED" panel (tagged `PAYMENT`).

The backend on `:8080` must be running the current `server.py` for checkout to
work; otherwise the form honestly reports it could not reach the payment server.

## Run it

Easiest — the launcher starts backend + both GUIs:

```powershell
.\start-local.ps1
# GUI 1 (showcase):      http://127.0.0.1:9090
# GUI 2 (public site):   http://127.0.0.1:8090
```

Standalone (one instance, public mode):

```powershell
$env:RALLY_PORT = "8090"
$env:RALLY_STATIC_DIR = "public-site"
$env:RALLY_PUBLIC_MODE = "1"
python dashboard/server.py
```

The backend (`server.py`, :8080) must be running for live results; otherwise
the site shows an honest "results feed offline" state.
