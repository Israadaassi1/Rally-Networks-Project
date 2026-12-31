# Dashboard — themed live UI (presentation layer)

A desert-rally-themed, 14-slide animated keynote over the **real**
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
slides. Fonts resolve from the presenting machine (Bahnschrift + Consolas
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

The top-right **HQ SERVER** box shows the race-control server's address. It
defaults to the **local** backend, `127.0.0.1:8080` — so a single-machine demo
connects automatically with nothing to type. The box is seeded from the proxy's
`/api/config`, so it always matches what the proxy will actually talk to. This
is what makes every number on screen live data from the actual networking demo,
not a mock.

For a **multi-machine** lab, set the backend address before launching the
dashboard (it must also be allowlisted — see below):

```bash
RALLY_RACE_CONTROL=192.168.100.10:8080 python3 dashboard/server.py
```

You can also override per-request (`?server=ip:port`) or via a deep link
(`?hq=ip:port`).

## The 14 slides

Slides marked **Live** read from or send requests to the real server. The rest
are static explainers.

| # | Slide | Live | What it shows |
|---|-------|:---:|---------------|
| 1 | **Opening** | | Title slide |
| 2 | **Overview** | | The server, the network and the attack at a glance |
| 3 | **The Stage** | Live | Dune hero, clock, HQ link and rider count, from `GET /health` + `GET /leaderboard` |
| 4 | **Race-Control Console** | Live | Buttons fire the 7 graded scenarios + the real login through `POST /api/trigger`, the same requests as `test_all.sh` |
| 5 | **Architecture** | | How the machines and services fit together |
| 6 | **Checkpoint Map** | Live | Lab topology; hover a node for its IP, adapter and role. Link health from `GET /health` |
| 7 | **Packet Evidence** | | Attack 1: the Wireshark screenshots in `assets/evidence/` |
| 8 | **From Wire to Screen** | | Attack 1: how a real capture reaches the dashboard |
| 9 | **MITM Theatre** | Live | Before / During (ARP) / Fix (TLS). The toggles are a presenter visualization; the credential reveal is **real** `/api/mitm-events` only |
| 10 | **Demo Roles** | | Who runs what in the live demo |
| 11 | **Forging the Name** | | Attack 2: how DNS spoofing works |
| 12 | **DNS Evidence** | | Attack 2: screenshots, or "AWAITING CAPTURE" until they exist |
| 13 | **Verification** | | What the automated tests prove, and what they don't |
| 14 | **Why It Works, and the Fix** | | The three-link chain, the TLS fix and the limitations |

| Key | Action |
|---|---|
| `→` `↓` `Space` `Page Down` | Next slide |
| `←` `↑` `Page Up` | Previous slide |
| `Home` / `End` | First / last slide |
| `F` | Fullscreen |
| `Esc` | Close an enlarged screenshot, or leave fullscreen |

The arrows in the bottom bar work too.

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
| HQ ONLINE / NO SIGNAL pill, LINK indicator, tier badge | Real `GET /health` |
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
genuine plaintext `POST /login` body it sees to the dashboard. Slide 9's
reveal polls `/api/mitm-events` every 2 s and lights up the instant a real
pair lands. See `mitm/README.md` and `mitm/attack-runbook.md`.

## Live demo click-path (20-minute slot)

A suggested cadence — adjust to your timing. Keep `server.py` and
`dashboard/server.py` running the whole time; have bettercap + the capture
bridge staged on the attacker VM.

| Minutes | Slide | Do / say |
|---|---|---|
| 0–2 | **1–3 Opening to Stage** | Start on the title slide, then move to the Stage. Point at the live clock and `HQ ONLINE` pill — "every number here is read off the real server." |
| 2–7 | **4 Console** | Hit **RUN ALL** (or each button). Narrate the real status codes landing in the timing tower; watch the tier badge climb to PRESTIGIOUS as all 7 codes are seen. This is the graded HTTP evidence, live. |
| 7–10 | **6 Checkpoint Map** | Walk the three nodes; hover each for real IP + adapter. Set up the attack: "the victim and attacker share `intnet`." |
| 10–11 | **9 MITM — Before** | Clean green link. "Right now the victim talks straight to HQ." |
| 11–15 | **9 MITM — During** | Start the **real** bettercap ARP spoof on the attacker VM. Flip to the DURING state here so the on-screen line re-routes through the attacker. Keep the capture bridge running. |
| 15–17 | **9 MITM — During** | On the victim VM, send the real `POST /login` (or press **LOGIN** on slide 4). When the bridge posts the real capture, the **CREDENTIALS INTERCEPTED** panel lights up — show the real username/password and timestamp. |
| 17–19 | **9 MITM — Fix** | Flip to the FIX state. "Wrap it in TLS and the same login is ciphertext — the attacker keeps the packets, loses the credentials." |
| 19–20 | **14 Conclusion** | Press `End` to land on the closing slide for Q&A. Also your fallback if anything hiccups. |

## Interactive forms (Console, slide 4)

Below the scenario buttons, the Console has four forms that send **real**
requests built from what you type, through `POST /api/call` (an allowlisted-op
proxy — the op is one of `rider`/`telemetry`/`login`/`crash`, never a free
path). Each result shows in the **Response Inspector**: real method, endpoint,
status code, duration, and pretty-printed body.

| Form | Real call | Notes |
|---|---|---|
| **Rider lookup** | `GET /riders/<id>` | id validated before the request; shows real 200/404/400 |
| **Login** | `POST /login` | uses the credentials *you* type; password is never stored, logged, or echoed to the inspector |
| **Telemetry** | `POST /riders/<id>/telemetry` | labelled **MUTATES STATE**; a real 200 refreshes the live leaderboard |
| **Crash** | `GET /crash` | labelled **DISRUPTIVE**; requires a confirmation checkbox, re-armed each time, never fires on load |

A request that times out (10 s) or fails is shown honestly in the inspector,
not hidden. Duplicate clicks while a request is in flight are ignored.

## Backend allowlist (not an open proxy)

The dashboard only forwards to an **allowlisted** `host:port`. Loopback
(`127.0.0.1:8080`, `localhost:8080`), the lab server (`192.168.100.10:8080`),
and whatever `RALLY_RACE_CONTROL` is set to are always allowed; add others at
launch:

```bash
RALLY_ALLOWED_SERVERS="10.42.0.5:8080,192.168.0.23:8080" python3 dashboard/server.py
```

A syntactically valid but un-allowlisted address (e.g. a typo, or a crafted
`?server=`) is refused with a clear error and reads as NO SIGNAL — it can't be
used to make the dashboard reach an unintended machine.

## Accessibility / fallback

- `prefers-reduced-motion` is honored: the Canvas ambient loop and slide
  morphs are disabled, swapped for instant swaps — **all data stays live**.
- Everything is legible from the back of a hall: oversized display type,
  high contrast, mono telemetry.
- Slide 14 doubles as a static fallback if the live link drops.
- If port 8080 is busy on the presenting machine, run `server.py` on another
  port and point the **HQ SERVER** box at it (`localhost:<port>`).
