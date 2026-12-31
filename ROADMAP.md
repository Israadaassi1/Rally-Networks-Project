# Roadmap — building Rally Race-Control from zero to Prestigious

A step-by-step build order. Work top to bottom — each phase assumes the
one before it is done and checked off. Every phase links to the detailed
file that already covers it in depth; this roadmap is the sequence and the
"do this now" instructions, not a duplicate of that detail.

**The one rule that overrides everything:** Phase 1–2 (infrastructure) is
the Friday gate. If three machines can't ping each other and reach the
internet, nothing below is worth building yet — stop and fix that first.

---

## Phase 0 — Before touching a VM

- [ ] Read [`docs/Rally_Race-Control_Project_Reference.pdf`](docs/Rally_Race-Control_Project_Reference.pdf) once, in full, so
      the grading ladder and hard constraints are fresh.
- [ ] Install VirtualBox on the host laptop.
- [ ] Download an Ubuntu Server ISO (for the Server VM) and an Ubuntu
      Desktop ISO (for Client1 — Client2 will be cloned from it, not
      downloaded separately).
- [ ] Confirm Python 3 is available on whatever machine will run `server.py`
      (Ubuntu ships with it; `python3 --version` to check).
- [ ] Clone/open this repo on the host laptop.

**Exit check:** VirtualBox installed, both ISOs downloaded, repo open.

---

## Phase 1 — Build the three VMs

Full detail: [`infra/adapter-checklist.md`](infra/adapter-checklist.md).

1. [ ] Create **Server** (Ubuntu Server, 2 GB RAM, 20 GB disk).
2. [ ] Create **Client1** (Ubuntu Desktop, 4 GB RAM, 25 GB disk).
3. [ ] On **both** VMs: enable two network adapters —
       Adapter 1 = NAT, Adapter 2 = Internal Network named exactly `intnet`
       (see the checklist for why the exact spelling matters).
4. [ ] Clone **Client2** from Client1, with "Reinitialize MAC address"
       checked. Then give it a new identity (hostname + machine-id) per
       the checklist — don't skip this, a duplicate identity causes
       network confusion that looks like the attack you haven't started
       yet.
5. [ ] On the **host** (not inside a VM), create the DHCP server for
       `intnet`: run the command in
       [`infra/dhcp-setup.txt`](infra/dhcp-setup.txt).
6. [ ] On the **Server** VM, install the static address so it's always
       `192.168.100.10`: copy
       [`infra/60-intnet.yaml`](infra/60-intnet.yaml) to
       `/etc/netplan/60-intnet.yaml` and run `sudo netplan apply`.
7. [ ] Boot Client1 and Client2 — confirm each picks up a DHCP lease in
       `192.168.100.101`–`.200` via `ip a show enp0s8`.

**Exit check:** all three VMs show an `enp0s8` address in
`192.168.100.0/24` (`ip a`), and all three reach the internet
(`ping -c 2 8.8.8.8`) over Adapter 1.

---

## Phase 2 — Verify infrastructure (the Friday gate)

Full detail: [`docs/ping-matrix.md`](docs/ping-matrix.md).

1. [ ] From each of the three VMs, `ping -c 4` the other two over `intnet`
       and fill in the 3×3 matrix.
2. [ ] Screenshot `ip a` on each VM (shots `01` in
       [`docs/screenshot-checklist.md`](docs/screenshot-checklist.md)).
3. [ ] If any cell is ❌, work the troubleshooting steps at the bottom of
       `docs/ping-matrix.md` before doing anything else — don't move on
       with a half-working network.

**Exit check:** the ping matrix is all ✅. This is the infrastructure gate
— you are now allowed to be graded at all. Commit/save this state (VM
snapshot, see Phase 7) before changing anything further.

---

## Phase 3 — Run the graded server (PASS tier)

The server is already written — [`server.py`](server.py) at the repo root,
std-lib only, no install needed.

1. [ ] Copy `server.py` and `test_all.sh` onto the **Server** VM.
2. [ ] Run it: `python3 server.py` → should print
       `Race-control listening on http://0.0.0.0:8080`.
3. [ ] If `ufw` is active on the Server VM, allow the port:
       `sudo ufw allow 8080/tcp`.
4. [ ] From **Client1**, run `./test_all.sh 192.168.100.10` and confirm
       all 7 status codes print correctly (200, 400, 401, 403, 404, 405,
       500).
5. [ ] Spot-check at least one with `curl -i` by hand, so you can show the
       raw response, not just the test script's summary.
6. [ ] Run the automated regression suite (`python -m unittest discover
       -s tests` — see [`tests/README.md`](tests/README.md)) on whatever
       machine has the repo. It covers all 7 scenarios plus edge cases
       with real sockets, no VM needed, and catches a logic regression in
       seconds instead of waiting for a live demo to surface it.
7. [ ] Screenshot everything in the PASS section of
       `docs/screenshot-checklist.md`.

**Exit check:** `test_all.sh` shows all 7 codes from a different VM than
the server, over `intnet`, with real IPs (never `localhost`).

---

## Phase 4 — Go physical (GOOD tier)

1. [ ] Set up the phone hotspot; connect three **physical** laptops to it
       (not the VMs — the VMs proved the server logic, this proves it
       survives real hardware and a real Wi-Fi network).
2. [ ] Run `server.py` on the laptop acting as Server; run `test_all.sh`
       from a laptop acting as Client, using the server's real hotspot IP.
3. [ ] Re-fill the ping matrix and screenshot checklist with the real
       hotspot IPs (GOOD section of `docs/screenshot-checklist.md`).

**Exit check:** the exact same test passes, on real hardware, over the
hotspot, with the real (non-VM) IPs visible in every screenshot.

---

## Phase 5 — The MITM attack (PRESTIGIOUS tier)

Full detail: [`mitm/attack-runbook.md`](mitm/attack-runbook.md). Read
[`mitm/ethics-banner.md`](mitm/ethics-banner.md) before you run anything —
say it to the jury for real, not just in rehearsal.

1. [ ] Install `bettercap`, `wireshark`, `ettercap-text-only` on the
       attacker laptop (needs internet — do this well before the demo).
2. [ ] Identify the three facts: server IP, victim IP, attacker's
       interface name.
3. [ ] Enable IP forwarding on the attacker (`sysctl -w
       net.ipv4.ip_forward=1`) — this is what keeps the victim's
       connection alive during the spoof, turning it from a DoS into an
       interception.
4. [ ] Start Wireshark filtered to the server's traffic.
5. [ ] Start the ARP spoof with bettercap, targeting the victim only.
6. [ ] From the victim, send the real login
       (`POST /login` with `official` / `rally2026`) — confirm it still
       succeeds normally from the victim's point of view.
7. [ ] In Wireshark, Follow → HTTP Stream on the captured `POST /login` —
       confirm the plaintext credentials are visible.
8. [ ] Clean up: `arp.spoof off`, `net.ipv4.ip_forward=0`. Confirm the
       victim's ARP table recovers.
9. [ ] Screenshot the PRESTIGIOUS section of
       `docs/screenshot-checklist.md` (ARP table before/during, bettercap
       running, the victim still working, the Wireshark capture, cleanup).

**Exit check:** you have a real screenshot of the plaintext
`{"username":"official","password":"rally2026"}` inside a Wireshark HTTP
stream, captured while the victim's own request still succeeded.

---

## Phase 6 — The themed dashboard (optional showcase layer)

Full detail: [`dashboard/README.md`](dashboard/README.md). This phase is
never required for any tier — do it only once Phases 1–5 are solid and you
have time left before the presentation.

The dashboard is a 14-slide keynote, navigated with the arrow keys, `Space`
or the arrows in the bottom bar. Four slides are live: **3 The Stage**,
**4 Race-Control Console**, **6 Checkpoint Map** and **9 MITM Theatre**;
the rest are static explainers. It makes **no** external calls (fonts and all assets are local), so a dropped hotspot
can't break it mid-demo.

1. [ ] On a machine that can reach the race-control server over `intnet`
       (the server machine itself, or any client), run
       `python3 dashboard/server.py` (listens on `:9090`).
2. [ ] Open `http://<that machine>:9090/` in a browser and type the real
       server address (`192.168.100.10:8080`) into the **HQ SERVER** box
       top-right. The pill should flip to `HQ ONLINE` (green).
3. [ ] On **slide 4 (Console)**, hit **RUN ALL** (or each button) and confirm the
       real 7 status codes land in the timing tower — this is the same
       traffic as `test_all.sh`. Watch the **GRADE TIER** badge climb to
       `PRESTIGIOUS` as all 7 distinct codes are actually seen live (it's
       honest — it reflects what fired, not a hardcoded label).
4. [ ] On **slide 6 (Checkpoint Map)**, confirm the three nodes show the real IPs/
       adapters and the links read green while `/health` is up. On
       **slide 3 (The Stage)**, confirm the rider count / HQ LINK reflect real
       `/leaderboard` + `/health`.
5. [ ] For the live reveal on **slide 9 (MITM Theatre)**, on the attacker machine during the
       real attack (Phase 5), run:
       ```bash
       python3 mitm/capture_bridge.py --source <bettercap log file> \
         --dashboard http://<dashboard-host>:9090/api/mitm-events
       ```
       Flip the slide to the **DURING** state, send the real login, and
       confirm **"CREDENTIALS INTERCEPTED"** lights up pulling the real
       captured username/password — the panel stays `ARMED` and empty
       until a genuine capture lands, never before.
6. [ ] Rehearse the minute-by-minute click-path in
       [`dashboard/README.md`](dashboard/README.md) ("Live demo
       click-path") so you know which slide to be on at each point of the
       20 minutes. **Slide 14** doubles as the fallback slide.

**Exit check:** the dashboard shows live data end to end on its four live
slides, and you can explain to the jury, in one sentence, that it's a
presentation layer over the same real traffic they just watched in
Wireshark.

---

## Phase 7 — Lock it down before presenting

Full detail: [`docs/fallback-plan.md`](docs/fallback-plan.md).

1. [ ] Take a VM snapshot right after Phase 2 passes (`working-baseline`),
       so a later misconfiguration can be reverted in seconds.
2. [ ] Record a full backup run of the entire demo (server → 7 scenarios
       → MITM capture) once everything above works, as the fallback video.
3. [ ] Build the deck from [`docs/slide-outline.md`](docs/slide-outline.md)
       (6 slides, text-sparse, diagrams and screenshots do the talking).
4. [ ] Rehearse with [`docs/demo-runbook.md`](docs/demo-runbook.md) —
       assign a lead per block, time it for real, confirm it fits in 20
       minutes.
5. [ ] Read through [`docs/jury-questions.md`](docs/jury-questions.md) as
       a team — everyone should be able to answer the 401-vs-403 and
       "why 0.0.0.0" questions cold, not just whoever wrote that part.
6. [ ] Pre-type every terminal command you'll run live into a file you can
       arrow-up through, rather than typing from memory under pressure.

**Exit check:** you could lose the live network entirely and still give a
complete, gradable presentation from the recording and screenshots alone.

---

## Suggested schedule

| By when | Have done |
|---|---|
| Before the infra deadline (the hard Friday gate) | Phases 0–2 complete, ping matrix all green |
| A few days before presenting | Phases 3–5 complete, all screenshots taken |
| 1–2 days before presenting | Phase 6 (dashboard) if time allows, Phase 7's recording made |
| Night before | Phase 7 fully checked off, snapshots taken, deck rehearsed |
