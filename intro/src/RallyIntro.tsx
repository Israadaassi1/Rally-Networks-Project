import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

const BORDEAUX = "#6E1423";
const BORDEAUX_DEEP = "#4A0E18";
const RED = "#E10600";
const BONE = "#F4EFE7";
const SAND = "#C9A876";
const INK = "#0B0A0C";
const DISPLAY = "Bahnschrift, 'Arial Narrow', system-ui, sans-serif";
const MONO = "'Cascadia Mono', Consolas, monospace";

// the same exponential ease-out the live page uses
const OUT = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const ridge = (y: number, amp: number, f: number, ph: number) => {
  let d = `M -20 1080 L -20 ${y}`;
  for (let x = -20; x <= 1940; x += 20) d += ` L ${x} ${y + Math.sin(x * f + ph) * amp}`;
  return d + " L 1940 1080 Z";
};

const Wheel: React.FC<{ x: number; spin: number }> = ({ x, spin }) => (
  <g transform={`translate(${x} 240)`}>
    <circle r="78" fill="none" stroke={INK} strokeWidth="16" />
    <circle r="62" fill="none" stroke="#8A7355" strokeWidth="2" strokeDasharray="3 9" transform={`rotate(${spin})`} />
    <circle r="8" fill={RED} />
  </g>
);

export const RallyIntro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const draw = interpolate(frame, [0, 1.1 * fps], [1, 0], { ...clamp, easing: OUT });
  const settle = interpolate(frame, [1.0 * fps, 2.0 * fps], [0, 1], { ...clamp, easing: OUT });
  const line1 = interpolate(frame, [1.3 * fps, 2.2 * fps], [105, 0], { ...clamp, easing: OUT });
  const line2 = interpolate(frame, [1.42 * fps, 2.32 * fps], [105, 0], { ...clamp, easing: OUT });
  const tag = interpolate(frame, [2.4 * fps, 3.1 * fps], [0, 1], { ...clamp, easing: OUT });
  const eyebrow = interpolate(frame, [0.9 * fps, 1.6 * fps], [0, 1], { ...clamp, easing: OUT });
  const badge = interpolate(frame, [3.2 * fps, 3.9 * fps], [0, 1], { ...clamp, easing: OUT });
  const dunes = interpolate(frame, [2.0 * fps, 3.6 * fps], [1, 0], { ...clamp, easing: OUT });
  const bike = interpolate(frame, [3.0 * fps, 5.2 * fps], [0, 1], { ...clamp, easing: Easing.bezier(0.33, 1, 0.68, 1) });
  // exit lifts everything away, leaving the bordeaux field for the live page to build on
  const exit = interpolate(frame, [5.9 * fps, 6.8 * fps], [0, 1], { ...clamp, easing: Easing.bezier(0.7, 0, 0.84, 0) });

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(120% 90% at 78% 12%, ${BORDEAUX} 0%, ${BORDEAUX_DEEP} 38%, ${INK} 78%)`,
        fontFamily: DISPLAY,
        overflow: "hidden",
      }}
    >
      <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, translate: `0px ${dunes * 420}px` }}>
        <path d={ridge(700, 30, 0.0032, 0.4)} fill="#7a2a2c" />
        <path d={ridge(790, 38, 0.0026, 1.6)} fill="#5e1f24" />
        <path d={ridge(880, 46, 0.0021, 2.4)} fill="#3d151b" />
        <path d={ridge(980, 52, 0.0017, 0.9)} fill="#1e0b10" />
      </svg>

      <svg
        viewBox="0 0 48 48"
        style={{
          position: "absolute",
          left: interpolate(settle, [0, 1], [760, 130]),
          top: interpolate(settle, [0, 1], [290, 560]),
          width: interpolate(settle, [0, 1], [400, 560]),
          opacity: interpolate(settle, [0, 1], [1, 0.1]),
          color: BONE,
        }}
      >
        <path
          d="M30 8a16 16 0 1 0 0 32 13 13 0 1 1 0-32z"
          fill="none"
          stroke="currentColor"
          strokeWidth={0.7}
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={draw}
        />
        <path
          d="M33 24l2.2 4.4 4.8.7-3.5 3.4.8 4.8-4.3-2.3-4.3 2.3.8-4.8-3.5-3.4 4.8-.7z"
          fill="none"
          stroke="currentColor"
          strokeWidth={0.6}
          strokeLinejoin="round"
          pathLength={1}
          strokeDasharray={1}
          strokeDashoffset={draw}
          transform="translate(-1 -6)"
        />
      </svg>

      <AbsoluteFill style={{ opacity: 1 - exit, translate: `0px ${exit * -90}px` }}>
        <div
          style={{
            position: "absolute",
            left: 170,
            top: 60,
            fontFamily: MONO,
            fontSize: 26,
            letterSpacing: "0.34em",
            color: SAND,
            opacity: eyebrow,
          }}
        >
          COMPUTER NETWORKS · CS411 · SENIOR SE · GROUP 1
        </div>

        <div style={{ position: "absolute", left: 170, top: 150 }}>
          <div style={{ overflow: "hidden", paddingBottom: 10 }}>
            <div style={{ fontSize: 200, fontWeight: 800, lineHeight: 0.84, letterSpacing: "-0.015em", color: BONE, whiteSpace: "nowrap", translate: `0px ${line1}%` }}>
              RALLY
            </div>
          </div>
          <div style={{ overflow: "hidden", paddingBottom: 10 }}>
            <div style={{ fontSize: 200, fontWeight: 800, lineHeight: 0.84, letterSpacing: "-0.015em", color: RED, whiteSpace: "nowrap", translate: `0px ${line2}%` }}>
              RACE-CONTROL
            </div>
          </div>
          <div
            style={{
              marginTop: 40,
              fontSize: 52,
              color: BONE,
              letterSpacing: "0.02em",
              width: 1000,
              lineHeight: 1.3,
              opacity: tag,
              translate: `0px ${(1 - tag) * 24}px`,
            }}
          >
            An HTTP server, a private network, and the attack that breaks it.
          </div>
          <div
            style={{
              marginTop: 44,
              display: "inline-flex",
              alignItems: "center",
              gap: 20,
              border: "1px solid rgba(244,239,231,0.35)",
              padding: "16px 28px 16px 22px",
              fontFamily: MONO,
              fontSize: 24,
              letterSpacing: "0.24em",
              color: BONE,
              background: "rgba(11,10,12,0.45)",
              opacity: badge,
              translate: `0px ${(1 - badge) * 18}px`,
            }}
          >
            <span style={{ width: 14, height: 14, borderRadius: 7, background: RED }} />
            TARGET TIER
            <span style={{ color: RED, fontFamily: DISPLAY, fontSize: 40, letterSpacing: "0.14em" }}>PRESTIGIOUS</span>
          </div>
        </div>

        <svg
          viewBox="0 0 640 340"
          style={{
            position: "absolute",
            width: 700,
            right: 20,
            bottom: 150,
            translate: `${interpolate(bike, [0, 1], [900, 0])}px 0px`,
            opacity: interpolate(bike, [0, 0.15], [0, 1], clamp),
          }}
        >
          <Wheel x={130} spin={-bike * 900} />
          <Wheel x={520} spin={-bike * 900} />
          <path d="M130 240L230 150h120l60-60 70 14-24 30-48 16 82 90" fill="none" stroke={INK} strokeWidth="16" strokeLinejoin="round" strokeLinecap="round" />
          <path d="M205 150c30-48 100-64 170-44l-28 42H230z" fill={RED} />
          <path d="M250 150l-60 18 24 40 70-20z" fill={BORDEAUX} />
          <path d="M300 96c18-34 52-44 76-24l-14 34z" fill={INK} />
          <circle cx="352" cy="62" r="24" fill={BONE} />
          <path d="M342 56h34v14h-34z" fill={INK} />
          <path d="M420 104l64-22 4 14-60 28z" fill={INK} />
          <text x="270" y="140" fontSize="26" fill={BONE} fontWeight="700" letterSpacing="3" fontFamily={DISPLAY}>07</text>
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
