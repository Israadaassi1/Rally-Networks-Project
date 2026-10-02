# 🏍️ Rally Race-Control

### An HTTP server, a private network, and the attack that breaks it

A computer-networks course project (CS411). Build a private network, run an HTTP
"race-control" server for a desert motorcycle rally on it, then demonstrate a
man-in-the-middle attack that reveals why plain HTTP is insecure.

![Python](https://img.shields.io/badge/Python-3-blue)
![HTTP](https://img.shields.io/badge/Protocol-HTTP%2F1.1-orange)
![Networking](https://img.shields.io/badge/Topic-Computer%20Networks-teal)
![Status](https://img.shields.io/badge/Server-standard%20library%20only-success)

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
├── server.py        # the race-control HTTP server (standard library only)
├── test_all.sh      # client test harness — runs every scenario, prints a table
└── README.md        # this file
```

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
