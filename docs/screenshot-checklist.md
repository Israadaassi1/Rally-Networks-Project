# Screenshot checklist — the audit trail

The jury grades what you can show, not what you say happened. Capture every
item below *as it happens* (not restaged afterward) — each one is evidence
for exactly one tier. Keep them in `docs/evidence/` named as suggested so the
deck can pull them in order.

## PASS — infra + 5 status codes

- [ ] `01-ip-a-server.png` — `ip a` on the server VM, showing
      `192.168.100.10/24` on `enp0s8`
- [ ] `02-server-listening.png` — terminal running
      `python3 server.py`, showing `Race-control listening on
      http://0.0.0.0:8080`
- [ ] `03-curl-200.png` through `03-curl-500.png` — one `curl -i` per
      scenario (all 7, even though only 5 are required), each showing the
      full response including the status line:
      - `GET /riders/7` → 200
      - `POST /riders/7/telemetry` + bad body → 400
      - `GET /admin` no token → 401
      - `GET /admin` rider token → 403
      - `GET /riders/999` → 404
      - `DELETE /health` → 405
      - `GET /crash` → 500
- [ ] `04-test-all-output.png` — `./test_all.sh` run end-to-end, full table

## GOOD — same, on 3 physical machines over a hotspot

- [ ] `05-hotspot-ip-config.png` — each laptop's real Wi-Fi IP (not VM IPs),
      proving three *physical* machines, phone hotspot active
- [ ] `06-ping-matrix-live.png` — the three laptops pinging each other over
      the hotspot (fill `docs/ping-matrix.md` from this)
- [ ] `07-curl-from-physical-client.png` — a status-code curl run from a
      *physical* client laptop against the server laptop's real IP

## PRESTIGIOUS — the MITM attack

- [ ] `08-arp-table-before.png` — victim's `ip neigh` / `arp -a` before the
      attack (correct MAC for the server)
- [ ] `09-bettercap-spoof-running.png` — attacker's terminal with
      `arp.spoof` active
- [ ] `10-arp-table-after.png` — victim's ARP table *during* the attack
      (server's IP now resolves to the attacker's MAC — the "lie")
- [ ] `11-victim-still-works.png` — victim's `curl` to the server still
      succeeding (proves interception, not denial of service)
- [ ] `12-wireshark-filter.png` — attacker's Wireshark with filter
      `http and ip.addr == 192.168.100.10` showing the captured `POST /login`
- [ ] `13-follow-http-stream.png` — Wireshark "Follow → HTTP Stream" showing
      the plaintext `{"username":"official","password":"rally2026"}`
- [ ] `14-cleanup.png` — `arp.spoof off` and `ip_forward` reset to `0`,
      proving the attack was deliberately stopped, not left running

## Bonus (strengthens the "why / fix" argument)

- [ ] `15-https-ciphertext.png` — the same capture over HTTPS (or a mocked
      TLS handshake) showing unreadable ciphertext, for the closing slide
- [ ] `16-dashboard-mitm-theatre.png` — the themed dashboard's MITM Theatre
      view at the "CREDENTIALS INTERCEPTED" moment, timestamp visible

## Rules for all screenshots

- Full terminal/window visible, including the prompt (`user@host:~$`) — a
  cropped command with no context is weaker evidence.
- System clock or `date` visible somewhere in frame where possible, so the
  sequence is independently verifiable.
- Real IPs, not `localhost`/`127.0.0.1` anywhere in the PASS→PRESTIGIOUS set
  (that's what distinguishes GOOD from a VM-only demo).
