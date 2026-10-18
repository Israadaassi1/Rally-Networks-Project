# 🏍️ Rally Race-Control

### An HTTP server, a private network, and the attack that breaks it

A computer-networks course project (CS411). Build a private network, run an HTTP
"race-control" server for a desert motorcycle rally on it, then demonstrate a
man-in-the-middle attack that reveals why plain HTTP is insecure.

![Python](https://img.shields.io/badge/Python-3-blue)
![HTTP](https://img.shields.io/badge/Protocol-HTTP%2F1.1-orange)
![Networking](https://img.shields.io/badge/Topic-Computer%20Networks-teal)
![Status](https://img.shields.io/badge/Server-standard%20library%20only-success)
[![tests](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml/badge.svg)](https://github.com/Israadaassi1/Rally-Networks-Project/actions/workflows/tests.yml)

</div>

---

## 📖 Overview

**Rally Race-Control** simulates the central server of a desert motorcycle rally.
Motorcycles and race officials connect to a server that tracks riders, serves a live
leaderboard, and protects an officials-only admin area. The project is built and
graded in four cumulative tiers:

| Tier | Requirement |
|------|-------------|
| 🟥 **Fail** | Infrastructure (VirtualBox + VMs + network) not ready by the deadline |
| 🟩 **Pass** | Infrastructure ready **and** the HTTP server returns 5+ correct status codes |
| 🟦 **Good** | Pass, demonstrated on **3 physical machines** over a mobile hotspot |
| 🟪 **Prestigious** | Good, plus a simulated **man-in-the-middle (MITM) attack** on the server |

Each tier includes everything below it — you climb the ladder in order.

---

## 🗺️ Architecture

Three machines on one private network. Each VM has **two adapters**: NAT for internet
access, and an Internal Network (`intnet`) for machine-to-machine traffic.

```
          ┌──────────┐
          │ Internet │
          └────┬─────┘
               │ NAT (internet only, VMs isolated)
   ┌───────────┴────────────┐
   │                        │
┌──┴───────────────┐   ┌────┴──────────────┐   ┌───────────────────┐
│ Server           │   │ Client1           │   │ Client2           │
│ 192.168.100.10   │   │ 192.168.100.1xx   │   │ 192.168.100.1xx   │
│ (fixed)          │   │ (DHCP)            │   │ (DHCP)            │
│ runs server.py   │   │ curl / victim     │   │ curl / attacker   │
└────────┬─────────┘   └────────┬──────────┘   └─────────┬─────────┘
         │                      │                        │
         └──────────────────────┴────────────────────────┘
                     Internal Network (intnet)
                        192.168.100.0/24
```

| Machine | Role | Internal IP | Runs |
|---------|------|-------------|------|
| **Server** | Race-control HQ | `192.168.100.10` (fixed) | The HTTP server on port `8080` |
| **Client1** | A bike / race official | `192.168.100.1xx` (DHCP) | `curl` requests; later the victim |
| **Client2** | A bike / spectator | `192.168.100.1xx` (DHCP) | `curl` requests; later the attacker |

---

## 📂 Repository structure

```
Rally-Networks-Project/
├── server.py           # the GRADED race-control HTTP server (std-lib only, never touch for the demo UI)
├── test_all.sh         # client test harness — runs every scenario, prints a table
├── infra/              # VM/network setup: netplan, DHCP, adapter checklist
├── mitm/               # the MITM attack kit: runbook, ethics banner, capture bridge
├── dashboard/          # themed live UI — a presentation layer, not graded evidence
├── docs/               # ping matrix, screenshot checklist, slides, demo script, jury Q&A, fallback plan
├── tests/              # automated unit/integration tests (std-lib unittest, no pip install)
└── README.md           # this file
```

### Running the automated tests

```bash
python -m unittest discover -s tests
```

Real sockets, real HTTP requests, nothing mocked — see
[`tests/README.md`](tests/README.md) for what's covered. This is a sanity
check before every demo run, not a substitute for the real `curl`/
Wireshark evidence the jury actually grades.

---

## 🏁 Grade tiers → the exact artifacts that prove them

| Tier | Proven by |
|---|---|
| **Fail → Pass gate** | `infra/adapter-checklist.md` fully checked, `docs/ping-matrix.md` all green. Nothing else matters until this is true. |
| 🟩 **Pass** | `server.py` running, `./test_all.sh` showing all 7 status codes landing correctly. Screenshots: `docs/screenshot-checklist.md` → PASS section. |
| 🟦 **Good** | Same server, same test, run from a **physical** client laptop against a **physical** server laptop over a phone hotspot — not VMs. Evidence: `docs/ping-matrix.md` filled in with real hotspot IPs, `docs/screenshot-checklist.md` → GOOD section. |
| 🟪 **Prestigious** | Good, plus the live MITM attack: `mitm/attack-runbook.md` executed end-to-end, Wireshark's Follow-HTTP-Stream showing the real plaintext login, `docs/screenshot-checklist.md` → PRESTIGIOUS section. The themed `dashboard/` MITM Theatre can dramatize this for the jury, but the curl/Wireshark capture is the actual evidence. |
| **Presentation** | `docs/slide-outline.md` (6 slides), `docs/demo-runbook.md` (the 20-minute script), `docs/jury-questions.md` (prepared answers), `docs/fallback-plan.md` (recorded backup + snapshots). |

## ✅ Setup order (don't skip ahead)

For the detailed, checkbox-by-checkbox version of the sequence below —
exact commands, exit checks per phase, a suggested schedule against the
Friday gate — see [`ROADMAP.md`](ROADMAP.md).

1. **Infrastructure first.** Build the three VMs, wire both adapters per
   `infra/adapter-checklist.md`, set up DHCP (`infra/dhcp-setup.txt`), pin
   the server's address (`infra/60-intnet.yaml`). Fill in
   `docs/ping-matrix.md` until every cell is green. **This is the Friday
   gate — nothing below is worth anything until this passes.**
2. **The server.** Run `server.py`, verify with `./test_all.sh` from a
   client VM.
3. **Go physical.** Repeat step 2 on three real laptops over a phone
   hotspot for the GOOD tier.
4. **The attack.** Follow `mitm/attack-runbook.md` for PRESTIGIOUS.
5. **The showcase (optional, never required).** Run `dashboard/` for the
   live presentation layer — see `dashboard/README.md`.
6. **The presentation.** Build the deck from `docs/slide-outline.md` and
   rehearse with `docs/demo-runbook.md`.

---

## 🚀 Quick start

### 1. Run the server

On the server machine (Python 3 is pre-installed on Ubuntu):

```bash
python3 server.py
# Race-control listening on http://0.0.0.0:8080
```

The server binds to `0.0.0.0`, so it listens on all interfaces and any machine on the
network can reach it.

### 2. Open the firewall (if active)

```bash
sudo ufw allow 8080/tcp     # only needed if ufw is enabled
```

### 3. Test from a client

```bash
# make the script executable once
chmod +x test_all.sh

# run all scenarios against the server (pass its IP)
./test_all.sh 192.168.100.10
```

Or hit a single endpoint by hand with `curl -i` (the `-i` shows the status line):

```bash
curl -i http://192.168.100.10:8080/riders/7
```

---

## 🌐 API reference

| Method | Path | Description | Possible status codes |
|--------|------|-------------|------------------------|
| `GET` | `/health` | Liveness check | `200`, `405` |
| `GET` | `/leaderboard` | All riders, sorted by distance | `200` |
| `GET` | `/riders/<id>` | Look up one rider | `200`, `404` |
| `POST` | `/riders/<id>/telemetry` | A bike submits a position update | `200`, `400`, `404` |
| `POST` | `/login` | Official or rider authenticates | `200`, `400`, `401` |
| `GET` | `/admin` | Officials-only control panel | `200`, `401`, `403` |
| `GET` | `/crash` | Deliberately throws (demonstrates `500`) | `500` |

### Test accounts

| Username | Password | Role | Token |
|----------|----------|------|-------|
| `official` | `rally2026` | `admin` | `token-official` |
| `rider7` | `bike7` | `rider` | `token-rider7` |

> ⚠️ Credentials are intentionally sent over **plain HTTP** — this is what the MITM
> demo captures. See the Security section.

---

## ✅ The required HTTP scenarios

The server produces **seven** distinct status codes (only five are required).
Every command below is tested and returns the code in its comment.

```bash
SRV=http://192.168.100.10:8080

# 200 OK — rider exists
curl -i $SRV/riders/7

# 404 Not Found — no such rider
curl -i $SRV/riders/999

# 400 Bad Request — malformed JSON body
curl -i -X POST --data 'oops' $SRV/login

# 401 Unauthorized — wrong credentials (send the content-type header)
curl -i -H "Content-Type: application/json" -X POST \
     --data '{"username":"official","password":"wrong"}' $SRV/login

# 401 Unauthorized — no token on a protected route
curl -i $SRV/admin

# 403 Forbidden — logged in, but not an official
curl -i -H "Authorization: Bearer token-rider7" $SRV/admin

# 405 Method Not Allowed — wrong verb on a real route
curl -i -X DELETE $SRV/health

# 500 Internal Server Error — deliberate crash
curl -i $SRV/crash
```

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

> **A note on other verbs** — `DELETE`/`PUT` on a *real* route return `405`
> (method not allowed); on an unknown path they return `404`, same as a `GET`
> would. Verbs the server never implements (e.g. `OPTIONS`, `HEAD`) fall through
> to Python's `BaseHTTPRequestHandler` default of **`501 Not Implemented`**. That
> is expected stdlib behaviour and sits outside the seven status codes demonstrated
> above.

---

## 🔧 Building the infrastructure

The full build is done inside VirtualBox on one host laptop, then (for the Good tier)
on three physical laptops over a phone hotspot.

<details>
<summary><b>Step-by-step: the three VMs (click to expand)</b></summary>

1. **Create the VMs** — a `Server` (Ubuntu Server, 2 GB RAM, 20 GB disk) and a
   `Client1` (Ubuntu Desktop, 4 GB RAM, 25 GB disk). Clone `Client2` from `Client1`.
2. **Two adapters per VM** — Adapter 1 = NAT; Adapter 2 = Internal Network named
   `intnet` (exact spelling on all three).
3. **Enable DHCP** for `intnet` on the host (PowerShell):
   ```powershell
   & "C:\Program Files\Oracle\VirtualBox\VBoxManage.exe" dhcpserver add `
     --network=intnet --server-ip=192.168.100.1 --netmask=255.255.255.0 `
     --lower-ip=192.168.100.101 --upper-ip=192.168.100.200 --enable
   ```
4. **Give Client2 a new identity** after cloning (new hostname + machine-id), and
   generate a new MAC during the clone.
5. **Fix the server's address** via netplan so it is always `192.168.100.10`:
   ```yaml
   # /etc/netplan/60-intnet.yaml
   network:
     version: 2
     ethernets:
       enp0s8:
         dhcp4: false
         addresses: [192.168.100.10/24]
   ```
6. **Verify** — every VM reaches the internet (`ping -c 4 google.com`) and all three
   ping each other over `intnet`.

</details>

### The ping matrix (proof of infrastructure)

| from ↓ / to → | Server (.10) | Client1 | Client2 |
|---------------|:------------:|:-------:|:-------:|
| **Server**    | —            | ✅       | ✅       |
| **Client1**   | ✅            | —       | ✅       |
| **Client2**   | ✅            | ✅       | —       |

---

## 🔐 Security demonstration (MITM)

> ⚠️ **Ethics & scope.** This attack is run **only** on our own isolated network,
> against our own machines, as a controlled demonstration. ARP spoofing against
> networks or people you do not own is illegal. The purpose is defensive — to show
> the weakness and justify the fix.

The attacker (Client2) uses **ARP spoofing** to place itself between the victim
(Client1) and the server, enables **IP forwarding** so the victim notices nothing,
and captures traffic in Wireshark.

```
BEFORE:   Victim ───────────────► Server
AFTER:    Victim ──► Attacker ──► Server     (ARP spoofed, IP-forwarded)
```

Because the login travels as **plain HTTP**, the captured `POST /login` reveals the
username and password in readable text:

```
POST /login HTTP/1.1
Host: 192.168.100.10:8080

{"username":"official","password":"rally2026"}    ← stolen in plaintext
```

### The fix

**HTTPS (HTTP over TLS)** defeats this attack. The attacker can still sit in the
middle, but the body is encrypted, so the captured login is unreadable ciphertext.
TLS also authenticates the server, so the spoof would trigger a certificate warning.

**The project demonstrates the vulnerability and names the cure.**

---

## 🛠️ Tech stack

- **Language:** Python 3 (standard library only — no `pip install`)
- **Server:** `http.server.ThreadingHTTPServer`
- **Virtualization:** Oracle VirtualBox + Ubuntu Server / Ubuntu Desktop
- **Client testing:** `curl`, Bash
- **Security tools:** `bettercap` / `ettercap`, Wireshark

Choosing the standard library is deliberate: it needs no installation on the VMs, and
emitting each status code by hand (`self.send_response(code)`) shows the HTTP mechanics
directly rather than hiding them behind a framework.

---
