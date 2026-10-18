# Demo runbook — 20 minutes, minute by minute

Assign a lead for each block before walking in. The rule for all of it:
**never let one person answer everything** — if the jury asks a question,
whoever knows the answer best should take it, not whoever is "presenting."

| Time | Block | Lead | What happens |
|---|---|---|---|
| 0–3 | Context | Member 4 opens; Member 1 on the network | Slide 1–2: who we are, the architecture, the tier we're going for. |
| 3–6 | The server | Member 2 | Slide 3. Open the code, point at `_send`, `_read_json`, the 500 wrapper. Explain the data model (in-memory dicts, no DB — deliberate). |
| 6–12 | Live demo (PASS → GOOD) | Member 2 drives; Member 1 confirms network/firewall | Switch to the physical machines. Show `ip a` on all three (real hotspot IPs). Run `./test_all.sh <server-ip>` from a physical client — all 7 codes land on screen. Open the dashboard on the projector, trigger the same 7 scenarios from the Race-Control Console, point out it's the exact same requests, just prettier. |
| 12–17 | The MITM attack (PRESTIGIOUS) | Member 3 operates the spoof + ethics banner; Member 4 narrates Wireshark | Read the ethics banner (`mitm/ethics-banner.md`) first. Start Wireshark + bettercap on the attacker machine. Trigger the real login from the victim (either `curl` by hand or the dashboard's "⚡ real login" button, which performs the actual request). Reveal the plaintext in Wireshark's Follow HTTP Stream. If wired up, the dashboard's MITM Theatre should light up "CREDENTIALS INTERCEPTED" with the same data, timestamped. |
| 17–19 | The fix | Member 4 | Toggle the dashboard's "Apply the fix" view (ciphertext instead of plaintext). State the chain of why: no ARP auth → forwarding keeps victim alive → HTTP is plaintext → TLS fixes the last link. |
| 19–20 | Buffer / Q&A | Everyone | Absorb overruns from earlier blocks. If nothing overran, open the floor early. |

## Where the dashboard slots in

The dashboard (`dashboard/`) is the "big screen" for minutes 6–19 — it's a
showcase layer, not the evidence. Keep a terminal window within reach the
whole time so you can drop back to raw `curl -i` or Wireshark the instant
a juror asks "show me the actual packet" — that's the real proof, the
dashboard just makes it legible from the back of the room.

## Before walking in

- [ ] VM/physical snapshots taken (see `fallback-plan.md`)
- [ ] Server running, dashboard running, both tested against the real
      hotspot IPs (not `localhost`) in the last hour
- [ ] `mitm/capture_bridge.py` running on the attacker machine if using the
      dashboard's live reveal
- [ ] Terminal font size increased for projector visibility
- [ ] Phone hotspot battery charged / plugged in
