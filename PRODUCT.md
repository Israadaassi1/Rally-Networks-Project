# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Plain static HTML/CSS/vanilla JS, no build step, no npm, no CDN, no runtime network requests. Mandated by the user so the deck survives a dropped hotspot in the exam hall; mirrors the existing `dashboard/` rule. Fonts resolve from the presenting machine (Bahnschrift, Cascadia Mono/Consolas, Segoe Script).

## Users

A four-person senior SE team (Group 1, CS411 Computer Networks) presenting live to a course jury in a hall, on a projector, in a ~20-minute slot, driven by keyboard. The jury grades the infrastructure, the HTTP server, the physical-machine demo and the MITM attack; the showcase is the stage those are presented on. Confirmed: not self-running, not distributed as a link.

## Product Purpose

"Command Deck" showcase for Rally Race-Control: a deck of seven full-screen stages that tells the project's story (network, 7 HTTP status codes, MITM attack and the TLS fix, workflow, close). Success is a jury that remembers the project and follows the 401-vs-403 and ARP-spoof reasoning. It is the presentation layer, never graded evidence.

## Positioning

A desert-rally race-control tent with a Tunisian identity (bordeaux, crescent-and-star as a restrained motif), applied to a networks course project. The honesty rule is part of the position: nothing that looks like a live capture is ever presented as one.

## Operating Context

Projected in a hall, read from the back; offline; keyboard navigation (1-7, arrows); `prefers-reduced-motion` must give a fully legible, instant version. Sits beside the real `dashboard/` and the real curl/Wireshark evidence.

## Capabilities and Constraints

- Do not touch `server.py`, `tests/`, `mitm/` python, or the graded `dashboard/`. All work lives in `showcase/`.
- Stage 01 (cover) is built; stages 02-07 follow one at a time, the user reviewing each.
- Project name stays in English. No Arabic text anywhere (user removed the Arabic echo).
- Honesty rule: the Stage 04 credential reveal is a labelled scripted visualization, never presented as a live wire capture.
- Terminology from the repo: HQ `192.168.100.10`, Client1/Client2, `intnet`, tiers FAIL/PASS/GOOD/PRESTIGIOUS, seven codes 200/400/401/403/404/405/500.
- Team names are not yet supplied: placeholders `[FILL: Name 1-4]` remain and must not be invented. Roles (from BUILD-GUIDE.md): Infrastructure & Networking; HTTP Server & Code Review; Attack Operator; Capture, Evidence & Presentation.

## Brand Commitments

Binding from the user's brief: bordeaux `#6E1423`/`#4A0E18`, signal red `#E10600` used sparingly, sand `#C9A876`/`#8A7355`, ink `#0B0A0C`, bone `#F4EFE7`; heavy condensed display, mono for telemetry, one script accent used at most twice; red chevron on the nav rail as the continuous element; crescent-and-star only as a minimal line-glyph motif, never a cartoon flag.

## Evidence on Hand

Real repo content only: README.md, BUILD-GUIDE.md, ROADMAP.md, `docs/`, `dashboard/`. No photographs, logos or licensed fonts are supplied; do not fabricate any.

## Product Principles

1. Legible from the back of a hall before it is beautiful up close.
2. Motion is authored and purposeful; reduced-motion loses nothing.
3. Never present a visualization as evidence.
4. Red means something: danger, the rail, the one accent.
5. Additive and offline: nothing here can break the graded work or depend on the network.

## Accessibility & Inclusion

`prefers-reduced-motion` fully honored; high contrast; oversized type for projection; keyboard operable with visible focus.
