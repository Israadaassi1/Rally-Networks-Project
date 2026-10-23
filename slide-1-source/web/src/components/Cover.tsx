"use client";

import { useRef } from "react";
import dynamic from "next/dynamic";
import { useReducedMotion } from "framer-motion";
import type { Story } from "./three/Scene";

// three.js runs only in the browser; until it arrives the title and words are
// already there, so nothing waits on WebGL.
const Scene = dynamic(() => import("./three/Scene"), { ssr: false });

const PHOTO = "/assets/dune-types-in-the-issaouane-erg-eastern.jpg";

// The title slide: the 3D rally bike over a Sahara horizon, the name split to
// two corners. `active` pauses the render loop when the slide is off-screen.
export default function Cover({ active, onStart }: { active: boolean; onStart: () => void }) {
  const reduced = useReducedMotion() ?? false;
  const story = useRef<Story>({ p: 0.28 }); // a fixed three-quarter pose

  return (
    <div className="relative h-full w-full overflow-hidden bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element -- static export, unoptimized images; a plain local <img> is correct here */}
      <img src={PHOTO} alt="" aria-hidden width={1600} height={1000} className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-ink/58" aria-hidden />
      {/* the ground: the red name stands on solid ink, where it keeps its contrast */}
      <div className="absolute inset-x-0 bottom-0 bg-ink" style={{ height: "calc(var(--step-display) * 0.86 + var(--margin) * 1.6)" }} aria-hidden />
      <div className="grain absolute inset-0" aria-hidden />

      {/* name split to opposite corners; the bike rides in front of it */}
      <h1 className="display pointer-events-none absolute inset-0 z-10 select-none">
        <span className="sr-only">Rally Race-Control</span>
        <span className="mask absolute text-bone" style={{ left: "var(--margin)", top: "calc(var(--margin) * 2.2)", fontSize: "var(--step-display)" }} aria-hidden>
          <span style={{ "--d": "80ms" } as React.CSSProperties}>Race</span>
        </span>
        <span className="mask absolute text-red" style={{ right: "var(--margin)", bottom: "var(--margin)", fontSize: "var(--step-display)" }} aria-hidden>
          <span style={{ "--d": "200ms" } as React.CSSProperties}>Control</span>
        </span>
      </h1>

      <div className="absolute inset-0 z-20">
        <Scene story={story} reduced={reduced} active={active} />
      </div>

      <div className="pointer-events-none absolute inset-0 z-30">
        <p className="rise absolute text-bone max-md:hidden" style={{ right: "var(--margin)", top: "var(--margin)", fontSize: "var(--step-small)", "--d": "500ms" } as React.CSSProperties}>
          CS411 Computer Networks, Group 1
        </p>

        <div className="absolute left-(--margin) right-(--margin) top-[42%] md:right-auto md:w-[40vw] max-md:top-auto max-md:bottom-[26svh]">
          <p className="rise text-bone max-w-[34ch]" style={{ fontSize: "var(--step-statement)", lineHeight: 1.22, "--d": "420ms" } as React.CSSProperties}>
            An HTTP server, a private network, and the attack that breaks it.
          </p>
          <button
            type="button"
            onClick={onStart}
            className="press rise pointer-events-auto mt-8 inline-flex min-h-12 items-center gap-3 bg-red-action px-6 text-bone hover:bg-red-action-hover"
            style={{ fontSize: "var(--step-body)", fontWeight: 600, "--d": "560ms" } as React.CSSProperties}
          >
            Start the race
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
              <path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>

        <p className="rise absolute text-bone-2 max-md:hidden" style={{ left: "var(--margin)", bottom: "var(--margin)", fontSize: "var(--step-small)", "--d": "900ms" } as React.CSSProperties}>
          Drag the bike to turn it. Press space to advance.
        </p>
      </div>
    </div>
  );
}
