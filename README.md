# 🏍️ Rally Networks — Race-Control

### An HTTP server, a private network, and the attacks that break it

A computer-networks course project (CS411). We build a private network, run an
HTTP **race-control** server for a desert motorcycle rally on it, wrap it in a
realistic public results site and a presentation dashboard, then demonstrate
**man-in-the-middle (MITM) attacks** that show why plain HTTP is insecure — and
name the fix.

![Python](https://img.shields.io/badge/Python-3.10%2B-blue)
![HTTP](https://img.shields.io/badge/Protocol-HTTP%2F1.1-orange)
![Networking](https://img.shields.io/badge/Topic-Computer%20Networks-teal)
![Status](https://img.shields.io/badge/Backend-standard%20library%20only-success)
[![tests](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml/badge.svg)](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml)

---

## 📖 Project overview

**Rally Networks** simulates the central server of a desert motorcycle rally and
the two things an attacker can do to it on an unencrypted network.

Riders and race officials connect to a **race-control** HTTP server that tracks
riders, serves a live leaderboard, and guards an officials-only admin area. The
project then shows that because the traffic is **plain HTTP**, a machine on the
same network can read logins — and even payment details — straight off the wire,
and that **TLS (HTTPS)** is the cure.

### The pieces, and how they fit together

The repo has one **backend** and several **front-ends / tools** that all read
from it. Nothing is mocked — every number shown anywhere is a real HTTP response
from the backend.

| Component | Path | Port | What it is | Graded? |
|---|---|---|---|---|
| **Backend (race-control)** | `server.py` | `8080` | The real HTTP API. Standard-library only. This is the thing the jury grades and the attacks target. | ✅ Yes |
| **Dashboard / keynote** | `dashboard/` | `9090` | A themed, animated presentation layer ("GUI 1") that reads live data from the backend and dramatizes the demo. | ❌ No — presentation only |
| **Public site** | `public-site/` | `8090` | A realistic rally results website ("GUI 2") a fan would visit — the MITM *target*. Includes a **demo** ticket checkout. Served by the dashboard server in public mode. | ❌ No — demo target |
| **MITM kit** | `mitm/` | — | Runbooks + `capture_bridge.py`, which forwards *genuine* captured logins/payments from a packet-capture log to the dashboard. | ❌ Optional (Prestigious tier) |
| **Static slide deck** | `showcase/`, `web/` | 9191 / 3000 | Two optional presentation decks (vanilla; Next.js). Not wired to the backend. | ❌ No |

> **The honesty rule (project-wide):** anything that looks like a live capture
> is either real or clearly labelled as a scripted visualization — never faked
> and presented as real. The graded proof is always the live `curl` + Wireshark
> capture, not the pretty UI.

### Backend vs. dashboard vs. public site vs. MITM — the one-line difference

- **Backend (`server.py`)** — the only thing that holds data and answers API
  calls. Everything else is a *client* of it.
- **Dashboard (`dashboard/`, GUI 1)** — for **us**, facing the jury: fires the
  graded scenarios and shows the attack narrative. Never stores data; proxies to
  the backend.
- **Public site (`public-site/`, GUI 2)** — the **victim's** view: a normal-looking
  results site + a demo checkout. It is what the MITM attack intercepts.
- **MITM (`mitm/`)** — the **attacker's** tooling: ARP/DNS spoof runbooks and a
  bridge that pipes *real* captures into the dashboard. Requires an isolated lab.

---

## ✨ Features

**Implemented and tested in this repo:**

- **A std-lib HTTP server** producing **seven** distinct status codes
  (`200/400/401/403/404/405/500`) across real routes — see the
  [API reference](#-api-reference).
- **Role-based auth** — token login (`/login`), an officials-only `/admin`
  (`401` vs `403`), and a seedable synthetic-rider dataset (`/admin/seed-demo`).
- **`QUERY /riders`** — an RFC 9110 safe, read-only filter method that carries
  its query in a JSON body.
- **Live dashboard** — five animated pages reading real `/health` + `/leaderboard`
  data; a Console that fires the 7 graded scenarios live; a grade-tier badge that
  climbs only as codes are actually seen.
- **Public results site** — live standings/riders from the backend, with an
  honest "results feed offline" state when the backend is down.
- **Demo ticket checkout** — a mock `POST /pay` on the backend (Luhn-validated,
  **no real charge, stores nothing**) whose plaintext card body is a second MITM
  target alongside the login. See [`public-site/README.md`](public-site/README.md).
- **Capture bridge** — `mitm/capture_bridge.py` recognizes a real plaintext
  `POST /login` **or** `POST /pay` body in a capture log and forwards it to the
  dashboard's "CREDENTIALS INTERCEPTED" panel. Never fabricates a hit.
- **Automated tests** — 100+ std-lib `unittest` tests over real sockets.

**Optional / environment-dependent (need a lab or extra tools):**

- **Attack 1 — ARP MITM** ([`mitm/attack-runbook.md`](mitm/attack-runbook.md)):
  bettercap ARP spoof + Wireshark capture of the plaintext login. Needs an
  isolated lab + Linux attacker.
- **Attack 2 — DNS spoofing** ([`mitm/dns-spoof-runbook.md`](mitm/dns-spoof-runbook.md)):
  forge `race.hq.lab` so a name-using client lands on the attacker. An
  *additional* attack on a hostname-using client — see the scoping note in
  [`docs/dns-spoofing-decision.md`](docs/dns-spoofing-decision.md).
- **Packet evidence** — real Wireshark screenshots live in
  `dashboard/assets/evidence/`; the slides show "AWAITING CAPTURE" until they land.
- **Presentation decks** — `web/` (Next.js, needs `npm`) and `showcase/` (vanilla).

---

## 🗺️ Architecture

### Local single-machine layout (the default; what `start-local.ps1` starts)

Everything runs on one laptop. The two front-ends are *clients* of the one backend.

```mermaid
graph LR
    subgraph browser[Your browser]
      G1[Dashboard GUI 1]
      G2[Public site GUI 2]
    end
    subgraph machine[One laptop]
      B["Backend — server.py<br/>:8080 (the real API)"]
      D["dashboard/server.py<br/>:9090 (proxy + static)"]
      P["dashboard/server.py<br/>:8090 (public mode)"]
    end
    G1 -->|/api/* proxy| D -->|HTTP| B
    G2 -->|/api/leaderboard only| P -->|HTTP| B
    G2 -.->|POST /pay direct, plaintext| B
```

- The **dashboard server** (`dashboard/server.py`) runs **twice**: once as GUI 1
  (full) on `9090`, once as GUI 2 (public mode) on `8090`. Same code, different
  env vars — no second backend needed.
- The **public site's checkout posts directly to the backend on `8080`** (not
  through the proxy) — on purpose: that is where the attacker is positioned, so
  the card data is visible on the wire there, exactly like the login.

### Request flow

1. A front-end calls its server (`:9090` or `:8090`).
2. That server serves static files and **proxies** a small allowlist of API
   calls to the backend (`:8080`). It is **not** an open proxy — only
   allowlisted `host:port` upstreams are reachable.
3. The backend answers with real data; the front-end renders it.
4. For the attack, `mitm/capture_bridge.py` on the attacker machine tails a real
   packet-capture log and POSTs genuine captures to the dashboard's
   `/api/mitm-events`, which page 04 polls.

### Which component runs where

| Component | Same machine OK? | Separate machine OK? |
|---|---|---|
| Backend `server.py` | ✅ | ✅ (the HQ/server laptop or VM) |
| Dashboard `:9090` | ✅ | ✅ (projector laptop; allowlist the backend) |
| Public site `:8090` | ✅ | ✅ (the victim's laptop) |
| `capture_bridge.py` | ✅ (single-machine test) | ✅ (the attacker machine) |

> The full multi-machine and VirtualBox-lab topologies (including the `intnet`
> isolated network and the Mermaid lab diagram) live in the single
> getting-started guide: **[`docs/multi-machine-guide.md`](docs/multi-machine-guide.md)**.

---

## 🧰 Prerequisites

**Mandatory (backend, dashboard, public site, tests):**

- **Python 3.10 or newer** on `PATH` (as `python` or `py`). CI runs on 3.10 and
  3.13; it is developed on 3.14. **No `pip install` is needed** — the backend,
  dashboard, and tests are standard-library only.
- A **web browser** for the two GUIs.

**For the command-line smoke test (`test_all.sh`):**

- **`bash` + `curl`.** Built in on Linux/macOS; on Windows use **Git Bash** or
  **WSL**. (`curl.exe` ships with Windows 10/11 for one-off `curl` commands.)

**Optional — only for specific extras:**

| Tool | Needed for | Not needed for |
|---|---|---|
| **Wireshark / tshark + Npcap** | Capturing packet evidence (screenshots) | Running the apps |
| **bettercap** (Linux) | The live ARP/DNS MITM attacks | Everything else |
| **WSL or a Kali VM** | Running bettercap from a Windows attacker PC | The apps and tests |
| **VirtualBox** | The VM lab (Mode C) | Single-machine and physical-laptop modes |
| **Node.js + npm** | The `web/` Next.js deck and the `intro/` Remotion video | Backend, dashboard, public site |

---

## ⚙️ Installation and setup (Windows PowerShell)

```powershell
# 1. Clone and enter the repo
git clone https://github.com/Israadaassi1/Rally-Networks-Project.git
cd Rally-Networks-Project

# 2. Confirm Python is available (need 3.10+)
python --version        # or: py --version

# 3. Nothing to install for the backend/dashboard/public site — std-lib only.
#    (Optional: the Next.js deck needs its own install — see web/README.md.)
```

That's the whole setup for the core app. There is **no virtual environment and
no requirements file** because nothing outside the standard library is used.

> **Linux / WSL:** the same, with `python3` instead of `python`. Python 3 is
> pre-installed on Ubuntu.

---

## ▶️ Running the application

### Option A — one command (recommended for a local demo)

From the repo root, in **PowerShell**:

```powershell
.\start-local.ps1
```

This starts all three services on this machine, waits until each answers, and
prints the URLs:

- **Backend** — `http://127.0.0.1:8080`
- **GUI 1 (Dashboard):** `http://127.0.0.1:9090`
- **GUI 2 (Public site):** `http://127.0.0.1:8090`

**It is safe:** if a port is already in use it **reuses** what's there (it does
**not** start a second server or kill anything), and on **Ctrl+C** it stops
**only the processes it started** — never unrelated `python` processes.

### Option B — start each component by hand

Open one terminal per component, from the repo root:

```powershell
# Terminal 1 — the backend (always first)
python server.py                      # -> http://0.0.0.0:8080

# Terminal 2 — the dashboard (GUI 1)
python dashboard/server.py            # -> http://0.0.0.0:9090
```

```powershell
# Terminal 3 — the public site (GUI 2): same server, public mode
$env:RALLY_PORT = "8090"
$env:RALLY_STATIC_DIR = "public-site"
$env:RALLY_PUBLIC_MODE = "1"
python dashboard/server.py            # -> http://0.0.0.0:8090
# (clear these env vars, or just close this terminal, when done)
```

### Health checks

```powershell
curl.exe http://127.0.0.1:8080/health       # {"status":"up","service":"race-control"}
curl.exe http://127.0.0.1:9090/api/config   # dashboard proxy config
curl.exe http://127.0.0.1:8090/api/leaderboard
```

### Stopping safely

- **Started with `start-local.ps1`:** press **Ctrl+C** in its window. It stops
  only the three services it started.
- **Started by hand:** press **Ctrl+C** in each terminal (or close it).
- **Do not** blanket-kill processes by port or kill all `python.exe` — you could
  stop unrelated work. If you must find a listener:
  `Get-NetTCPConnection -LocalPort 8080 -State Listen` shows the owning PID so you
  can stop that **one** process deliberately.

> **Multi-machine / VM lab:** don't use `start-local.ps1`. Follow
> [`docs/multi-machine-guide.md`](docs/multi-machine-guide.md) — it covers the
> backend address (`RALLY_RACE_CONTROL`), the allowlist (`RALLY_ALLOWED_SERVERS`),
> firewall rules, and hotspot client-isolation gotchas.

---

## 🎬 Demo walkthrough

A short, reproducible path for teammates. **Steps 1–5 are the normal app** (one
laptop, no extra setup). **Steps 6–7 need extra setup** (Wireshark / an isolated
lab) and are optional.

1. **Start the backend.** `python server.py` (or `.\start-local.ps1` for all three).
2. **Confirm it's healthy.** `curl.exe http://127.0.0.1:8080/health` → `{"status":"up"...}`.
3. **Open the GUIs.** Dashboard `http://127.0.0.1:9090`, public site `http://127.0.0.1:8090`.
4. **Demonstrate the HTTP scenarios.** On the Dashboard's **Console** page
   (press `2`), click **RUN ALL** — watch the seven real status codes land and
   the tier badge climb. (Or run `./test_all.sh 127.0.0.1` in Git Bash.)
5. **Demonstrate error handling.** Use the Console's **Rider lookup** (try id
   `999` → `404`), **Login** (wrong password → `401`), and **Crash**
   (confirm → `500`). On the public site, submit the checkout empty to see
   validation, then the test card `4242 4242 4242 4242` for a mock confirmation.
6. **Capture traffic in Wireshark** *(needs Wireshark + Npcap).* Filter
   `http and tcp.port == 8080`, fire a login or checkout, and follow the HTTP
   stream to see the plaintext body. See
   [`dashboard/assets/evidence/README.md`](dashboard/assets/evidence/README.md).
7. **The live MITM attack** *(needs an isolated lab + a Linux attacker).* Only
   run this when the lab is configured. Follow
   [`mitm/attack-runbook.md`](mitm/attack-runbook.md) (ARP) or
   [`mitm/dns-spoof-runbook.md`](mitm/dns-spoof-runbook.md) (DNS), run
   `capture_bridge.py`, and watch the dashboard's reveal panel light up with a
   real capture.

---

## 🧯 Troubleshooting

| Symptom | Diagnose | Safe fix |
|---|---|---|
| **Port already in use** (`WinError 10048` / "address already in use") | `Get-NetTCPConnection -LocalPort 8080 -State Listen` shows the owning PID | Run the backend on another port: `python server.py 8081`. `start-local.ps1` reuses a busy port rather than failing. Stop only the one PID if it's yours. |
| **`WinError 10013` on 8080** (Windows reserves some ranges) | Happens before the server prints its "listening" line | Pick another port: `python server.py 8085`, and point the GUIs at it. |
| **Backend unavailable** (GUI shows "NO SIGNAL" / "results feed offline") | `curl.exe http://127.0.0.1:8080/health` | Start/restart `server.py`. The GUIs are honest about this — they never fake data. |
| **Front-end can't reach the API** | Dashboard shows a real error body, not a crash | Confirm the backend is up; confirm the HQ SERVER box / `RALLY_RACE_CONTROL` points at the right `host:port`. |
| **Dashboard refuses your server address** | It's not on the allowlist (open-proxy guard) | Launch with `RALLY_ALLOWED_SERVERS="<ip>:8080"` — see [`dashboard/README.md`](dashboard/README.md). |
| **Another computer can't reach the server** | Wrong IP, or firewall | `ping <ip>` then `curl.exe http://<ip>:8080/health`. In a browser, `localhost` means *that* machine — always use the server's real IP. Firewall rule: see the scoped PowerShell rule in [`docs/multi-machine-guide.md`](docs/multi-machine-guide.md). |
| **Checkout says "could not reach the payment server"** | The public site posts checkout to the backend on `:8080` directly | Make sure `server.py` is running the **current** code (the `/pay` route). Restart it if an older instance is still up. |
| **Missing packet-evidence screenshots** (slides show "AWAITING CAPTURE") | The PNGs aren't in `dashboard/assets/evidence/` yet | Capture them live — see [`dashboard/assets/evidence/README.md`](dashboard/assets/evidence/README.md). This is expected until demo day; the slides don't need code changes. |
| **Capture bridge never lights the panel** | No real match in the log yet, or wrong `--dashboard` URL | It prints "idle — only real log matches fire". Confirm bettercap is writing the log and `--dashboard` points at `:9090/api/mitm-events`. |
| **bettercap won't run on Windows** | It needs Linux L2 access; WSL2 is NAT'd | Run the attacker as **Kali in VirtualBox (bridged)** or a Kali live USB — see the DNS runbook. |

More symptoms and the VM-lab specifics are in
[`docs/multi-machine-guide.md`](docs/multi-machine-guide.md#troubleshooting).

---

## 📂 Repository structure

```
Rally-Networks-Project/
├── server.py              # BACKEND — the graded race-control HTTP API (:8080, std-lib only)
├── start-local.ps1        # one-command local launcher: backend + both GUIs, safe port handling
├── test_all.sh            # client smoke test — fires every scenario, prints a PASS/FAIL table
├── dashboard/             # GUI 1 — themed live dashboard/keynote (:9090) + its own server + public mode
│   ├── server.py          #   static server + allowlisted API proxy + /api/mitm-events ingest
│   ├── app.js             #   the five animated pages (canvas/SVG/fetch)
│   └── assets/evidence/   #   real Wireshark screenshots drop here (see its README)
├── public-site/           # GUI 2 — public rally results site + DEMO ticket checkout (:8090, public mode)
├── mitm/                  # MITM kit — runbooks, ethics banner, capture_bridge.py (never fabricates)
├── infra/                 # VM/network setup: netplan, DHCP, adapter checklist
├── docs/                  # multi-machine guide, runbook, screenshot checklist, jury Q&A, decisions
├── tests/                 # std-lib unittest suite (real sockets, nothing mocked)
├── scripts/               # helper scripts: start/stop attacker, local evidence capture, verify
├── showcase/              # optional vanilla static deck (zero-dependency)
├── web/                   # optional Next.js jury deck (needs npm)
├── intro/                 # optional Remotion title video (needs npm)
├── ROADMAP.md             # checkbox-by-checkbox setup sequence against the grade gates
├── BUILD-GUIDE.md         # long-form build notes
└── PRODUCT.md             # product/positioning notes for the showcase deck
```

Each subdirectory has its own README with the detail for that component.

---

## 🧭 Team contribution and limitations

**Where to make changes:**

- **Backend behavior / API** → `server.py` only. It is the graded artifact and
  is covered by `tests/test_server.py` — run the tests after any change.
- **Dashboard (GUI 1) visuals / pages** → `dashboard/app.js` + `dashboard/style.css`.
  The proxy/allowlist logic is `dashboard/server.py`.
- **Public site (GUI 2) / checkout** → `public-site/`. The mock `/pay` route it
  posts to is in `server.py`.
- **Attack tooling** → `mitm/`. The capture parsing/dedup/delivery is
  `mitm/capture_bridge.py`.

**Configuration is passed at run time — nothing machine-specific is committed:**

| Value | How it's set | Default |
|---|---|---|
| Backend port | `python server.py <port>` or `PORT=` env | `8080` |
| Dashboard backend address | `RALLY_RACE_CONTROL=host:port` env | `127.0.0.1:8080` |
| Dashboard allowlist | `RALLY_ALLOWED_SERVERS="h:p,h:p"` env | loopback + `192.168.100.10:8080` |
| Public mode | `RALLY_PUBLIC_MODE=1` + `RALLY_STATIC_DIR` + `RALLY_PORT` | off |

Full precedence table: [`docs/multi-machine-guide.md`](docs/multi-machine-guide.md#configuration-reference-precedence).

**What requires a lab or real captures (can't be done from a single clone alone):**

- The live **ARP/DNS MITM attacks** need an isolated network and a Linux attacker.
- **Packet-evidence screenshots** need Wireshark capturing real traffic.
- The **multi-machine (GOOD-tier)** demo needs three machines on one reachable
  network (watch for hotspot client isolation).

Everything else — backend, both GUIs, the demo checkout, and the full test
suite — runs from a single clone with just Python 3.10+.

---

## 🏁 Grade tiers → the artifacts that prove them

| Tier | Requirement | Proven by |
|---|---|---|
| 🟥 **Fail** | Infrastructure not ready by the deadline | — |
| 🟩 **Pass** | Infra ready **and** 5+ correct status codes | `server.py` running, `./test_all.sh` all green; `docs/screenshot-checklist.md` → PASS |
| 🟦 **Good** | Pass, on **3 physical machines** over a hotspot | `docs/ping-matrix.md` with real IPs; `docs/screenshot-checklist.md` → GOOD |
| 🟪 **Prestigious** | Good, plus a live **MITM attack** | `mitm/attack-runbook.md` executed; Wireshark Follow-HTTP-Stream of the plaintext login; → PRESTIGIOUS |

The detailed, checkbox-by-checkbox setup order is in [`ROADMAP.md`](ROADMAP.md).

---

## 🌐 API reference

| Method | Path | Description | Status codes |
|--------|------|-------------|------------------------|
| `GET` | `/` | Service info (JSON directory of endpoints) | `200` |
| `GET` | `/health` | Liveness check | `200` |
| `GET` | `/leaderboard` | All riders, sorted by distance | `200` |
| `GET` | `/riders/<id>` | Look up one rider | `200`, `400`, `404` |
| `QUERY` | `/riders` | Filter riders by a JSON body (read-only) | `200`, `400`, `404`, `405`, `415` |
| `POST` | `/riders/<id>/telemetry` | A bike submits a position update | `200`, `400`, `404` |
| `POST` | `/login` | Official or rider authenticates | `200`, `400`, `401` |
| `POST` | `/pay` | **DEMO** mock ticket checkout (no real charge) | `200`, `400`, `422`, `405` |
| `GET` | `/admin` | Officials-only control panel | `200`, `401`, `403` |
| `POST` | `/admin/seed-demo` | Officials-only: load synthetic demo riders (idempotent) | `200`, `401`, `403` |
| `GET` | `/crash` | Deliberately throws (demonstrates `500`) | `500` |

> **`DELETE`/`PUT`** on a *real* route return `405`; on an unknown path, `404`.
> Verbs the server never implements (`HEAD`, etc.) fall through to Python's
> stdlib default of `501 Not Implemented` — expected, outside the seven demoed codes.

### Test accounts

| Username | Password | Role | Token |
|----------|----------|------|-------|
| `official` | `rally2026` | `admin` | `token-official` |
| `rider7` | `bike7` | `rider` | `token-rider7` |

> ⚠️ Credentials (and the demo card number) are sent over **plain HTTP on
> purpose** — that is exactly what the MITM demo captures. Never use a real card
> in the demo checkout; the test card is `4242 4242 4242 4242`.

### The seven status codes

| Code | Name | Triggered by |
|------|------|--------------|
| `200` | OK | Request to an existing resource |
| `400` | Bad Request | Malformed / incomplete request body |
| `401` | Unauthorized | Not authenticated (no / bad credentials or token) |
| `403` | Forbidden | Authenticated, but lacks permission |
| `404` | Not Found | Resource or route does not exist |
| `405` | Method Not Allowed | Valid route, wrong HTTP method |
| `500` | Internal Server Error | Unhandled error on the server |

> **401 vs 403** — `401` means *"I don't know who you are"* (authentication);
> `403` means *"I know who you are, and you still can't do this"* (authorization).

---

## 🔐 Security demonstration (MITM)

> ⚠️ **Ethics & scope.** These attacks run **only** on our own isolated network,
> against our own machines, as a controlled demonstration. Spoofing a network you
> do not own is illegal. The purpose is defensive — show the weakness, justify the fix.

**Attack 1 — ARP spoofing.** The attacker places itself between the victim and
the server with ARP spoofing, enables IP forwarding so the victim notices
nothing, and captures traffic in Wireshark. Because the login (and the demo
checkout) travels as plain HTTP, the captured body is readable:

```
POST /login HTTP/1.1
{"username":"official","password":"rally2026"}     ← stolen in plaintext
```

**Attack 2 — DNS spoofing.** A client that reaches the server by the hostname
`race.hq.lab` is pointed at the attacker by a forged DNS answer. This is an
*additional* attack on a name-using client (the IP-only graded path has no DNS
lookup to attack) — scoping note in
[`docs/dns-spoofing-decision.md`](docs/dns-spoofing-decision.md), full steps in
[`mitm/dns-spoof-runbook.md`](mitm/dns-spoof-runbook.md).

**The fix — TLS (HTTPS).** The attacker can still sit in the middle, but the body
is encrypted, so the captured login is unreadable ciphertext; TLS also
authenticates the server, so the spoof triggers a certificate warning, and
DNSSEC authenticates the DNS answer itself.

**Attacker helper scripts** (`scripts/`, Linux):

| Command | What it does |
| --- | --- |
| `bash scripts/start-attacker.sh arp <victim-ip>` | IP-forward + bettercap ARP MITM (Attack 1) |
| `bash scripts/start-attacker.sh dns <victimB-ip>` | IP-forward + bettercap ARP + `dns.spoof` (Attack 2) |
| `bash scripts/stop-attacker.sh` | stop bettercap, disable forwarding, cleanup reminder |
| `powershell -ExecutionPolicy Bypass -File scripts/capture-local-evidence.ps1` | regenerate HTTP + TLS login traffic for the evidence screenshots (one Windows laptop) |

---

## 🧪 Running the automated tests

```powershell
python -m unittest discover -s tests
```

Real sockets, real HTTP requests, nothing mocked — see
[`tests/README.md`](tests/README.md) for coverage. This is a sanity check before
a demo, not a substitute for the real `curl`/Wireshark evidence the jury grades.

---

## 🛠️ Tech stack

- **Backend:** Python 3 standard library (`http.server.ThreadingHTTPServer`) — no `pip install`.
- **Front-ends:** vanilla HTML/CSS/JS (dashboard, public site, showcase); Next.js + three.js (`web/`, optional).
- **Virtualization:** Oracle VirtualBox + Ubuntu (for the VM-lab mode).
- **Client testing:** `curl`, Bash, std-lib `unittest`.
- **Security tools:** `bettercap`/`ettercap`, Wireshark (attacker/lab only).

Choosing the standard library is deliberate: it needs no installation on the VMs,
and emitting each status code by hand (`self.send_response(code)`) shows the HTTP
mechanics directly rather than hiding them behind a framework.
