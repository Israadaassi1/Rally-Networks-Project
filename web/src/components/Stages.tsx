"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import Reveal from "./Reveal";
import Topology, { type LinkState } from "./Topology";
import {
  ACCOUNTS, API, CAPTURED, CODES, DEMO_PLAN, MISSION, MITM, MITM_STEPS,
  NET_FACTS, NODES, PHASES, PHYSICAL, ROLES, SERVER_FACTS, TIERS, TOOLCHAIN,
  VMS, WHY_IT_WORKS, WIRESHARK_FILTER,
} from "@/lib/content";

const EASE = [0.16, 1, 0.3, 1] as const;
const VERDICT_COLOR: Record<string, string> = {
  ok: "text-ok", gold: "text-gold", rose: "text-rose", muted: "text-muted", steel: "text-steel", red: "text-red-hot",
};

/* One deck slide: a full field of colour that fills the viewport, centres its
   content, and scrolls internally only if the content is taller than the screen. */
function Stage({ id, className = "", children }: { id: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={`h-full w-full overflow-y-auto ${className}`}>
      <div className="mx-auto flex min-h-full w-full max-w-[1500px] flex-col justify-center px-(--margin) py-[clamp(56px,8vh,120px)]">{children}</div>
    </section>
  );
}

function Title({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <Reveal as="h2" className={`display ${className}`} style={{ fontSize: "var(--step-title)" }}>
      {children}
    </Reveal>
  );
}

/* A small corner tag tying a slide to the tier it proves (never above the heading). */
function Proves({ tier, on = "dark" }: { tier: string; on?: "dark" | "light" }) {
  return (
    <p className="mb-6 inline-flex items-center gap-2" style={{ fontSize: "var(--step-small)" }}>
      <span className={on === "dark" ? "text-bone-2" : "text-[#6b645b]"}>Proves</span>
      <span className="bg-gold px-2 py-0.5 font-semibold uppercase text-ink">{tier}</span>
    </p>
  );
}

/* ===================== 02 · MISSION ===================== */
export function Mission() {
  return (
    <Stage id="mission" className="bg-bone text-ink">
      <Reveal as="h2" className="display text-ink" style={{ fontSize: "var(--step-title)" }}>
        An HTTP server, a<br />private network, and<br />the attack that breaks it.
      </Reveal>
      <Reveal as="p" className="mt-7 max-w-[64ch] text-[#3a352f]" style={{ fontSize: "var(--step-statement)", lineHeight: 1.3 }}>
        {MISSION}
      </Reveal>
      <Reveal as="p" className="mt-10 text-[#6b645b]" style={{ fontSize: "var(--step-small)" }}>
        Graded on four cumulative tiers — each contains the one below. We targeted the top.
      </Reveal>
      <Reveal kind="stagger" className="mt-5 grid gap-0">
        {TIERS.map((t) => (
          <div key={t.tier} className="grid grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-1 border-t-2 border-ink/15 py-5 md:grid-cols-[clamp(130px,16vw,220px)_1fr_auto]">
            <span className="display" style={{ fontSize: "var(--step-mid)", color: t.tier === "Prestigious" ? "var(--bordeaux)" : t.reached ? "var(--ink)" : "#b3a99c" }}>
              {t.tier}
            </span>
            <span className="text-[#3a352f] max-md:col-span-2">{t.proof}</span>
            <span className="justify-self-start text-[#6b645b] md:justify-self-end" style={{ fontSize: "var(--step-small)" }}>{t.evidence}</span>
          </div>
        ))}
      </Reveal>
    </Stage>
  );
}

/* ===================== 03 · THE NETWORK ===================== */
export function Network() {
  return (
    <Stage id="network" className="bg-ink text-bone">
      <Proves tier="Pass gate" />
      <Title>Three machines,<br />one dune sea.</Title>
      <Reveal as="p" className="mt-5 max-w-[56ch] text-bone-2" style={{ fontSize: "var(--step-statement)", lineHeight: 1.3 }}>
        <span className="text-bone">HQ holds a fixed address; two riders take theirs from DHCP.</span> All three race on one private network, <span className="text-gold">intnet</span>.
      </Reveal>

      <div className="mt-10 grid items-center gap-x-14 gap-y-10 lg:grid-cols-[1.4fr_1fr]">
        <Reveal><Topology /></Reveal>
        <Reveal kind="stagger" className="grid gap-4">
          {(["c1", "hq", "c2"] as const).map((k) => {
            const nd = NODES[k];
            return (
              <div key={k} className="flex items-baseline gap-4 bg-surface px-5 py-3">
                <span className="display shrink-0 text-gold" style={{ fontSize: "var(--step-mid)" }}>{nd.tag}</span>
                <div>
                  <p className="font-semibold">{nd.ip} <span className="text-bone-2">· {nd.addr}</span></p>
                  <p className="text-bone-2" style={{ fontSize: "var(--step-small)" }}>{nd.role}</p>
                </div>
              </div>
            );
          })}
        </Reveal>
      </div>

      <Reveal kind="stagger" className="mt-12 grid gap-x-10 gap-y-8 md:grid-cols-2 lg:grid-cols-4">
        {NET_FACTS.map((c) => (
          <div key={c.k}>
            <p className="display text-gold" style={{ fontSize: "var(--step-mid)" }}>{c.k}</p>
            <p className="mt-2 text-bone-2" style={{ fontSize: "var(--step-small)", lineHeight: 1.45 }}>{c.v}</p>
          </div>
        ))}
      </Reveal>

      <Reveal kind="stagger" className="mt-10 flex flex-wrap gap-x-8 gap-y-2 text-bone-2" style={{ fontSize: "var(--step-small)" }}>
        {VMS.map((v) => (
          <span key={v.name}><b className="text-bone">{v.name}</b> — {v.os} · {v.spec}</span>
        ))}
      </Reveal>
    </Stage>
  );
}

/* ===================== 04 · THE SERVER ===================== */
export function Server() {
  return (
    <Stage id="server" className="bg-[color:var(--bordeaux-deep)] text-bone">
      <Proves tier="Pass" />
      <Title>Race-control,<br />written by hand.</Title>

      <div className="mt-10 grid items-start gap-x-14 gap-y-12 lg:grid-cols-[1fr_1.25fr]">
        <Reveal kind="stagger" className="grid gap-7">
          {SERVER_FACTS.map((f) => (
            <div key={f.k}>
              <p className="display text-gold" style={{ fontSize: "var(--step-mid)" }}>{f.k}</p>
              <p className="mt-2 text-bone-2" style={{ fontSize: "var(--step-small)", lineHeight: 1.45 }}>{f.v}</p>
            </div>
          ))}
          <div className="mt-2 grid gap-2" style={{ fontSize: "var(--step-small)" }}>
            {ACCOUNTS.map((a) => (
              <div key={a.user} className="flex flex-wrap items-baseline gap-x-4 bg-ink/40 px-4 py-2">
                <code className="text-bone">{a.user}</code>
                <code className="text-bone-2">{a.pass}</code>
                <span className="text-dune">{a.role}</span>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal className="grid">
          {API.map((r, i) => (
            <div key={r.path} className={`grid grid-cols-[auto_1fr_auto] items-baseline gap-x-5 gap-y-1 px-4 py-3 md:grid-cols-[72px_1fr_1fr_auto] ${i % 2 ? "bg-ink/25" : ""}`}>
              <code className="text-gold">{r.method}</code>
              <code className="text-bone">{r.path}</code>
              <span className="text-bone-2 max-md:col-span-2" style={{ fontSize: "var(--step-small)" }}>{r.desc}</span>
              <code className="justify-self-start text-dune md:justify-self-end" style={{ fontSize: "var(--step-small)" }}>{r.codes}</code>
            </div>
          ))}
        </Reveal>
      </div>
    </Stage>
  );
}

/* ===================== 05 · THE SEVEN CODES ===================== */
export function Codes() {
  return (
    <Stage id="codes" className="bg-bone text-ink">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <Title className="text-ink">The seven codes.</Title>
        <Reveal as="p" className="max-w-[34ch] text-[#4a4540]" style={{ fontSize: "var(--step-small)" }}>
          Every row is a real <code className="text-bordeaux">test_all.sh</code> scenario — one standard-library server, each code sent by hand, run on every push by CI.
        </Reveal>
      </div>

      <Reveal kind="stagger" className="mt-10 grid">
        {CODES.map((c, i) => (
          <div key={c.code} className={`grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-1 px-4 py-4 md:grid-cols-[110px_1.1fr_1fr_auto] ${i % 2 ? "bg-[#ece6db]" : ""}`}>
            <span className={`display ${VERDICT_COLOR[c.v]}`} style={{ fontSize: "var(--step-figure)" }}>{c.code}</span>
            <span className="font-text text-ink"><b className="text-bordeaux">{c.method}</b> {c.path}</span>
            <span className="text-[#3a352f] max-md:col-span-2">{c.verdict}</span>
            <span className="hidden text-[#6b645b] md:block md:justify-self-end" style={{ fontSize: "var(--step-small)" }}>{c.name}</span>
          </div>
        ))}
      </Reveal>

      <Reveal className="mt-10 bg-ink px-8 py-7 text-bone md:max-w-[56ch]">
        <p style={{ fontSize: "var(--step-statement)", lineHeight: 1.25 }}>
          <b className="text-rose">401</b> — I don&rsquo;t know who you are.<br />
          <b className="text-rose">403</b> — I know exactly who you are, and no.
        </p>
        <p className="mt-3 text-bone-2" style={{ fontSize: "var(--step-small)" }}>Authentication versus authorization.</p>
      </Reveal>
    </Stage>
  );
}

/* ===================== 06 · GO PHYSICAL ===================== */
export function Physical() {
  return (
    <Stage id="physical" className="bg-ink text-bone">
      <Proves tier="Good" />
      <Title>Off the VMs,<br />onto real hardware.</Title>
      <Reveal as="p" className="mt-5 max-w-[54ch] text-bone-2" style={{ fontSize: "var(--step-statement)", lineHeight: 1.3 }}>
        The same three roles move to three laptops on a phone hotspot — proof the demo was never a virtual-machine trick.
      </Reveal>
      <Reveal kind="stagger" className="mt-12 grid gap-x-12 gap-y-10 md:grid-cols-3">
        {PHYSICAL.map((p) => (
          <div key={p.k}>
            <p className="display text-gold" style={{ fontSize: "var(--step-mid)" }}>{p.k}</p>
            <p className="mt-2 text-bone-2">{p.v}</p>
          </div>
        ))}
      </Reveal>
      <Reveal as="pre" className="mt-12 overflow-x-auto bg-surface p-5 text-bone-2" style={{ fontSize: "clamp(13px,1.1vw,16px)", lineHeight: 1.7 }}>
        <code>{`$ ip a                      # real hotspot address on each laptop\n$ ./test_all.sh <server-ip> # all seven codes land, on metal`}</code>
      </Reveal>
    </Stage>
  );
}

/* ===================== 07 · THE ATTACK ===================== */
export function Attack() {
  const reduced = useReducedMotion() ?? false;
  const [scene, setScene] = useState<"before" | "during" | "fix">("before");
  const link: LinkState = scene === "before" ? "clean" : scene === "during" ? "spoofed" : "tls";
  const copy = MITM[scene];

  return (
    <Stage id="attack" className="bg-[color:var(--bordeaux-deep)] text-bone">
      <Proves tier="Prestigious" />
      <Title>The man in the middle.</Title>

      <div className="mt-8 flex flex-wrap gap-3" role="tablist" aria-label="Attack scene">
        {(["before", "during", "fix"] as const).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={scene === s} onClick={() => setScene(s)}
            className={`press min-h-11 px-6 font-semibold capitalize transition-colors duration-150 ${scene === s ? "bg-red-action text-bone" : "bg-ink/40 text-bone-2 hover:text-bone"}`}>
            {MITM[s].title}
          </button>
        ))}
      </div>

      <div className="mt-8 grid items-center gap-x-14 gap-y-8 lg:grid-cols-[1.5fr_1fr]">
        <div className="bg-ink/35 p-6"><Topology state={link} /></div>
        <div>
          <AnimatePresence mode="wait">
            <motion.p key={scene} initial={{ opacity: 0, y: reduced ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -12 }}
              transition={{ duration: reduced ? 0.15 : 0.4, ease: EASE }} className="text-bone" style={{ fontSize: "var(--step-statement)", lineHeight: 1.3 }}>
              {copy.line}
            </motion.p>
          </AnimatePresence>
          <AnimatePresence>
            {scene === "during" && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                transition={{ duration: reduced ? 0.15 : 0.45, ease: EASE }} className="mt-6 overflow-hidden">
                <div className="bg-ink p-5">
                  <p className="font-semibold text-red-hot" style={{ fontSize: "var(--step-small)" }}>Credentials intercepted</p>
                  <pre className="mt-3 whitespace-pre-wrap text-bone" style={{ fontSize: "clamp(13px,1.1vw,16px)" }}>
{CAPTURED.request}
{CAPTURED.host}

<span className="text-gold">{CAPTURED.body}</span></pre>
                </div>
                <p className="mt-2 text-bone-2" style={{ fontSize: "13px" }}>
                  Scripted visualization of what Wireshark&rsquo;s Follow-HTTP-Stream shows live. A browser cannot sniff ARP; the capture is the evidence, this is the narration.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1fr_1fr]">
        <Reveal as="p" className="display text-bone" style={{ fontSize: "var(--step-mid)", lineHeight: 1.08 }}>
          {WHY_IT_WORKS.map((w, i) => (
            <span key={i} className={i % 2 ? "text-red-hot" : "text-bone"}>{w}{i < WHY_IT_WORKS.length - 1 ? " → " : "."}</span>
          ))}
        </Reveal>
        <Reveal as="pre" className="overflow-x-auto bg-ink/50 p-5 text-bone-2" style={{ fontSize: "clamp(12px,1vw,14px)", lineHeight: 1.7 }}>
          <code>{MITM_STEPS.map((s) => `$ ${s}`).join("\n")}{`\n# Wireshark: ${WIRESHARK_FILTER}`}</code>
        </Reveal>
      </div>
    </Stage>
  );
}

/* ===================== 09 · THE TOOLCHAIN ===================== */
export function Tools() {
  return (
    <Stage id="tools" className="bg-bone text-ink">
      <Title className="text-ink">Everything is<br />standard, nothing hidden.</Title>
      <Reveal as="p" className="mt-5 max-w-[56ch] text-[#3a352f]" style={{ fontSize: "var(--step-statement)", lineHeight: 1.3 }}>
        No paid tools and no frameworks — every piece is open, scriptable and visible in review.
      </Reveal>
      <Reveal kind="stagger" className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLCHAIN.map((g) => (
          <div key={g.group}>
            <p className="display text-bordeaux" style={{ fontSize: "var(--step-mid)" }}>{g.group}</p>
            <ul className="mt-3 grid gap-1.5">
              {g.items.map((it) => (
                <li key={it} className="text-[#3a352f]">{it}</li>
              ))}
            </ul>
          </div>
        ))}
      </Reveal>
    </Stage>
  );
}

/* ===================== 10 · HOW WE BUILT IT ===================== */
export function Workflow() {
  return (
    <Stage id="workflow" className="bg-ink text-bone">
      <Title>How it was built,<br />and who built it.</Title>

      <div className="mt-10 grid gap-x-14 gap-y-12 lg:grid-cols-[1.1fr_1fr]">
        <Reveal kind="stagger" className="grid gap-0">
          {PHASES.map((p) => (
            <div key={p.n} className="flex items-baseline gap-5 border-t border-bone-2/15 py-3">
              <span className="display shrink-0 text-bone-2" style={{ fontSize: "var(--step-mid)", width: "1.4ch" }}>{p.n}</span>
              <div className="flex-1">
                <p className="font-semibold text-bone">{p.name}</p>
                <p className="text-bone-2" style={{ fontSize: "var(--step-small)" }}>{p.what}</p>
              </div>
              {p.tier && <span className="shrink-0 self-center bg-gold px-2 py-0.5 font-semibold uppercase text-ink" style={{ fontSize: "11px" }}>{p.tier}</span>}
            </div>
          ))}
        </Reveal>

        <div>
          <Reveal as="p" className="text-bone-2" style={{ fontSize: "var(--step-small)" }}>Four people, four clear owners</Reveal>
          <Reveal kind="stagger" className="mt-3 grid gap-4">
            {ROLES.map((r) => (
              <div key={r.name}>
                <p><b className="text-bone">{r.name}</b> <span className="text-gold">— {r.owns}</span></p>
                <p className="text-bone-2" style={{ fontSize: "var(--step-small)" }}>{r.detail}</p>
              </div>
            ))}
          </Reveal>
          <Reveal kind="stagger" className="mt-7 grid gap-1" style={{ fontSize: "var(--step-small)" }}>
            <p className="mb-1 text-bone-2">The 20-minute demo</p>
            {DEMO_PLAN.map((d) => (
              <div key={d.t} className="flex gap-4">
                <code className="shrink-0 text-gold">{d.t}</code>
                <span className="text-bone-2">{d.block}</span>
              </div>
            ))}
          </Reveal>
        </div>
      </div>
    </Stage>
  );
}

/* ===================== 11 · RECAP ===================== */
export function Recap() {
  return (
    <Stage id="recap" className="bg-[color:var(--bordeaux-deep)] text-bone">
      <Title>What we proved.</Title>
      <Reveal kind="stagger" className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { b: "3", s: "machines on one private network, VMs then real laptops" },
          { b: "7", s: "status codes, standard library, sent by hand" },
          { b: "4", s: "tiers climbed in order — we reached Prestigious" },
          { b: "TLS", s: "the one fix that closes the last link" },
        ].map((r) => (
          <div key={r.s}>
            <p className="display text-gold" style={{ fontSize: "var(--step-figure)", lineHeight: 1 }}>{r.b}</p>
            <p className="mt-2 text-bone-2" style={{ fontSize: "var(--step-small)", lineHeight: 1.45 }}>{r.s}</p>
          </div>
        ))}
      </Reveal>
      <Reveal as="p" className="mt-16 max-w-[40ch] display text-bone" style={{ fontSize: "var(--step-mid)", lineHeight: 1.12 }}>
        A browser can&rsquo;t sniff ARP — the curl and Wireshark capture is the evidence. This deck is the narration.
      </Reveal>
    </Stage>
  );
}
