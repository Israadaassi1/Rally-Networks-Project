<div align="center">

<img src="docs/readme/hero.webp" alt="Rally Networks. A rally rider on bike number 07 crosses the dunes at sunset. Build it, run it, break it, fix it." width="100%" />

<br/><br/>

**A private network, a real HTTP race-control server for a Tunisian desert rally,<br/>and the attack that proves why plain HTTP is not safe.**

[![tests](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml/badge.svg)](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml)
![Python 3.10+](https://img.shields.io/badge/python-3.10%2B-6E1423?labelColor=0B0A0C&logo=python&logoColor=E6B450)
![No dependencies](https://img.shields.io/badge/backend-standard%20library%20only-6E1423?labelColor=0B0A0C)
![CS411](https://img.shields.io/badge/course-CS411%20Computer%20Networks-6E1423?labelColor=0B0A0C)

[Scope](#scope) · [Quick start](#quick-start) · [Network](#the-network) · [Components](#the-components) · [Seven codes](#the-seven-status-codes) · [Attack](#the-attack-and-the-fix) · [Workflow](#the-workflow) · [API](#api-reference) · [Team](#team)

</div>

## What this is

Riders and officials connect to a central **race-control server**. It tracks riders, serves a live leaderboard and guards an officials-only area. The project makes one argument in four moves:

1. **Build** a private network of three machines.
2. **Run** a real HTTP server on it, written with nothing but the Python standard library.
3. **Break** it: a machine on the same network reads an official's password straight off the wire.
4. **Fix** it: name TLS as the cure, and show the same login turned into ciphertext.

## Scope

<img src="docs/readme/tiers.svg" alt="Four cumulative grade tiers drawn as rising steps. Fail: no infrastructure by the deadline. Pass: network up and five or more correct status codes. Good: the same demo on three physical laptops. Prestigious: a live MITM attack with a real capture." width="100%" />

| | What | Where |
|---|---|---|
| **Graded** | The private network, the HTTP server, the seven status codes, the physical-machine demo, the ARP attack | [`infra/`](infra), [`server.py`](server.py), [`test_all.sh`](test_all.sh), [`mitm/`](mitm) |
| **Supporting** | Live dashboard, public results site, slide decks, intro video, DNS-spoofing extra | [`dashboard/`](dashboard), [`public-site/`](public-site), [`showcase/`](showcase), [`web/`](web), [`intro/`](intro) |
| **Out of scope** | A database, real payments, production deployment, attacks on any network we do not own | |

| Tier | Proven by |
|---|---|
| **Pass** | `./test_all.sh <server-ip>` ends in `RESULT: PASS` |
| **Good** | The same run from physical laptops, with the [ping matrix](docs/ping-matrix.md) filled in |
| **Prestigious** | Wireshark's *Follow HTTP Stream* showing the intercepted login, per the [attack runbook](mitm/attack-runbook.md) |

> [!NOTE]
> **The honesty rule.** Anything that looks like a live capture is either real or labelled as a scripted visualization. The proof is always the `curl` output and the Wireshark capture, never the interface.

## Quick start

You need Python 3.10 or newer and a browser. There is nothing to install.

```powershell
git clone https://github.com/Israadaassi1/Rally-Networks-Project.git
cd Rally-Networks-Project
.\start-local.ps1
```

| Service | Open |
|---|---|
| Backend API | `http://127.0.0.1:8080` |
| Dashboard (GUI 1) | `http://127.0.0.1:9090` |
| Public site (GUI 2) | `http://127.0.0.1:8090` |

The script reuses a port that is already busy, and `Ctrl+C` stops only what it started.

<details>
<summary><b>Start each service by hand, or use Linux / macOS</b></summary>

<br/>

```powershell
# Terminal 1: the backend, always first
python server.py

# Terminal 2: the dashboard
python dashboard/server.py

# Terminal 3: the public site (same server, public mode)
$env:RALLY_PORT="8090"; $env:RALLY_STATIC_DIR="public-site"; $env:RALLY_PUBLIC_MODE="1"
python dashboard/server.py
```

```bash
# Linux / macOS / WSL
python3 server.py
python3 dashboard/server.py
RALLY_PORT=8090 RALLY_STATIC_DIR=public-site RALLY_PUBLIC_MODE=1 python3 dashboard/server.py
```

Check it with `curl http://127.0.0.1:8080/health`, which returns `{"status": "up", "service": "race-control"}`.

For several laptops or the VirtualBox lab, follow the [multi-machine guide](docs/multi-machine-guide.md).

</details>

## The network

<img src="docs/readme/network-3d.webp" alt="Animated 3D scale model of the lab. Three rally camps on a dune: the HQ server at 192.168.100.10 port 8080, Client1 who becomes the victim, and Client2 who becomes the attacker, joined by the private network intnet, 192.168.100.0/24." width="100%" />

Three machines share one private network. Each has two adapters: **NAT** for the internet and **`intnet`** for race traffic.

| Machine | Address on `intnet` | Role |
|---|---|---|
| **HQ** | `192.168.100.10`, fixed by [netplan](infra/60-intnet.yaml) | Runs `server.py` on port 8080 |
| **Client1** | DHCP, `.101` to `.200` | A rider or official, later the victim |
| **Client2** | DHCP, `.101` to `.200` | A spectator, later the attacker |

Setup files: [DHCP](infra/dhcp-setup.txt) · [adapter checklist](infra/adapter-checklist.md) · [ping matrix](docs/ping-matrix.md)

## The components

<img src="docs/readme/components.svg" alt="Isometric diagram. The browser talks to the dashboard on port 9090 and the public site on port 8090. Both proxy allowed calls to the backend server.py on port 8080. The public site checkout also sends plaintext payment data straight to port 8080." width="100%" />

One backend holds the data. Everything else is a client of it.

| Component | Port | What it does |
|---|:---:|---|
| **Backend**, [`server.py`](server.py) | 8080 | The HTTP API. The only piece that is graded as a server, and the one the attack targets. |
| **Dashboard**, [`dashboard/`](dashboard) | 9090 | A 14-slide live keynote. Fires real requests and shows the real answers. |
| **Public site**, [`public-site/`](public-site) | 8090 | The fan-facing results page, with a demo ticket checkout. The victim's view. |
| **MITM kit**, [`mitm/`](mitm) | | Runbooks, plus a bridge that forwards genuine captures to the dashboard. |
| **Decks**, [`showcase/`](showcase) and [`web/`](web) | 9191 / 3000 | Optional presentation material. |

<table>
<tr>
<td width="50%"><img src="docs/readme/console.webp" alt="Screenshot of the dashboard console after RUN ALL, listing real responses 200, 500, 405, 403, 401, 400 and 404 with their latency." /></td>
<td width="50%"><img src="docs/readme/public-site.webp" alt="Screenshot of the public site, The Sahara Rally 2026, showing three riders and L. Trabelsi leading on 205 km." /></td>
</tr>
<tr>
<td align="center"><b>Dashboard console</b> after RUN ALL</td>
<td align="center"><b>Public site</b> reading the live leaderboard</td>
</tr>
</table>

**How a page gets its data.** The front-end servers are not open proxies. They forward a fixed set of calls, and only to approved addresses.

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#0B0A0C","primaryColor":"#6E1423","primaryTextColor":"#F4EFE7","primaryBorderColor":"#E6B450","lineColor":"#C19A6B","actorBkg":"#6E1423","actorTextColor":"#F4EFE7","actorBorder":"#E6B450","actorLineColor":"#C19A6B","signalColor":"#C19A6B","signalTextColor":"#A8763E","noteBkgColor":"#E6B450","noteTextColor":"#0B0A0C","noteBorderColor":"#B07D28"}}}%%
sequenceDiagram
    participant U as Browser
    participant F as Front-end server
    participant B as Backend :8080
    U->>F: GET /api/leaderboard
    Note over F: Is this call allowed?<br/>Is this address approved?
    F->>B: GET /leaderboard
    B-->>F: 200 and JSON
    F-->>U: live standings
```

## The seven status codes

<img src="docs/readme/codes.svg" alt="Timing tower of the seven graded codes. 200 OK: rider found. 400 Bad Request: broken JSON. 401 Unauthorized: no token. 403 Forbidden: known but not allowed. 404 Not Found: no such rider. 405 Method Not Allowed: wrong verb on a real route. 500 Server Error: deliberate crash." width="100%" />

Fire them all from any machine on the network:

```bash
./test_all.sh 192.168.100.10
```

**401 or 403?** They answer different questions. `401` means *I don't know who you are*. `403` means *I know you, and you still can't come in*.

```mermaid
%%{init: {"theme":"base","themeVariables":{"lineColor":"#C19A6B","edgeLabelBackground":"#E3C48E","tertiaryTextColor":"#0B0A0C"}}}%%
flowchart LR
    R(["GET /admin"]) --> T{"Valid token?"}
    T -->|no| A["401<br/>Who are you?"]
    T -->|yes| O{"Official?"}
    O -->|no| F["403<br/>Not you"]
    O -->|yes| K["200<br/>Welcome"]
    classDef q fill:#6E1423,stroke:#E6B450,color:#F4EFE7
    classDef no fill:#3A0A12,stroke:#FF4A3D,color:#F4EFE7
    classDef ok fill:#0F3D2A,stroke:#2FD08A,color:#F4EFE7
    class R,T,O q
    class A,F no
    class K ok
```

## The attack and the fix

> [!WARNING]
> These attacks run only on our own isolated lab, against our own machines. Spoofing a network you do not own is illegal. Read the [ethics banner](mitm/ethics-banner.md) first.

<img src="docs/readme/attack.svg" alt="Scripted visualization in three lanes. Before: the login goes straight from the victim to HQ. During: ARP spoofing routes it through the attacker, who reads the username and password. The fix: with TLS the attacker still relays the traffic but sees only encrypted data." width="100%" />

**Why it works, link by link:**

1. ARP has no authentication, so the attacker's lie about who owns the address is believed.
2. IP forwarding keeps the victim online, so nothing looks wrong.
3. HTTP is plaintext, so the login is simply there to read.

**Why TLS fixes it:** the attacker can still sit in the middle, but the body is encrypted, and impersonating HQ now triggers a certificate warning.

### The evidence

These are real Wireshark captures, taken on one machine's loopback adapter. They prove what plain HTTP exposes and what TLS hides. The interception itself is demonstrated live.

| Plain HTTP: the login is readable | HTTPS: the same login is not |
|:---:|:---:|
| <img src="dashboard/assets/evidence/13-follow-http-stream.png" alt="Wireshark Follow HTTP Stream window showing POST /login with the username official and password rally2026 in clear text" width="400" /> | <img src="dashboard/assets/evidence/15-https-ciphertext.png" alt="Wireshark capture of the same login over TLS, showing only encrypted application data" width="400" /> |

<details>
<summary><b>Optional second attack: DNS spoofing</b></summary>

<br/>

A client that uses the name `race.hq.lab` can be sent to the wrong machine by a forged DNS answer. The graded path uses IP addresses only, so this is an extra. See the [decision note](docs/dns-spoofing-decision.md) and the [runbook](mitm/dns-spoof-runbook.md).

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#0B0A0C","actorBkg":"#6E1423","actorTextColor":"#F4EFE7","actorBorder":"#E6B450","actorLineColor":"#C19A6B","signalColor":"#C19A6B","signalTextColor":"#A8763E","noteBkgColor":"#E10600","noteTextColor":"#FFFFFF","noteBorderColor":"#6E1423"}}}%%
sequenceDiagram
    participant V as Victim
    participant A as Attacker
    participant S as Real HQ
    V->>A: Who is race.hq.lab?
    A-->>V: I am (forged answer)
    V->>A: POST /login
    Note over A: reads the login
    A->>S: may relay it onward
```

</details>

<details>
<summary><b>Attacker commands (Linux, isolated lab only)</b></summary>

<br/>

| Command | What it does |
|---|---|
| `bash scripts/start-attacker.sh arp <victim-ip>` | IP forwarding and ARP spoofing with bettercap |
| `bash scripts/start-attacker.sh dns <victim-ip>` | The same, plus DNS spoofing |
| `bash scripts/stop-attacker.sh` | Stops bettercap and turns forwarding off |
| `powershell -File scripts/capture-local-evidence.ps1` | Windows: regenerates the HTTP and TLS traffic for the captures above |

`mitm/capture_bridge.py` watches the attacker's log and forwards real captures to the dashboard. With no capture, the panel stays empty.

</details>

## The workflow

Seven build phases, drawn as a rally across Tunisia. The towns are real and the route is invented.

<img src="docs/readme/route.svg" alt="Map of Tunisia with an animated rally route. 0 Tunis: set up. 1 Kairouan: build the VMs. 2 Gafsa: the gate, ping matrix all green. 3 Tozeur: the server and seven status codes. 4 Douz: go physical on three laptops. 5 Ksar Ghilane: the attack. 6 Djerba: lock it down." width="100%" />

The full checklist is in the [roadmap](ROADMAP.md), and the long-form notes are in the [build guide](BUILD-GUIDE.md).

**Explore the route.** Drag, zoom, and click a marker:

```geojson
{"type":"FeatureCollection","features":[
{"type":"Feature","properties":{"stroke":"#E10600","stroke-width":4,"name":"Rally route (invented)"},"geometry":{"type":"LineString","coordinates":[[10.18,36.80],[10.10,35.68],[8.78,34.42],[8.13,33.92],[9.02,33.46],[9.64,32.99],[10.86,33.85]]}},
{"type":"Feature","properties":{"marker-color":"#6E1423","name":"0 Tunis","phase":"Set up"},"geometry":{"type":"Point","coordinates":[10.18,36.80]}},
{"type":"Feature","properties":{"marker-color":"#6E1423","name":"1 Kairouan","phase":"Build the VMs"},"geometry":{"type":"Point","coordinates":[10.10,35.68]}},
{"type":"Feature","properties":{"marker-color":"#6E1423","name":"2 Gafsa","phase":"The gate: ping matrix"},"geometry":{"type":"Point","coordinates":[8.78,34.42]}},
{"type":"Feature","properties":{"marker-color":"#6E1423","name":"3 Tozeur","phase":"The server"},"geometry":{"type":"Point","coordinates":[8.13,33.92]}},
{"type":"Feature","properties":{"marker-color":"#6E1423","name":"4 Douz","phase":"Go physical"},"geometry":{"type":"Point","coordinates":[9.02,33.46]}},
{"type":"Feature","properties":{"marker-color":"#E10600","name":"5 Ksar Ghilane","phase":"The attack"},"geometry":{"type":"Point","coordinates":[9.64,32.99]}},
{"type":"Feature","properties":{"marker-color":"#E6B450","name":"6 Djerba","phase":"Lock it down"},"geometry":{"type":"Point","coordinates":[10.86,33.85]}}
]}
```

## Run the demo

1. Start everything with `.\start-local.ps1` and open the dashboard.
2. Press `→` until slide 4, the **Race-Control Console**, and click **RUN ALL**. All seven codes land.
3. On the public site, submit the checkout empty to see validation, then use the test card `4242 4242 4242 4242`.
4. In Wireshark, filter `http and tcp.port == 8080`, send a login, and follow the HTTP stream.
5. In the isolated lab, follow the [ARP runbook](mitm/attack-runbook.md) for the live interception.

The timed version is in the [demo runbook](docs/demo-runbook.md), with a [fallback plan](docs/fallback-plan.md) and [jury questions](docs/jury-questions.md).

## API reference

| Method | Path | What it does | Codes |
|:---|:---|:---|:---|
| `GET` | `/` | Lists the endpoints | `200` |
| `GET` | `/health` | Liveness check | `200` |
| `GET` | `/leaderboard` | All riders, furthest first | `200` |
| `GET` | `/riders/<id>` | One rider | `200` `400` `404` |
| `QUERY` | `/riders` | Filters riders with a JSON body, read-only | `200` `400` `415` |
| `POST` | `/riders/<id>/telemetry` | A bike reports its distance | `200` `400` `404` |
| `POST` | `/login` | Returns a token | `200` `400` `401` |
| `POST` | `/pay` | Mock ticket checkout: no charge, nothing stored | `200` `400` `422` |
| `GET` | `/admin` | Officials only | `200` `401` `403` |
| `POST` | `/admin/seed-demo` | Officials only: loads fictional demo riders | `200` `401` `403` |
| `GET` | `/crash` | Fails on purpose | `500` |

`DELETE` or `PUT` returns `405` on a real route and `404` on an unknown one.

<details>
<summary><b>Demo accounts</b></summary>

<br/>

| Username | Password | Role | Token |
|---|---|---|---|
| `official` | `rally2026` | admin | `token-official` |
| `rider7` | `bike7` | rider | `token-rider7` |

These travel over plain HTTP on purpose, because that is what the attack captures. Never enter a real password or card.

</details>

<details>
<summary><b>Configuration</b></summary>

<br/>

| Setting | How to set it | Default |
|---|---|---|
| Backend port | `python server.py <port>` or `PORT` | `8080` |
| Backend address for the GUIs | `RALLY_RACE_CONTROL=host:port` | `127.0.0.1:8080` |
| Extra approved backends | `RALLY_ALLOWED_SERVERS="host:port,host:port"` | loopback and `192.168.100.10:8080` |
| GUI port | `RALLY_PORT` | `9090` |
| Static folder | `RALLY_STATIC_DIR` | `dashboard/` |
| Public mode | `RALLY_PUBLIC_MODE=1` | off |

</details>

<details>
<summary><b>Troubleshooting</b></summary>

<br/>

| Symptom | Fix |
|---|---|
| Port in use, or `WinError 10013` / `10048` | Run `python server.py 8085`, then start the dashboard with `RALLY_RACE_CONTROL=127.0.0.1:8085` |
| Dashboard says **NO SIGNAL** | Start `server.py`, then check `/health` |
| Dashboard refuses your address | Add it to `RALLY_ALLOWED_SERVERS` |
| Another laptop can't connect | Use the server's real IP, not `localhost`, and check the firewall |
| Checkout can't reach the payment server | The checkout always posts to port 8080, so the backend must run there |
| bettercap won't run on Windows | Use Kali in VirtualBox with a bridged adapter, or a live USB |

More in the [multi-machine guide](docs/multi-machine-guide.md#troubleshooting).

</details>

## Tests

```bash
python -m unittest discover -s tests
```

The 112 Python tests use real sockets and real HTTP requests. [GitHub Actions](.github/workflows/tests.yml) runs them on Python 3.10 and 3.13 for every push. Details are in [`tests/`](tests).

## Repository map

```text
server.py          the graded backend
test_all.sh        fires every status code from any client
start-local.ps1    starts all three services on one machine
infra/             netplan, DHCP and adapter setup
mitm/              attack runbooks, ethics banner, capture bridge
scripts/           attacker start/stop, evidence capture
tests/             the automated test suite
dashboard/         GUI 1, the live keynote
public-site/       GUI 2, the results site and demo checkout
docs/              guides, runbooks, jury questions, decisions
showcase/  web/  intro/   optional decks and intro video
```

## Team

| Member | Owns |
|---|---|
| **Israa Daassi** | Infrastructure and networking |
| **Maether Guennichi** | HTTP server and code review |
| **Hiba Allah Msallem** | Attack operator |
| **Ahmed Said** | Capture, evidence and presentation |

<br/>

<div align="center">

<a href="docs/readme/rally-bike.stl"><img src="docs/readme/bike-3d.webp" alt="The rally bike and rider turning on a bordeaux display stand" width="460" /></a>

**[Open the bike in 3D](docs/readme/rally-bike.stl)** and spin it yourself in GitHub's model viewer.

Rally Networks · CS411 Computer Networks · Group 1

</div>
