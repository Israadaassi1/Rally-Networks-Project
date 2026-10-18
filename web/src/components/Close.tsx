import { FIX_POINTS, ROLES } from "@/lib/content";
import Reveal from "./Reveal";

/* ===================== 08 · THE FIX ===================== */
export function Fix() {
  return (
    <section id="fix" className="h-full w-full overflow-y-auto bg-ink text-bone">
      <div className="mx-auto flex min-h-full w-full max-w-[1500px] flex-col justify-center px-(--margin) py-[clamp(56px,8vh,120px)]">
        <Reveal as="p" className="display text-gold" style={{ fontSize: "var(--step-mid)" }}>The cure we name</Reveal>
        <Reveal as="h2" className="display mt-3" style={{ fontSize: "var(--step-display)", lineHeight: 0.84 }}>
          <span className="text-bone">Require TLS.</span><br />
          <span className="text-red-hot">Pin the cert.</span>
        </Reveal>

        <div className="mt-12 grid gap-x-14 gap-y-8 md:grid-cols-3">
          {FIX_POINTS.map((p) => (
            <Reveal key={p.k}>
              <p className="display text-gold" style={{ fontSize: "var(--step-mid)" }}>{p.k}</p>
              <p className="mt-2 text-bone-2">{p.v}</p>
            </Reveal>
          ))}
        </div>

        <Reveal as="p" className="mt-14 max-w-[52ch] text-bone-2" style={{ fontSize: "var(--step-statement)", lineHeight: 1.3 }}>
          The attacker keeps the packets and loses the credentials. The project demonstrates the vulnerability and names the cure.
        </Reveal>
      </div>
    </section>
  );
}

/* ===================== 12 · THE TEAM (final slide) ===================== */
export function Credits() {
  return (
    <section id="credits" className="h-full w-full overflow-y-auto bg-ink text-bone">
      <div className="mx-auto flex min-h-full w-full max-w-[1500px] flex-col justify-center px-(--margin) py-[clamp(56px,8vh,120px)]">
        <Reveal as="h2" className="display text-gold" style={{ fontSize: "var(--step-title)" }}>Group 1</Reveal>
        <Reveal as="p" className="mt-3 text-bone-2" style={{ fontSize: "var(--step-small)" }}>CS411 Computer Networks · Senior SE</Reveal>

        <Reveal kind="stagger" className="mt-9 grid gap-5 sm:grid-cols-2">
          {ROLES.map((r) => (
            <div key={r.name} className="bg-surface px-5 py-4">
              <p><b className="text-bone">{r.name}</b></p>
              <p className="text-gold" style={{ fontSize: "var(--step-small)" }}>{r.owns}</p>
            </div>
          ))}
        </Reveal>

        <Reveal className="mt-10">
          <a href="/deck/index.html" className="press inline-flex min-h-12 items-center gap-3 bg-red-action px-6 font-semibold text-bone hover:bg-red-action-hover">
            Open the standalone offline deck
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path d="M7 17 17 7M9 7h8v8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" /></svg>
          </a>
        </Reveal>

        <Reveal as="p" className="credits mt-12 max-w-[92ch] text-bone-2" style={{ fontSize: "13px", lineHeight: 1.6 }}>
          This deck is the presentation layer; the graded evidence is the live curl and Wireshark capture. Pictures, all public domain via Wikimedia Commons: &ldquo;Dune Types in the Issaouane Erg&rdquo; (NASA astronaut photograph); &ldquo;Grand Erg Occidental and Grand Erg Oriental&rdquo; (MODIS Land Rapid Response Team, NASA GSFC); &ldquo;Star Dunes, Algeria (ASTER)&rdquo; (NASA/METI/AIST/Japan Space Systems and the U.S./Japan ASTER Science Team); &ldquo;Star sand dunes in eastern Algeria from Skylab&rdquo; (NASA Johnson Space Center).
        </Reveal>
        <Reveal as="p" className="display mt-10 whitespace-nowrap text-bone" style={{ fontSize: "clamp(40px,8vw,130px)" }}>
          <span aria-hidden>Rally Race-Control</span>
        </Reveal>
      </div>
    </section>
  );
}
