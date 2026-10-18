"use client";

import { NODES } from "@/lib/content";

// The lab network as a checkpoint map: C1 — HQ — C2 on the intnet baseline,
// a NAT lane up to an isolated internet, and packets riding the links.
// `state` drives the MITM: "clean" is the honest route; "spoofed" bends the
// victim's packets up through the attacker (C2); "tls" locks the link.
export type LinkState = "clean" | "spoofed" | "tls";

export default function Topology({ state = "clean" }: { state?: LinkState }) {
  const spoofed = state === "spoofed";
  const tls = state === "tls";
  // victim C1 (170,250) → attacker C2 (830,170) → HQ (500,250): the bent path.
  const bent = "M170 250 C 360 250 540 170 830 170 C 660 170 560 250 500 250";
  return (
    <svg viewBox="0 0 1000 360" className="h-auto w-full" role="img" aria-label="Lab network: C1, HQ and C2 on intnet 192.168.100.0/24, NAT to the internet">
      <defs>
        <linearGradient id="wire" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--gold)" stopOpacity="0.15" />
          <stop offset="0.5" stopColor="var(--gold)" stopOpacity="0.9" />
          <stop offset="1" stopColor="var(--gold)" stopOpacity="0.15" />
        </linearGradient>
      </defs>

      {/* NAT lane */}
      <path d="M500 250 V 96" fill="none" stroke="url(#wire)" strokeWidth="3" strokeDasharray="2 10" strokeLinecap="round" opacity="0.7" />
      <g transform="translate(500 70)">
        <text y="-40" textAnchor="middle" className="fill-[color:var(--dune)] font-[family-name:var(--font-text)] text-[12px] tracking-wider">INTERNET · isolated</text>
        <circle r="26" fill="#14100e" stroke="var(--gold)" strokeWidth="2" />
        <text y="5" textAnchor="middle" className="fill-bone font-[family-name:var(--font-display)] text-[18px] font-extrabold">NAT</text>
      </g>

      {/* intnet baseline */}
      <path d="M170 250 H 830" fill="none" stroke="url(#wire)" strokeWidth="3" />
      <text x="500" y="332" textAnchor="middle" className="fill-[color:var(--dune)] font-[family-name:var(--font-text)] text-[13px] tracking-wider">intnet · 192.168.100.0/24</text>

      {/* the victim's active route: straight when clean/tls, bent when spoofed */}
      <path
        d={spoofed ? bent : "M170 250 H 500"}
        fill="none"
        stroke={tls ? "var(--ok)" : spoofed ? "var(--red)" : "var(--ok)"}
        strokeWidth="4"
        strokeDasharray={tls ? "10 6" : "0"}
        className="[transition:d_600ms_var(--ease-out)]"
      >
        {!tls && (
          <animate attributeName="stroke-dashoffset" from="0" to="-200" dur={spoofed ? "1.6s" : "2.4s"} repeatCount="indefinite" />
        )}
      </path>

      {/* a packet riding the active route */}
      <circle r="6" fill={tls ? "var(--ok)" : spoofed ? "var(--red)" : "var(--gold)"} className="[filter:drop-shadow(0_0_6px_currentColor)]">
        <animateMotion dur={spoofed ? "2.2s" : "2.8s"} repeatCount="indefinite" path={spoofed ? bent : "M170 250 H 500"} />
      </circle>

      {([["c1", 170], ["hq", 500], ["c2", 830]] as const).map(([id, x]) => {
        const n = NODES[id];
        const isHQ = id === "hq";
        const isAttacker = id === "c2" && spoofed;
        const y = isAttacker ? 170 : 250;
        return (
          <g key={id} transform={`translate(${x} ${y})`} className="[transition:transform_600ms_var(--ease-out)]">
            {isHQ && <circle r="46" fill="none" stroke="var(--gold)" strokeWidth="1" opacity="0.4" />}
            <circle
              r={isHQ ? 40 : 34}
              fill={isHQ ? "var(--bordeaux)" : isAttacker ? "#2a0a0d" : "#14100e"}
              stroke={isAttacker ? "var(--red)" : isHQ ? "var(--gold)" : "var(--dune)"}
              strokeWidth={isHQ || isAttacker ? 3 : 2}
            />
            {tls && isHQ && (
              <path d="M-9 -2 h18 v12 a9 12 0 0 1 -18 0 z M-6 -2 v-5 a6 7 0 0 1 12 0 v5" fill="none" stroke="var(--ok)" strokeWidth="2" />
            )}
            {!(tls && isHQ) && <text y="6" textAnchor="middle" className="fill-bone font-[family-name:var(--font-display)] text-[22px] font-extrabold">{n.tag}</text>}
            <text y={isHQ ? 70 : 60} textAnchor="middle" className="fill-[color:var(--gold)] font-[family-name:var(--font-text)] text-[13px]">{n.ip} · {n.addr}</text>
          </g>
        );
      })}

      {spoofed && (
        <text x="830" y="118" textAnchor="middle" className="fill-[color:var(--red)] font-[family-name:var(--font-display)] text-[14px] font-bold tracking-wider">ATTACKER</text>
      )}
    </svg>
  );
}
