# Rally Race-Control — the jury deck (web/)

A 12-slide pitch deck built with Next.js, React, Tailwind CSS, Framer Motion
and react-three-fiber. The title slide is a real-time 3D rally bike and rider;
the rest walk a jury through the whole project, in order:

1. **Title** — the 3D bike, the name, the target tier.
2. **Mission** — the goal and the four cumulative grade tiers.
3. **The network** — three machines, two adapters each, DHCP, the fixed server IP, the Friday gate.
4. **The server** — std-lib `ThreadingHTTPServer`, the API, the test accounts.
5. **The seven codes** — the status-code timing tower and 401 vs 403.
6. **Go physical** — the Good tier on three laptops over a hotspot.
7. **The attack** — the MITM, Before / During / Fix, with the commands.
8. **The fix** — require TLS, pin the cert.
9. **Toolchain** — every tool, grouped.
10. **How it was built** — the seven phases, the four roles, the 20-minute plan.
11. **Recap** — what was proved.
12. **Team** — the group and the picture credits.

**Navigate** with the on-screen arrow buttons, **Space** / arrow keys, the
number keys, or the dots. Each slide deep-links (`#3`, `#attack`). The 3D
render pauses on every slide but the title.

**This is the presentation layer, not graded evidence.** The graded proof is
the live `curl` and Wireshark capture. The **Team** slide links to the
standalone, zero-dependency deck in `../showcase`.

## Run it

```bash
npm install          # first time only (needs network once)
npm run dev          # development: http://localhost:3000
```

## For the exam hall (offline)

```bash
npm run build        # static export to out/ (fonts and pictures self-hosted)
npm run serve        # http://localhost:9292, Node only, no network
```

`npm run build` also copies `../showcase` into `public/deck`, so the Enter band
works offline too. Nothing is fetched at runtime: fonts are downloaded at build
time by `next/font`, the four photographs live in `public/assets`, and the 3D
reflections come from light panels rendered in the scene — not an HDRI from a
CDN. (Opening `out/index.html` straight from the file system won't work: Next's
asset paths are absolute, so serve the folder.)

## The 3D bike

`src/components/three/RallyBike.tsx` models an original Dakar-style bike from
primitives with physically based materials: clearcoat bordeaux paint, gloss
black bodywork, gold-anodised fork, chrome, knobby tyres, a smoked windscreen,
lit headlights and exhaust steam. It is stylised, not photorealistic.

**To use a real model:** drop a licensed `bike.glb` into `public/models/` and
rebuild. It is detected automatically, centred and scaled to the same
footprint; lights, story and drag-to-turn carry over. Check its licence
(CC0, or CC-BY with credit added to the footer) before shipping it. No verified
CC0 realistic motorcycle was found: Poly Haven has none.

## Where things live

| Path | What |
|---|---|
| `src/lib/story.ts` | The four chapters (copy, photo, alt text) and the team |
| `src/components/Hero.tsx` | The pinned stage: photos, split name, words, chapter nav |
| `src/components/three/Scene.tsx` | Camera, per-chapter poses and lights, drag to turn |
| `src/components/three/RallyBike.tsx` | The bike, and the `bike.glb` swap |
| `src/components/three/Particles.tsx` | Exhaust steam and the drifting sand stream |
| `src/components/Close.tsx` | The Enter band and the footer with photo credits |
| `src/app/globals.css` | Tokens (palette, five type steps) and all CSS motion |

## Motion and accessibility

- The load entrance is CSS, so it stays smooth while three.js loads and still
  finishes if JavaScript never runs. Chapter swaps follow the scroll direction.
- `prefers-reduced-motion`: fades stay, travel goes; the bike stops swaying and
  spinning, and the steam is not drawn.
- Drag the bike horizontally to turn it; vertical swipes still scroll on phones.

## Pictures

All four are public domain, via Wikimedia Commons, credited in the footer:
NASA astronaut photograph of the Issaouane Erg; MODIS view of the Grand Erg
Oriental (NASA GSFC); ASTER star dunes (NASA/METI/AIST/Japan Space Systems);
Skylab view of star dunes (NASA JSC). They show the Sahara the rally runs
through, never the team's own work. Sources: `public/assets/credits.json`.
