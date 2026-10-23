# Multi-machine setup & run guide

The one getting-started doc. Three deployment modes; pick the one you're in.
All of them run the same two programs — the graded server (`server.py`, port
8080) and the optional dashboard (`dashboard/server.py`, port 9090) — with no
source edits. Addresses are passed in, never hardcoded.

> **Prereqs (every machine):** Python 3 (3.10+). The dashboard and server are
> standard-library only — no `pip install`. The smoke test needs `bash` + `curl`
> (built in on Linux/macOS; on Windows use **Git Bash** or **WSL**). Browser
> for the dashboard. Security tools (`bettercap`/Wireshark) only on the attacker
> machine, only for the MITM tier.

---

## Mode A — Single machine (fastest; for development & a backup demo)

Everything on one laptop. The browser, dashboard, server, and clients are all
local.

> **Fastest path (Windows):** from the repo root, `.\start-local.ps1` starts the
> backend (`:8080`), the dashboard GUI 1 (`:9090`) and the public site GUI 2
> (`:8090`) together, with safe port handling. The manual steps below are the
> same thing by hand. See the root `README.md` → *Running the application*.

```bash
# terminal 1 — the graded server
python server.py                      # -> http://0.0.0.0:8080

# terminal 2 — the dashboard GUI 1 (optional)
python dashboard/server.py            # -> http://0.0.0.0:9090

# terminal 3 — the public site GUI 2 (optional; same server, public mode)
#   PowerShell: $env:RALLY_PORT="8090"; $env:RALLY_STATIC_DIR="public-site"; $env:RALLY_PUBLIC_MODE="1"
#   then: python dashboard/server.py  -> http://0.0.0.0:8090
```

- Open `http://localhost:9090`. The HQ SERVER box defaults to the **local**
  backend `127.0.0.1:8080`, so single-machine connects with nothing to type.
  For multi-machine, launch the dashboard with
  `RALLY_RACE_CONTROL=192.168.100.10:8080 python dashboard/server.py` (or just
  type the address into the HQ SERVER box — the lab address is always allowed).
- Smoke test: `./test_all.sh 127.0.0.1` → expect `RESULT: PASS`, exit 0.

That's the whole of Mode A. Verified on this repo (see
`docs/implementation-report.md`).

---

## Mode B — Multiple physical laptops (the GOOD-tier demo)

| Laptop | Role | Runs |
|---|---|---|
| **A** | Server (HQ) | `python server.py` |
| **B** | Client 1 (victim) | `./test_all.sh <A_IP>`, browser/dashboard |
| **C** | Client 2 (attacker role, authorized) | `./test_all.sh <A_IP>`, MITM tooling |

Dashboard can live on whichever laptop faces the projector. No fourth machine:
the attacker is a role on C.

### 1. Server laptop (A): find your reachable IP and start the server

```bash
# Linux / WSL / macOS
ip -4 addr show            # look for the hotspot/LAN interface, e.g. 10.42.0.5
# (macOS also: ipconfig getifaddr en0)
python server.py
```

```powershell
# Windows PowerShell
ipconfig                   # use the IPv4 of the Wi-Fi/hotspot adapter
python server.py
```

Note A's IP — call it `A_IP`. The server binds `0.0.0.0`, so it listens on all
interfaces already.

### 2. Open the port if a firewall is on (scoped — do NOT disable the firewall)

```bash
# Linux (ufw), only if ufw is active:
sudo ufw allow from <lab-subnet> to any port 8080 proto tcp     # e.g. 10.42.0.0/24
# remove afterwards:
sudo ufw delete allow from <lab-subnet> to any port 8080 proto tcp
```

```powershell
# Windows: allow 8080 inbound for the PRIVATE profile only, then remove after.
New-NetFirewallRule -DisplayName "Rally 8080" -Direction Inbound -Protocol TCP `
  -LocalPort 8080 -Profile Private -Action Allow
# remove afterwards:
Remove-NetFirewallRule -DisplayName "Rally 8080"
```

### 3. Client laptops (B, C): confirm connectivity, then test

```bash
ping <A_IP>                      # ICMP reachable?
curl -i http://<A_IP>:8080/health   # HTTP reachable? expect 200 + {"status":"up"}
./test_all.sh <A_IP>             # full smoke test; expect RESULT: PASS, exit 0
```

If `ping` works but `curl` doesn't → firewall or the server isn't running.
If neither works → you're not on the same reachable network (see hotspot note).

### 4. Dashboard across laptops

Run `dashboard/server.py` on whichever laptop you like, then point it at A:

```bash
# IMPORTANT: the dashboard only proxies to ALLOWED upstreams. Opt A's address in:
RALLY_ALLOWED_SERVERS="<A_IP>:8080" python dashboard/server.py
```

Open `http://<dashboard-laptop-ip>:9090`, set the HQ SERVER box to
`<A_IP>:8080`. Without the allowlist entry the dashboard refuses the address
(by design — it is not an open proxy).

> **`localhost` is not the server.** In a browser on laptop B, `localhost`
> means *laptop B*, never laptop A. Always use `A_IP` for the server.

### 5. Hotspot client isolation (read before you rely on a phone)

Many phone hotspots enable **AP/client isolation**: every device reaches the
internet but **not each other** — so `ping <A_IP>` from B fails even though
both show "connected". Test step 3 *before* the demo. If isolated, fall back to:

- a cheap **travel router** (all three laptops join it; isolation off), or
- a wired **Ethernet switch**, or
- a **laptop-hosted hotspot** (often allows peer traffic where phones don't).

### 6. Shut down cleanly

`Ctrl-C` each `python ...` process. Remove any firewall rule you added (step 2).

---

## Mode C — VirtualBox internal-network lab

This is a **different environment** from Mode B — do not mix them. It uses
VirtualBox's `intnet`, which only connects VMs **on the same host**; it does
not reach other physical laptops.

### Network model (why `intnet`, not bridged/host-only)

- **NAT** (Adapter 1): outbound internet for each VM, VMs isolated from each
  other. Used only to `apt install` tools.
- **Internal network `intnet`** (Adapter 2): VM-to-VM traffic on an isolated
  segment the host doesn't route anywhere. **This is what we use** — a
  self-contained lab where an ARP-spoof demo can't leak onto any real network.
- **Host-only**: VMs + the host, still isolated from the LAN. Not needed here.
- **Bridged**: VMs appear on the real physical LAN. **Do not use for the
  interception demo** — it would put spoofed ARP on a network we don't own.

An isolated `intnet` is the correct and sufficient choice for the attack.

### Setup (matches the files in `infra/`)

1. Two adapters per VM: Adapter 1 = NAT, Adapter 2 = Internal Network named
   exactly `intnet` on all three VMs (`infra/adapter-checklist.md`).
2. DHCP for `intnet`, served by VirtualBox on the host — commands in
   `infra/dhcp-setup.txt` (pool `.101–.200`).
3. Server VM gets a static `.10` via netplan — `infra/60-intnet.yaml`
   (`sudo netplan apply`), outside the DHCP pool so there's no lease clash.
4. Verify: every VM reaches the internet (`ping -c4 google.com` via NAT) and
   all three ping each other over `intnet`. Record in `docs/ping-matrix.md`.

Then run exactly as Mode A/B inside the VMs: `python3 server.py` on the server
VM, `./test_all.sh 192.168.100.10` from a client VM.

### Topology

```mermaid
graph TD
    NET[Internet]
    subgraph host[VirtualBox host laptop]
      subgraph intnet["intnet 192.168.100.0/24 (isolated)"]
        S["Server VM .10 (static)\nserver.py :8080"]
        C1["Client1 VM .1xx (DHCP)\nvictim — curl"]
        C2["Client2 VM .1xx (DHCP)\nattacker — bettercap + capture_bridge"]
      end
    end
    NET -. NAT, internet only .- S
    NET -. NAT, internet only .- C1
    NET -. NAT, internet only .- C2
    C1 ---|intnet| S
    C2 ---|intnet| S
    C2 -. ARP spoof .-> C1
```

---

## Troubleshooting

For each symptom: the **likely cause** (guess) vs. how to **confirm** it.

| Symptom | Likely cause | Confirm it |
|---|---|---|
| `curl` says connection refused | server not running / wrong port | `curl http://<ip>:8080/health` on the server itself; check `python server.py` is up |
| `curl` hangs then times out | firewall dropping, or wrong IP | `ping <ip>` works but curl hangs → firewall; ping fails too → wrong network |
| Wrong server IP | typo / stale value | compare against `ip -4 addr` / `ipconfig` on the server |
| `OSError: address already in use` / WinError 10048 | port 8080 already taken | `python server.py 8081` (or free the port); dashboard: it's fixed at 9090 |
| WinError 10013 on 8080 (Windows) | reserved port range | `python server.py 8080` → try another port; see `server.py` comment |
| Dashboard loads but shows NO SIGNAL | backend unreachable *or* address not allowlisted | a crafted/typo address returns a 400 "not allowed"; a valid one shows a real diagnostic in the body |
| Dashboard refuses your server address | not on the allowlist | start it with `RALLY_ALLOWED_SERVERS="<ip>:8080"` |
| Laptops can't ping each other | hotspot client isolation | ping both ways; if both fail, switch to travel router/switch (Mode B §5) |
| `python -m unittest discover` crashes on a port error | *(fixed)* was `sys.argv` parsed at import | pull latest; `server.py` now parses the port only at startup |
| `node --check dashboard/app.js` fails | JS syntax error introduced | run it; it prints the line/column |
| Capture bridge never lights the panel | no real match in the log yet, or dashboard URL wrong | it prints "idle — only real log matches fire"; confirm bettercap is writing the log and `--dashboard` points at `:9090/api/mitm-events` |

---

### Configuration reference (precedence)

| What | Mechanism | Default | Notes |
|---|---|---|---|
| Server port | `python server.py <port>` → else `PORT=` env → else 8080 | 8080 | argv wins over env |
| Smoke-test target | `./test_all.sh <host> <port>` → else `SERVER=`/`PORT=` env → else `192.168.100.10` / 8080 | 192.168.100.10:8080 | args win over env |
| Dashboard default backend | `RALLY_RACE_CONTROL=host:port` env → else `127.0.0.1:8080` | `127.0.0.1:8080` | seeds the HQ SERVER box via `/api/config`; validated at startup |
| Dashboard → backend (per request) | `?hq=host:port` deep link → else `/api/config` default → else HQ SERVER box | the configured default | sent as `?server=host:port`; must be on the allowlist |
| Dashboard allowlist | `RALLY_ALLOWED_SERVERS="h:p,h:p"` env | `127.0.0.1:8080` + `localhost:8080` + `192.168.100.10:8080` + `RALLY_RACE_CONTROL` | the open-proxy guard |

No secrets or machine-specific config are committed; everything above is passed
at run time.
