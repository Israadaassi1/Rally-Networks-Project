# Showcase — Command Deck (presentation layer)

A full-screen, animated "command deck" for presenting Rally Race-Control.
**This is the presentation layer, not graded evidence.** It does not touch
`server.py`, `tests/`, `mitm/`, or the graded `dashboard/`.

## Open it

Just open `index.html` in a browser, or:

```bash
cd showcase && python3 -m http.server 9191
```

Zero dependencies, zero network requests — fonts resolve from the
presenting machine (Bahnschrift / Consolas on Windows).

## The rendered intro (Remotion)

The 7-second title build that plays before Stage 01 is `assets/intro.mp4`,
rendered offline from the Remotion project in `../intro/`. The page itself
stays zero-dependency: Remotion is a *build-time* tool and the MP4 is a plain
local file. Skip with Esc / Space / Enter or the Skip button. It is skipped
automatically under `prefers-reduced-motion`, and if the video fails to play
the live entrance runs instead.

Re-render after editing `intro/src/RallyIntro.tsx`:

```bash
cd intro && npm i                # first time only
npm run dev                      # Remotion Studio preview
npx remotion render src/index.ts RallyIntro ../showcase/assets/intro.mp4 --codec=h264 --crf=22 --muted
npx remotion still  src/index.ts RallyIntro ../showcase/assets/intro-poster.jpg --frame=0
```

## Status

| Stage | State |
|---|---|
| 01 Façade | built + polished |
| 02 The Course (lab network) | built |
| 03 Race Control (7 status codes) | built |
| 04 The Ambush (MITM) | navigable shell, next |
| 05 The Climb (workflow) | navigable shell |
| 06 The Rider (collectible card) | built |
| 07 The Close (we did it) | built |

## Keys

`1` jump to stage 1 (the rest arrive with their stages). Reduced-motion is
honored: everything shows instantly, ambient loops stop.

## Honesty rule

Anything shown here that looks like a capture (e.g. the Stage 04 credential
reveal) will be a labelled, scripted visualization — never presented as live.
