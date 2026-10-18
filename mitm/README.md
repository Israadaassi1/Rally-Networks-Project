# MITM kit

Everything needed to run and explain the Prestigious-tier attack.

| File | Purpose |
|---|---|
| `attack-runbook.md` | Step-by-step commands: tooling, ARP spoof, capture, cleanup. Start here. |
| `ethics-banner.md` | What to say to the jury before and after running the attack. |
| `capture_bridge.py` | Watches a real capture log and forwards genuine credential captures to the dashboard's MITM Theatre. Never fabricates a hit. |
| `events.jsonl` | Created at runtime by `capture_bridge.py` — a local record of real captures. Not committed (see `.gitignore`); regenerated each demo run. |

## The chain of "why", in order

This is the argument the attack is actually making — know it cold, because
it's what the jury will probe:

1. **ARP has no authentication.** Any machine on the LAN can broadcast
   "I am 192.168.100.10" and every other machine just believes it — ARP was
   designed in 1982 for a trusted network, with no concept of a hostile
   peer.
2. **So the attacker spoofs the server's identity to the victim** (and the
   victim's identity to the server, in full-duplex mode) — two lies,
   each believed because nothing checks them.
3. **IP forwarding turns interception into a relay instead of a
   blackhole.** Without `net.ipv4.ip_forward=1`, ARP spoofing just breaks
   the victim's connection — a crude denial of service. With it, the
   attacker forwards every packet onward after reading it, so the victim's
   request still succeeds and nothing looks wrong on their end.
4. **HTTP sends the request body in plaintext.** Once traffic is flowing
   through the attacker, the content is just there to read — no decryption
   needed, because there was never any encryption.
5. **The fix is TLS (HTTPS), not "a better password."** TLS doesn't stop
   the attacker from sitting in the middle — it stops them from reading or
   modifying what flows through, by encrypting the body end-to-end between
   client and server. It also makes the spoof visible: the victim's browser
   or client would show a certificate warning, because the attacker can't
   produce a certificate signed for `192.168.100.10` by a trusted authority.

## Wiring `capture_bridge.py` to the dashboard

The dashboard (`dashboard/`) exposes `POST /api/mitm-events` for exactly
this. On the attacker machine, point the bridge at whatever log the chosen
MITM tool is writing and the dashboard's address:

```bash
python3 mitm/capture_bridge.py \
  --source /tmp/bettercap_events.log \
  --dashboard http://<dashboard-host>:9090/api/mitm-events
```

If the dashboard is unreachable, the script still records every real match
to `mitm/events.jsonl` and keeps running — the demo's evidence never
depends on the UI layer being up.
