"use client";

import { useCallback, useEffect, useState } from "react";
import { STAGES } from "@/lib/content";
import { SlideActiveContext } from "./Reveal";
import Cover from "./Cover";
import { Mission, Network, Server, Codes, Physical, Attack, Tools, Workflow, Recap } from "./Stages";
import { Fix, Credits } from "./Close";

// A pitch deck: one full-screen slide at a time, advanced with the arrow
// buttons, Space, the arrow keys, or number keys. Slides live in a horizontal
// track that translates; all stay mounted so the 3D cover is never torn down.
const LABELS = STAGES.map((s) => s.label);

export default function Deck() {
  const [i, setI] = useState(0);
  const n = LABELS.length;
  const last = n - 1;

  const go = useCallback((to: number) => setI(Math.max(0, Math.min(last, to))), [last]);
  const next = useCallback(() => setI((v) => Math.min(last, v + 1)), [last]);
  const prev = useCallback(() => setI((v) => Math.max(0, v - 1)), []);

  // Deep-link each slide (#2, or #course) so a presenter can jump straight in,
  // and so Back/Forward step through the deck.
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(location.hash.replace("#", "")).toLowerCase();
      if (!h) return;
      const byNum = Number(h);
      const byId = LABELS.findIndex((l) => l.toLowerCase() === h);
      if (Number.isFinite(byNum) && byNum >= 1 && byNum <= n) go(byNum - 1);
      else if (byId >= 0) go(byId);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [go, n]);

  useEffect(() => {
    const want = `#${i + 1}`;
    if (location.hash !== want) history.replaceState(null, "", want);
  }, [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
      if (typing) return;
      const k = e.key;
      // Space on a focused control is the control's; elsewhere it advances.
      if (k === " " && (el instanceof HTMLButtonElement || el instanceof HTMLAnchorElement)) return;
      if (k === " " || k === "ArrowRight" || k === "ArrowDown" || k === "PageDown" || k === "Enter") {
        e.preventDefault();
        next();
      } else if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp" || k === "Backspace") {
        e.preventDefault();
        prev();
      } else if (k === "Home") {
        e.preventDefault();
        go(0);
      } else if (k === "End") {
        e.preventDefault();
        go(last);
      } else if (k >= "1" && k <= "9") {
        const to = Number(k) - 1;
        if (to < n) {
          e.preventDefault();
          go(to);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, go, last, n]);

  const slides = [
    <Cover key="cover" active={i === 0} onStart={next} />,
    <Mission key="mission" />,
    <Network key="network" />,
    <Server key="server" />,
    <Codes key="codes" />,
    <Physical key="physical" />,
    <Attack key="attack" />,
    <Fix key="fix" />,
    <Tools key="tools" />,
    <Workflow key="workflow" />,
    <Recap key="recap" />,
    <Credits key="credits" />,
  ];

  return (
    <div className="fixed inset-0 overflow-hidden bg-ink">
      <div
        className="flex h-full ease-(--ease-out) motion-reduce:transition-none"
        style={{ width: `${n * 100}%`, transform: `translateX(-${i * (100 / n)}%)`, transition: "transform 650ms var(--ease-out)" }}
      >
        {slides.map((s, idx) => (
          <div key={idx} className="h-full shrink-0" style={{ width: `${100 / n}%` }} aria-hidden={idx !== i} inert={idx !== i}>
            <SlideActiveContext.Provider value={idx === i}>{s}</SlideActiveContext.Provider>
          </div>
        ))}
      </div>

      {/* chrome: progress dots, the count, and the two arrow buttons */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex items-center justify-between gap-4 p-(--margin)">
        <ArrowButton dir="prev" onClick={prev} disabled={i === 0} />

        <div className="pointer-events-auto flex items-center gap-4">
          <div className="hidden items-center gap-2 sm:flex" role="tablist" aria-label="Slides">
            {LABELS.map((label, idx) => (
              <button
                key={label}
                type="button"
                role="tab"
                aria-selected={idx === i}
                aria-label={label}
                onClick={() => go(idx)}
                className="grid h-6 place-items-center"
              >
                <span
                  className="block rounded-full transition-all duration-300"
                  style={{
                    width: idx === i ? "26px" : "9px",
                    height: "9px",
                    background: idx === i ? "var(--gold)" : "transparent",
                    border: idx === i ? "none" : "2px solid var(--bone-2)",
                  }}
                />
              </button>
            ))}
          </div>
          <span className="tabular-nums text-bone-2" style={{ fontSize: "var(--step-small)" }} aria-live="polite">
            {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")} &middot; {LABELS[i]}
          </span>
        </div>

        <ArrowButton dir="next" onClick={next} disabled={i === last} />
      </div>
    </div>
  );
}

function ArrowButton({ dir, onClick, disabled }: { dir: "prev" | "next"; onClick: () => void; disabled: boolean }) {
  const prevIcon = dir === "prev";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={prevIcon ? "Previous slide" : "Next slide"}
      className="press pointer-events-auto grid h-14 w-14 shrink-0 place-items-center rounded-full bg-red-action text-bone transition-opacity duration-200 hover:bg-red-action-hover disabled:pointer-events-none disabled:opacity-0"
    >
      <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden style={{ transform: prevIcon ? "scaleX(-1)" : "none" }}>
        <path d="M5 12h12M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
