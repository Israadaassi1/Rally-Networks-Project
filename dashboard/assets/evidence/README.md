# Evidence drop — keynote slide 06 (Packet Evidence)

The **Packet Evidence** slide pulls real screenshots from this folder by exact
filename. Drop the genuine captures in here and the slide picks them up with
**no code change** — each tile shows the image (click to open full-size in the
lightbox) instead of the "AWAITING CAPTURE" placeholder.

## Attack 1 — ARP MITM (CAPTURED ✓)

These three are captured and in place (shot locally on the loopback adapter):

| Tile | Filename | What it shows |
|------|----------|---------------|
| 1 | `12-wireshark-filter.png` | Wireshark, filter `http and tcp.port == 8080`, the `POST /login` row selected. |
| 2 | `13-follow-http-stream.png` | **Follow → HTTP Stream** on that POST, body `{"username":"official","password":"rally2026"}` in the clear. |
| 3 | `15-https-ciphertext.png` | The same login over TLS (`tls and tcp.port == 8443`) — `Encrypted Application Data`, no readable credential. |

Regenerate the traffic to re-shoot any of these:
`powershell -ExecutionPolicy Bypass -File scripts/capture-local-evidence.ps1`

## Attack 2 — DNS spoofing (CAPTURE LIVE ON DEMO DAY)

The **DNS Evidence** slide expects these two. Capture them while running the
live DNS-spoof demo (`mitm/dns-spoof-runbook.md`):

| Tile | Filename | What it must show |
|------|----------|-------------------|
| 1 | `17-dns-spoof-answer.png` | Wireshark, filter `dns and dns.qry.name == "race.hq.lab"`, the **forged A-record** answering `race.hq.lab` → the attacker's IP. |
| 2 | `18-dns-redirect.png` | Client B's `dig +short race.hq.lab` / `curl -v http://race.hq.lab:8080` landing on the **attacker's IP**, not HQ. |

Until these land, the DNS Evidence slide shows honest "AWAITING CAPTURE"
placeholders — do not fake them.

The full capture-and-naming convention for the whole PASS→PRESTIGIOUS audit
trail (items 01–16) lives in [`docs/screenshot-checklist.md`](../../../docs/screenshot-checklist.md).
These three are the subset the deck renders directly.

## Integrity

- Capture these as they happen; do not restage.
- Redact nothing that is part of the demonstrated attack (the `official`/`rally2026`
  demo credential is intentional, not a real secret). If a capture incidentally
  contains an unrelated real secret, keep the original safe and drop a clearly
  named sanitized copy here instead.
- A packet in a capture proves cleartext on the wire. It is not, by itself,
  proof of a *successful* end-to-end interception — that is what the live demo
  on real machines establishes. The slide captions say exactly this.
