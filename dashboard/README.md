# Dashboard — themed live UI (presentation layer)

A desert-rally-themed, five-page animated dashboard over the **real**
race-control server. It is **not** part of the graded server — it's a
separate std-lib Python process on its own port that reads real data from
`server.py` and renders it cinematically. Nothing here is required for
PASS/GOOD/PRESTIGIOUS; it exists to make the demo land.

**The one rule:** this UI renders real traffic only. Every status code is a
genuine HTTP response proxied from the real server. The "CREDENTIALS
INTERCEPTED" panel lights up **only** when `mitm/capture_bridge.py` posts a
real captured login off the wire. If no real capture has happened, the panel
stays `ARMED` and empty — it never invents data.

## Stack

Vanilla HTML/CSS/JS — **zero dependencies, zero external requests**. No
build step, no npm, no CDN. Canvas 2D for the dune hero, SVG for the
topology and MITM scenes, the View Transitions API for the morph between
pages. Fonts resolve from the presenting machine (Bahnschrift + Consolas
ship with Windows 10/11), so a dropped hotspot can never break the look.
This is deliberate: a live jury demo must not depend on the network for its
own chrome.

## Run it

```bash
# 1. the real graded server, as usual
python3 server.py                     # listens on 0.0.0.0:8080

# 2. the dashboard, from the repo root, on a different machine or port
python3 dashboard/server.py           # listens on 0.0.0.0:9090
```

Open `http://<dashboard-host>:9090/`. Projector laptop, the server machine,
or any machine on `intnet` all work — the dashboard only needs to reach the
race-control server over HTTP.

In the top-right **HQ SERVER** box, type the race-control server's real
address (`192.168.100.10:8080` by default). This is what makes every number
on screen live data from the actual networking demo, not a mock. You can
override it per-request too (`?server=ip:port`).

## The five pages

| # | Page | What it shows | Data source |
|---|------|---------------|-------------|
| 01 | **Stage** | Canvas dune hero, original rally rider, live clock, grade-tier badge | `GET /health` + `GET /leaderboard` |
| 02 | **Console** | Rally timing tower; buttons fire the 7 graded scenarios + the real login | Real `POST /api/trigger` → real server, identical to `test_all.sh` |
| 03 | **Topology** | Lab network as a checkpoint map; hover a node for real IP/adapter/role | `GET /health` for link health |
| 04 | **MITM** | Before / During (ARP) / Fix (TLS) states + credential reveal | Toggles are presenter visualization; reveal is **real** `/api/mitm-events` only |
| 05 | **Briefing** | One-screen recap of the 7 codes, architecture, and the fix | Static (fallback slide) |

Navigate with the **red chevron rail** on the left, or press **1–5**. The red
chevron is the continuous element that stays on screen and morphs across
every transition.

### Grade tier is honest

The tier badge reflects what the jury has **actually seen happen live**:

- **OFFLINE** — `/health` is down (NO SIGNAL)
- **PASS** — server up
- **GOOD** — server up + ≥3 distinct graded codes fired live on the Console
- **PRESTIGIOUS** — server up + all 7 graded codes fired live

It is not a hardcoded label — fire the scenarios and watch it climb.

## What's real vs. what's a presenter control

| Element | Source |
|---|---|
| Rider count, km, status (Stage); link health (Topology) | Real `GET /leaderboard` + `GET /health` |
| HQ ONLINE / NO SIGNAL pill, rail LINK indicator, tier badge | Real `GET /health` |
| Console timing rows + status codes from the trigger buttons | Real requests fired at the real server — identical to `test_all.sh` |
| MITM "Before / During / Fix" toggles | **Presenter visualization** — click to match what you're doing live with bettercap. A browser can't sniff ARP; these are the narration, not the evidence. |
| "CREDENTIALS INTERCEPTED" reveal | **Only** appears when `mitm/capture_bridge.py` posts a real captured pair it read out of an actual capture log. No bridge running → panel stays ARMED. It never fakes a hit. |

## Wiring the real MITM capture in

On the attacker machine, once the ARP spoof is live:

```bash
python3 mitm/capture_bridge.py \
  --source /tmp/bettercap_events.log \
  --dashboard http://<dashboard-host>:9090/api/mitm-events
```

The bridge tails the real bettercap/ettercap/tshark log and POSTs the first
genuine plaintext `POST /login` body it sees to the dashboard. Page 04's
reveal polls `/api/mitm-events` every 2 s and lights up the instant a real
pair lands. See `mitm/README.md` and `mitm/attack-runbook.md`.

## Live demo click-path (20-minute slot)

A suggested cadence — adjust to your timing. Keep `server.py` and
`dashboard/server.py` running the whole time; have bettercap + the capture
bridge staged on the attacker VM.

| Minutes | Page | Do / say |
|---|---|---|
| 0–2 | **01 Stage** | Open here as the title card. Point at the live clock and `HQ ONLINE` pill — "every number here is read off the real server." |
| 2–7 | **02 Console** | Hit **RUN ALL** (or each button). Narrate the real status codes landing in the timing tower; watch the tier badge climb to PRESTIGIOUS as all 7 codes are seen. This is the graded HTTP evidence, live. |
| 7–10 | **03 Topology** | Walk the three nodes; hover each for real IP + adapter. Set up the attack: "the victim and attacker share `intnet`." |
| 10–11 | **04 MITM — Before** | Clean green link. "Right now the victim talks straight to HQ." |
| 11–15 | **04 MITM — During** | Start the **real** bettercap ARP spoof on the attacker VM. Flip to the DURING state here so the on-screen line re-routes through the attacker. Keep the capture bridge running. |
| 15–17 | **04 MITM — During** | On the victim VM, send the real `POST /login` (or press **LOGIN** on page 02). When the bridge posts the real capture, the **CREDENTIALS INTERCEPTED** panel lights up — show the real username/password and timestamp. |
| 17–19 | **04 MITM — Fix** | Flip to the FIX state. "Wrap it in TLS and the same login is ciphertext — the attacker keeps the packets, loses the credentials." |
| 19–20 | **05 Briefing** | Land on the recap slide for Q&A. Also your fallback if anything hiccups. |

## Accessibility / fallback

- `prefers-reduced-motion` is honored: the Canvas ambient loop and page
  morphs are disabled, swapped for instant swaps — **all data stays live**.
- Everything is legible from the back of a hall: oversized display type,
  high contrast, mono telemetry.
- Page 05 Briefing doubles as a static fallback slide if the live link drops.
- If port 8080 is busy on the presenting machine, run `server.py` on another
  port and point the **HQ SERVER** box at it (`localhost:<port>`).
