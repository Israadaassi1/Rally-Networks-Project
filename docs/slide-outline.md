# Slide outline — 6 slides, text-sparse

Build these as actual slides (diagrams + screenshots do the talking). Each
entry below is the slide's job, not its exact wording.

## 1. Title + team
- Project name, course (CS411 Computer Networks), team names/roles.
- One line: "An HTTP server, a private network, and the attack that
  breaks it."
- Target tier stated up front: **Prestigious**.

## 2. Architecture
- The three-machine diagram from the README (Server / Client1 / Client2,
  NAT + `intnet`, fixed server IP).
- Call out: two adapters per VM, `0.0.0.0:8080`, std-lib only.
- One sentence on *why* std-lib: the whole server is code-reviewable, no
  hidden framework behavior.

## 3. HTTP server + the 7 scenarios
- The scenario table (code → request → meaning), condensed.
- Screenshot: `test_all.sh` output showing all 7 codes landing.
- One callout box: 401 vs 403 ("don't know who you are" vs "know exactly
  who you are, and no").

## 4. Live-demo pointer
- Not a wall of text — this slide just says "we're switching to the live
  system now" and shows the ping matrix / physical setup photo, so the
  jury knows what's coming and that it's real machines, not slides.
- Mention the dashboard here as the "big screen" the demo will use, with
  one line making clear curl/Wireshark are the actual evidence.

## 5. MITM — before/after + the captured password
- Split visual: BEFORE (clean link) vs AFTER (ARP spoofed, routed through
  attacker).
- The money screenshot: Wireshark "Follow HTTP Stream" showing the real
  plaintext `{"username":"official","password":"rally2026"}`.
- One line: "the victim's request still succeeded — this is interception,
  not denial of service."

## 6. Why it worked + the fix
- Three-step chain: ARP has no authentication → IP forwarding keeps the
  victim alive → HTTP is plaintext.
- The fix: HTTPS/TLS encrypts the body and lets the client detect the
  spoof via certificate validation.
- Closing line: name the one thing you'd change in a production system
  (e.g., "require TLS, pin the server's cert").

---

**Design notes:** large type (readable from the back of the hall), one
diagram or screenshot per slide where possible, no paragraphs. If a slide
needs a sentence of narration, say it out loud — don't put it on the slide.
