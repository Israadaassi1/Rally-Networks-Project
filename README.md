<!-- ╔══════════════════════════════════════════════════════════════════╗ -->
<!-- ║                    RALLY NETWORKS — RACE-CONTROL                   ║ -->
<!-- ╚══════════════════════════════════════════════════════════════════╝ -->

<div align="center">

<img src="dashboard/assets/cover/sahara.jpg" alt="Rally Networks — desert race-control" width="100%" />

<br/>

# 🏍️ Rally Networks — Race-Control

### An HTTP server, a private network, and the attacks that break it

*A CS411 Computer Networks project — build a private network, run a real HTTP*
*race-control server on it, then prove why plain HTTP is unsafe and name the cure.*

<br/>

<!-- ── Core stack ──────────────────────────────────────────── -->
![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)
![Standard Library](https://img.shields.io/badge/deps-std--lib%20only-2E7D32?style=for-the-badge)
![HTTP/1.1](https://img.shields.io/badge/protocol-HTTP%2F1.1-E65100?style=for-the-badge)
![Next.js](https://img.shields.io/badge/deck-Next.js%20(opt)-000000?style=for-the-badge&logo=next.js&logoColor=white)

<!-- ── Topic / status ──────────────────────────────────────── -->
![Topic](https://img.shields.io/badge/topic-Computer%20Networks-0097A7?style=flat-square)
![Security](https://img.shields.io/badge/demo-MITM%20%2F%20ARP%20%2F%20DNS-B71C1C?style=flat-square)
![Fix](https://img.shields.io/badge/fix-TLS%20%2F%20HTTPS-1565C0?style=flat-square)
![Tests](https://img.shields.io/badge/tests-100%2B%20unittest-6A1B9A?style=flat-square)
[![CI](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml/badge.svg)](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml)

<br/>

[**Overview**](#-project-overview) ·
[**Architecture**](#️-architecture) ·
[**Quick start**](#️-quick-start) ·
[**The attacks**](#-security-demonstration-mitm) ·
[**API**](#-api-reference) ·
[**Grade tiers**](#-grade-tiers--the-artifacts-that-prove-them)

</div>

---

<div align="center">

> **The honesty rule — project-wide.**
> Anything that looks like a live capture is **either real, or clearly labelled as a scripted visualization** — never faked and presented as real.
> The graded proof is always the live `curl` + Wireshark capture, not the pretty UI.

</div>

---

## 🧭 Table of contents

<table>
<tr>
<td valign="top">

1. [Project overview](#-project-overview)
2. [What's inside](#-whats-inside)
3. [Architecture](#️-architecture)
4. [Quick start](#️-quick-start)
5. [Demo walkthrough](#-demo-walkthrough)

</td>
<td valign="top">

6. [Security demonstration (MITM)](#-security-demonstration-mitm)
7. [API reference](#-api-reference)
8. [Grade tiers](#-grade-tiers--the-artifacts-that-prove-them)
9. [Repository structure](#-repository-structure)
10. [Tech stack](#️-tech-stack)

</td>
<td valign="top">

11. [Team & roles](#-team--roles)
12. [Automated tests](#-automated-tests)
13. [Troubleshooting](#-troubleshooting)
14. [Configuration](#️-configuration)
15. [Ethics & scope](#️-ethics--scope)

</td>
</tr>
</table>

---

## 📖 Project overview

**Rally Networks** simulates the central server of a desert motorcycle rally — and
the two things an attacker can do to it on an unencrypted network.

Riders and race officials connect to a **race-control** HTTP server that tracks
riders, serves a live leaderboard, and guards an officials-only admin area. The
project then shows that because the traffic is **plain HTTP**, a machine on the
same network can read logins — and even payment details — straight off the wire,
and that **TLS (HTTPS)** is the cure.

```mermaid
flowchart LR
    A["🏗️ Build a<br/>private network"] --> B["🖥️ Run a real<br/>HTTP server"]
    B --> C["🎭 Wrap it in<br/>realistic GUIs"]
    C --> D["🕵️ Break it with<br/>MITM attacks"]
    D --> E["🔐 Name & justify<br/>the fix: TLS"]

    classDef build fill:#4A0E18,stroke:#C9A876,color:#F4EFE7;
    classDef attack fill:#B71C1C,stroke:#E10600,color:#fff;
    classDef fix fill:#1565C0,stroke:#90CAF9,color:#fff;
    class A,B,C build;
    class D attack;
    class E fix;
```

> Nothing is mocked — **every number shown anywhere is a real HTTP response from the backend.**

---

## 🧩 What's inside

The repo has **one backend** and several **front-ends / tools** that are all clients of it.

| Component | Path | Port | What it is | Graded? |
|---|---|:---:|---|:---:|
| 🖥️ **Backend (race-control)** | `server.py` | `8080` | The real HTTP API. Std-library only. The thing the jury grades and the attacks target. | ✅ |
| 📊 **Dashboard / keynote** (GUI 1) | `dashboard/` | `9090` | A themed, animated presentation layer that reads **live** data and dramatizes the demo. | ❌ |
| 🌐 **Public site** (GUI 2) | `public-site/` | `8090` | A realistic rally results site a fan would visit — the MITM **target**. Includes a demo ticket checkout. | ❌ |
| 🕵️ **MITM kit** | `mitm/` | — | Runbooks + `capture_bridge.py`, which forwards **genuine** captured logins/payments into the dashboard. | ⚙️ opt |
| 🎞️ **Slide decks** | `showcase/`, `web/` | 9191 / 3000 | Two optional presentation decks (vanilla; Next.js + three.js). | ❌ |

<details>
<summary><b>The one-line difference between the four live pieces</b></summary>

<br/>

- **Backend (`server.py`)** — the only thing that holds data and answers API calls. Everything else is a *client*.
- **Dashboard (`dashboard/`, GUI 1)** — for **us**, facing the jury: fires the graded scenarios and shows the attack narrative. Never stores data; proxies to the backend.
- **Public site (`public-site/`, GUI 2)** — the **victim's** view: a normal-looking results site + a demo checkout. It is what the MITM attack intercepts.
- **MITM (`mitm/`)** — the **attacker's** tooling: ARP/DNS spoof runbooks and a bridge that pipes *real* captures into the dashboard. Requires an isolated lab.

</details>

### ✨ Feature highlights

<table>
<tr><td>

**✅ Implemented & tested**
- Std-lib HTTP server with **7** distinct status codes
- Role-based auth — token login, officials-only `/admin` (`401` vs `403`)
- `QUERY /riders` — RFC 9110 safe, read-only filter method
- Live 5-page dashboard reading real `/health` + `/leaderboard`
- Public results site with an honest "feed offline" state
- Demo ticket checkout — Luhn-validated mock `POST /pay` (**no real charge, stores nothing**)
- Capture bridge that **never fabricates** a hit
- **100+** std-lib `unittest` tests over real sockets

</td><td>

**⚙️ Optional / lab-dependent**
- **Attack 1 — ARP MITM** (bettercap + Wireshark)
- **Attack 2 — DNS spoofing** (forge `race.hq.lab`)
- Real Wireshark **packet evidence** screenshots
- **Next.js** jury deck + **Remotion** intro video

</td></tr>
</table>

---

## 🏗️ Architecture

### Local single-machine layout (the default — what `start-local.ps1` starts)

Everything runs on one laptop. The two front-ends are *clients* of the one backend.

```mermaid
flowchart TB
    subgraph browser["🧑‍💻 Your browser"]
      G1["Dashboard · GUI 1"]
      G2["Public site · GUI 2"]
    end
    subgraph machine["💻 One laptop"]
      D["dashboard/server.py<br/>:9090 — proxy + static"]
      P["dashboard/server.py<br/>:8090 — public mode"]
      B["<b>server.py</b><br/>:8080 — the real API ⭐"]
    end
    G1 -->|"/api/* proxy"| D --> B
    G2 -->|"/api/leaderboard"| P --> B
    G2 -.->|"POST /pay — direct, plaintext ⚠️"| B

    classDef api fill:#4A0E18,stroke:#C9A876,color:#F4EFE7,stroke-width:2px;
    classDef front fill:#0B0A0C,stroke:#8A7355,color:#F4EFE7;
    class B api;
    class G1,G2,D,P front;
```

- The **dashboard server** runs **twice** — GUI 1 (full) on `9090`, GUI 2 (public mode) on `8090`. Same code, different env vars; no second backend needed.
- The **public site's checkout posts directly to the backend on `8080`** (not through the proxy) — on purpose: that is where the attacker sits, so the card data is visible on the wire there, exactly like the login.

### Request flow

```mermaid
sequenceDiagram
    actor U as Browser (GUI)
    participant F as Front-end server<br/>(:9090 / :8090)
    participant B as Backend server.py<br/>(:8080)
    U->>F: GET /  (static files)
    F-->>U: HTML / CSS / JS
    U->>F: GET /api/leaderboard
    Note over F: allowlist check<br/>(not an open proxy)
    F->>B: GET /leaderboard
    B-->>F: 200 real JSON
    F-->>U: live data rendered
```

> The front-end proxies only an **allowlist** of API calls — only allowlisted
> `host:port` upstreams are reachable. The full multi-machine & VirtualBox-lab
> topologies live in **[`docs/multi-machine-guide.md`](docs/multi-machine-guide.md)**.

---

## ▶️ Quick start

> **Prerequisites:** Python **3.10+** on `PATH` and a web browser. **No `pip install`** —
> the backend, dashboard, and tests are standard-library only.

### Option A — one command (recommended)

```powershell
git clone https://github.com/Israadaassi1/Rally-Networks-Project.git
cd Rally-Networks-Project
.\start-local.ps1
```

This starts all three services, waits until each answers, and prints:

| Service | URL |
|---|---|
| 🖥️ Backend | `http://127.0.0.1:8080` |
| 📊 GUI 1 — Dashboard | `http://127.0.0.1:9090` |
| 🌐 GUI 2 — Public site | `http://127.0.0.1:8090` |

> **It is safe:** a busy port is **reused** (no second server, nothing killed), and
> **Ctrl+C** stops **only** the processes it started — never unrelated `python` work.

### Option B — by hand

```powershell
python server.py                       # Terminal 1 — backend  -> :8080  (always first)
python dashboard/server.py             # Terminal 2 — GUI 1     -> :9090

$env:RALLY_PORT="8090"; $env:RALLY_STATIC_DIR="public-site"; $env:RALLY_PUBLIC_MODE="1"
python dashboard/server.py             # Terminal 3 — GUI 2     -> :8090
```

```powershell
# Health checks
curl.exe http://127.0.0.1:8080/health      # {"status":"up","service":"race-control"}
curl.exe http://127.0.0.1:9090/api/config
```

> **Linux / WSL:** same commands with `python3`. **Multi-machine / VM lab:** don't use
> `start-local.ps1` — follow [`docs/multi-machine-guide.md`](docs/multi-machine-guide.md).

---

## 🎬 Demo walkthrough

**Steps 1–5 are the normal app** (one laptop, no extra setup). **Steps 6–7 need Wireshark / an isolated lab** and are optional.

```mermaid
flowchart LR
    S1["1 · Start<br/>backend"] --> S2["2 · /health<br/>is up"]
    S2 --> S3["3 · Open<br/>both GUIs"]
    S3 --> S4["4 · RUN ALL<br/>7 codes land"]
    S4 --> S5["5 · Error cases<br/>404 · 401 · 500"]
    S5 -.-> S6["6 · Wireshark<br/>capture"]
    S6 -.-> S7["7 · Live MITM<br/>reveal"]

    classDef core fill:#2E7D32,stroke:#A5D6A7,color:#fff;
    classDef opt fill:#37474F,stroke:#90A4AE,color:#fff,stroke-dasharray:4 3;
    class S1,S2,S3,S4,S5 core;
    class S6,S7 opt;
```

1. **Start the backend.** `python server.py` (or `.\start-local.ps1` for all three).
2. **Confirm health.** `curl.exe http://127.0.0.1:8080/health` → `{"status":"up"...}`.
3. **Open the GUIs.** Dashboard `:9090`, public site `:8090`.
4. **HTTP scenarios.** On the Dashboard **Console** (press `2`), click **RUN ALL** — watch the seven real status codes land and the tier badge climb. (Or `./test_all.sh 127.0.0.1`.)
5. **Error handling.** Rider lookup id `999` → `404`; wrong password → `401`; Crash → `500`. On the public site, submit checkout empty (validation), then test card `4242 4242 4242 4242` (mock confirmation).
6. **Capture in Wireshark** *(needs Wireshark + Npcap)* — filter `http and tcp.port == 8080`, fire a login, follow the HTTP stream to see the plaintext body.
7. **Live MITM** *(needs isolated lab + Linux attacker)* — follow the [ARP](mitm/attack-runbook.md) or [DNS](mitm/dns-spoof-runbook.md) runbook, run `capture_bridge.py`, watch the reveal panel light up with a **real** capture.

---

## 🔐 Security demonstration (MITM)

> ⚠️ **These attacks run only on our own isolated network, against our own machines,
> as a controlled demonstration.** Spoofing a network you do not own is illegal.
> The purpose is defensive — show the weakness, justify the fix.

### Attack 1 — ARP spoofing

The attacker poisons ARP to sit between victim and server, enables IP forwarding so
the victim notices nothing, and captures the traffic. Because the login travels as
**plain HTTP**, the captured body is readable.

```mermaid
sequenceDiagram
    participant V as 🏍️ Victim
    participant A as 🕵️ Attacker (MITM)
    participant S as 🖥️ Server :8080
    Note over A: arp.spoof on + ip_forward=1
    V->>A: POST /login (thinks A is the server)
    A->>S: forwards request (victim stays online)
    S-->>A: 200 OK
    A-->>V: 200 OK
    Note over A: 🎯 Wireshark captures the plaintext:<br/>{"username":"official","password":"rally2026"}
```

### Attack 2 — DNS spoofing

A client that reaches the server by the hostname `race.hq.lab` is pointed at the
attacker by a **forged DNS answer**. This is an *additional* attack on a name-using
client — the IP-only graded path has no DNS lookup to attack.

```mermaid
sequenceDiagram
    participant V as 🏍️ Victim (uses hostname)
    participant A as 🕵️ Attacker (dns.spoof)
    participant S as 🖥️ Real server
    V->>A: Who is race.hq.lab?
    A-->>V: 🪤 It's me! (forged A record)
    V->>A: POST /login to "race.hq.lab"
    Note over A: captures credentials,<br/>optionally relays to S
```

> Scoping note: [`docs/dns-spoofing-decision.md`](docs/dns-spoofing-decision.md) ·
> Full steps: [`mitm/dns-spoof-runbook.md`](mitm/dns-spoof-runbook.md)

### The fix — TLS (HTTPS) 🔒

The attacker can still sit in the middle, but the body is **encrypted ciphertext**, so
the captured login is unreadable; TLS also **authenticates the server** (the spoof
triggers a certificate warning), and **DNSSEC** authenticates the DNS answer itself.

<details>
<summary><b>📸 Real packet evidence (click to expand)</b></summary>

<br/>

| Plain HTTP — filtered capture | Plain HTTP — credentials in the clear | HTTPS — unreadable ciphertext |
|:---:|:---:|:---:|
| <img src="dashboard/assets/evidence/12-wireshark-filter.png" width="260"/> | <img src="dashboard/assets/evidence/13-follow-http-stream.png" width="260"/> | <img src="dashboard/assets/evidence/15-https-ciphertext.png" width="260"/> |
| `http and tcp.port == 8080` | Follow → HTTP Stream | the same login, over TLS |

*These are real captures. Until they are taken, the slides honestly show "AWAITING CAPTURE".*

</details>

### Attacker helper scripts (`scripts/`, Linux)

| Command | What it does |
|---|---|
| `bash scripts/start-attacker.sh arp <victim-ip>` | IP-forward + bettercap ARP MITM (Attack 1) |
| `bash scripts/start-attacker.sh dns <victimB-ip>` | IP-forward + bettercap ARP + `dns.spoof` (Attack 2) |
| `bash scripts/stop-attacker.sh` | stop bettercap, disable forwarding, cleanup reminder |
| `powershell -File scripts/capture-local-evidence.ps1` | regenerate HTTP + TLS traffic for the evidence screenshots |

---

## 🌐 API reference

| Method | Path | Description | Status codes |
|:---|:---|:---|:---|
| `GET` | `/` | Service info (JSON directory of endpoints) | `200` |
| `GET` | `/health` | Liveness check | `200` |
| `GET` | `/leaderboard` | All riders, sorted by distance | `200` |
| `GET` | `/riders/<id>` | Look up one rider | `200` `400` `404` |
| `QUERY` | `/riders` | Filter riders by a JSON body (read-only) | `200` `400` `404` `405` `415` |
| `POST` | `/riders/<id>/telemetry` | A bike submits a position update | `200` `400` `404` |
| `POST` | `/login` | Official or rider authenticates | `200` `400` `401` |
| `POST` | `/pay` | **DEMO** mock ticket checkout (no real charge) | `200` `400` `422` `405` |
| `GET` | `/admin` | Officials-only control panel | `200` `401` `403` |
| `POST` | `/admin/seed-demo` | Officials-only: load synthetic demo riders (idempotent) | `200` `401` `403` |
| `GET` | `/crash` | Deliberately throws (demonstrates `500`) | `500` |

> `DELETE`/`PUT` on a real route return `405`; on an unknown path, `404`. Verbs the
> server never implements (`HEAD`, …) fall through to stdlib `501 Not Implemented`.

### The seven status codes

| Code | Name | Triggered by |
|:---:|:---|:---|
| `200` 🟢 | OK | Request to an existing resource |
| `400` 🟠 | Bad Request | Malformed / incomplete body |
| `401` 🔴 | Unauthorized | *"I don't know who you are"* — no / bad credentials |
| `403` 🔴 | Forbidden | *"I know you, and you still can't do this"* |
| `404` ⚫ | Not Found | Resource or route does not exist |
| `405` 🟡 | Method Not Allowed | Valid route, wrong HTTP method |
| `500` 🟣 | Internal Server Error | Unhandled error on the server |

### Test accounts

| Username | Password | Role | Token |
|---|---|---|---|
| `official` | `rally2026` | `admin` | `token-official` |
| `rider7` | `bike7` | `rider` | `token-rider7` |

> ⚠️ Credentials and the demo card are sent over **plain HTTP on purpose** — that is
> exactly what the MITM demo captures. Never use a real card; the test card is `4242 4242 4242 4242`.

---

## 🏁 Grade tiers → the artifacts that prove them

```mermaid
flowchart LR
    F["🟥 FAIL<br/>infra not ready"]:::fail --> P["🟩 PASS<br/>infra + 5+ codes"]:::pass
    P --> G["🟦 GOOD<br/>3 physical machines"]:::good --> X["🟪 PRESTIGIOUS<br/>+ live MITM attack"]:::pres
    classDef fail fill:#7f1d1d,stroke:#fca5a5,color:#fff;
    classDef pass fill:#14532d,stroke:#86efac,color:#fff;
    classDef good fill:#1e3a8a,stroke:#93c5fd,color:#fff;
    classDef pres fill:#581c87,stroke:#d8b4fe,color:#fff;
```

| Tier | Requirement | Proven by |
|---|---|---|
| 🟥 **Fail** | Infrastructure not ready by the deadline | — |
| 🟩 **Pass** | Infra ready **and** 5+ correct status codes | `server.py` running; `./test_all.sh` all green |
| 🟦 **Good** | Pass, on **3 physical machines** over a hotspot | `docs/ping-matrix.md` with real IPs |
| 🟪 **Prestigious** | Good, plus a live **MITM attack** | Wireshark Follow-HTTP-Stream of the plaintext login |

The checkbox-by-checkbox build order is in **[`ROADMAP.md`](ROADMAP.md)**.

---

## 📂 Repository structure

```
Rally-Networks-Project/
├── 🖥️  server.py            # BACKEND — the graded race-control HTTP API (:8080, std-lib)
├── 🚀  start-local.ps1      # one-command local launcher (safe port handling)
├── 🧪  test_all.sh          # client smoke test — fires every scenario, PASS/FAIL table
├── 📊  dashboard/           # GUI 1 — live dashboard/keynote (:9090) + proxy + public mode
│   ├── server.py            #   static server + allowlisted API proxy + /api/mitm-events
│   ├── app.js               #   the five animated pages (canvas / SVG / fetch)
│   └── assets/evidence/     #   real Wireshark screenshots drop here
├── 🌐  public-site/         # GUI 2 — public results site + DEMO checkout (:8090)
├── 🕵️  mitm/                # MITM kit — runbooks, ethics banner, capture_bridge.py
├── 🏗️  infra/               # VM/network setup: netplan, DHCP, adapter checklist
├── 📚  docs/                # multi-machine guide, runbooks, jury Q&A, decisions
├── ✅  tests/               # std-lib unittest suite (real sockets, nothing mocked)
├── 🔧  scripts/             # start/stop attacker, local evidence capture, verify
├── 🎞️  showcase/ · web/ · intro/   # optional decks (vanilla / Next.js) + Remotion video
├── 🗺️  ROADMAP.md           # zero-to-Prestigious build sequence
└── 📝  BUILD-GUIDE.md       # long-form build notes
```

Each subdirectory has its own README with the detail for that component.

---

## 🛠️ Tech stack

<div align="center">

![Python](https://img.shields.io/badge/Python%203-stdlib%20http.server-3776AB?logo=python&logoColor=white)
![HTML5](https://img.shields.io/badge/HTML5-vanilla-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-vanilla-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-vanilla-F7DF1E?logo=javascript&logoColor=black)
![Next.js](https://img.shields.io/badge/Next.js-deck%20(opt)-000000?logo=next.js&logoColor=white)
![Three.js](https://img.shields.io/badge/three.js-cover%20(opt)-000000?logo=three.js&logoColor=white)

![VirtualBox](https://img.shields.io/badge/VirtualBox-VM%20lab-183A61?logo=virtualbox&logoColor=white)
![Ubuntu](https://img.shields.io/badge/Ubuntu-Server%20%2F%20Desktop-E95420?logo=ubuntu&logoColor=white)
![Wireshark](https://img.shields.io/badge/Wireshark-capture-1679A7?logo=wireshark&logoColor=white)
![bettercap](https://img.shields.io/badge/bettercap-ARP%20%2F%20DNS%20spoof-333333)
![curl](https://img.shields.io/badge/curl-client%20tests-073551?logo=curl&logoColor=white)

</div>

> **Why the standard library?** It needs no installation on the VMs, and emitting each
> status code by hand (`self.send_response(code)`) shows the HTTP mechanics directly
> rather than hiding them behind a framework.

---

## 👥 Team & roles

A four-person senior SE team (Group 1, CS411). The grade depends on the whole arc
working together — *never let one person answer everything in the code review.*

| Role | Owns | Tier |
|---|---|:---:|
| **Member 1 — Infrastructure & Networking** | 3 VMs, two adapters each, DHCP, static server IP, the ping matrix; hotspot, firewall rules, client-isolation test | 🟥→🟩 gate |
| **Member 2 — HTTP Server & Code Review** | `server.py`, all 7 scenarios, `test_all.sh`, the `tests/` suite + CI; leads the code review | 🟩 Pass |
| **Member 3 — Attack Operator** | Live MITM: ARP spoof, IP forwarding, cleanup/restore; delivers the ethics banner out loud | 🟪 offense |
| **Member 4 — Capture, Evidence & Presentation** | Wireshark narration, all screenshots, fallback video, the deck, timekeeping, the optional dashboard | 🟪 analysis |

---

## ✅ Automated tests

```powershell
python -m unittest discover -s tests
```

**100+** tests over **real sockets, real HTTP requests, nothing mocked** — covering all
seven scenarios plus edge cases. CI runs on Python 3.10 and 3.13 via
[GitHub Actions](.github/workflows/tests.yml). See [`tests/README.md`](tests/README.md).

> A sanity check before a demo — **not** a substitute for the real `curl`/Wireshark
> evidence the jury grades.

---

## 🧯 Troubleshooting

<details>
<summary><b>Common symptoms & safe fixes (click to expand)</b></summary>

<br/>

| Symptom | Diagnose | Safe fix |
|---|---|---|
| **Port already in use** (`WinError 10048`) | `Get-NetTCPConnection -LocalPort 8080 -State Listen` shows the PID | Use another port: `python server.py 8081`. `start-local.ps1` reuses a busy port. Stop only the one PID if it's yours. |
| **`WinError 10013` on 8080** | Windows reserves some ranges | Pick another port: `python server.py 8085`, point the GUIs at it. |
| **Backend unavailable** ("NO SIGNAL") | `curl.exe http://127.0.0.1:8080/health` | Start/restart `server.py`. The GUIs never fake data. |
| **Dashboard refuses your address** | Not on the allowlist (open-proxy guard) | Launch with `RALLY_ALLOWED_SERVERS="<ip>:8080"`. |
| **Another computer can't reach the server** | Wrong IP or firewall | `ping <ip>` then `curl.exe http://<ip>:8080/health`. In a browser `localhost` means *that* machine — use the real IP. |
| **Checkout "could not reach payment server"** | Public site posts to `:8080` directly | Ensure `server.py` runs the current code (`/pay` route); restart if an older instance is up. |
| **bettercap won't run on Windows** | Needs Linux L2 access; WSL2 is NAT'd | Run the attacker as **Kali in VirtualBox (bridged)** or a Kali live USB. |

More in [`docs/multi-machine-guide.md`](docs/multi-machine-guide.md#troubleshooting).

</details>

---

## ⚙️ Configuration

Nothing machine-specific is committed — everything is passed at run time.

| Value | How it's set | Default |
|---|---|---|
| Backend port | `python server.py <port>` or `PORT=` env | `8080` |
| Dashboard backend address | `RALLY_RACE_CONTROL=host:port` | `127.0.0.1:8080` |
| Dashboard allowlist | `RALLY_ALLOWED_SERVERS="h:p,h:p"` | loopback + `192.168.100.10:8080` |
| Public mode | `RALLY_PUBLIC_MODE=1` + `RALLY_STATIC_DIR` + `RALLY_PORT` | off |

Full precedence table: [`docs/multi-machine-guide.md`](docs/multi-machine-guide.md#configuration-reference-precedence).

---

## ⚖️ Ethics & scope

<div align="center">

> 🛡️ **The MITM attacks are a defensive demonstration on our own isolated lab network only.**
> Spoofing ARP or DNS on a network you do not own is **illegal**. Everything here exists to
> show *why* plain HTTP is unsafe — and to name and justify the fix (**TLS / HTTPS + DNSSEC**).

See [`mitm/ethics-banner.md`](mitm/ethics-banner.md) — read aloud to the jury, for real.

</div>

---

<div align="center">

**🏍️ Rally Networks — Race-Control** · CS411 Computer Networks · Group 1

*Build the network · run the server · break it honestly · name the fix.*

</div>
