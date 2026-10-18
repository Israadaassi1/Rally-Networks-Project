"use client";

import * as THREE from "three";
import { useMemo, useRef, type PointerEvent as ReactPointerEvent } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import RallyBike from "./RallyBike";
import Particles from "./Particles";

export type Story = { p: number }; // continuous chapter position, 0 (start) … 3 (ambush)
type Drag = { yaw: number; active: boolean; lastX: number };

// One pose and one light per chapter. Scroll blends between neighbours.
const POSES = [
  { yaw: -0.62, lift: 0.0 },  // start: three-quarter front, headlights toward us
  { yaw: 0.0, lift: -0.04 },  // the course: the full side profile
  { yaw: 0.62, lift: 0.0 },   // race control: three-quarter rear, steam and exhaust
  { yaw: -1.05, lift: 0.03 }, // the ambush: nose-on, aggressive
];

const LIGHTS = [
  { key: "#fff0d6", keyI: 70, rimL: "#e10600", rimLI: 55, rimR: "#e6b450", rimRI: 55, amb: 0.32, glow: 1.0, spin: 0.7 },
  { key: "#ffd79c", keyI: 64, rimL: "#e6b450", rimLI: 60, rimR: "#c19a6b", rimRI: 40, amb: 0.36, glow: 0.8, spin: 2.2 },
  { key: "#ffffff", keyI: 62, rimL: "#8a1426", rimLI: 70, rimR: "#e6b450", rimRI: 60, amb: 0.28, glow: 0.9, spin: 1.1 },
  { key: "#ff4a3a", keyI: 82, rimL: "#ff1a0f", rimLI: 130, rimR: "#7a0a12", rimRI: 70, amb: 0.1, glow: 1.6, spin: 3.4 },
];

const smooth = (t: number) => t * t * (3 - 2 * t);

function Rig({ story, dragRef, reduced }: { story: React.RefObject<Story>; dragRef: React.RefObject<Drag>; reduced: boolean }) {
  const bike = useRef<THREE.Group>(null);
  const key = useRef<THREE.SpotLight>(null);
  const rimL = useRef<THREE.SpotLight>(null);
  const rimR = useRef<THREE.SpotLight>(null);
  const head = useRef<THREE.SpotLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  const spin = useRef(0.7);
  const glow = useRef(1);
  const cur = useRef({ yaw: POSES[0].yaw, lift: 0 });
  const tmp = useRef({ a: new THREE.Color(), b: new THREE.Color() });

  // Where the bike stands depends on the screen: right of the words on a wide
  // screen, smaller and in the middle band on a phone (text sits below it).
  const aspect = useThree((s) => s.size.width / s.size.height);
  const stand =
    aspect < 0.9
      ? { x: 0, y: -0.2, s: 0.56 }
      : aspect < 1.3
        ? { x: 0.35, y: -0.5, s: 0.78 }
        : { x: 0.78, y: -0.66, s: 1 };

  // A spotlight aims at its target's world position, so the target must live
  // in the scene graph. Parented to the bike, the beam turns with the bike.
  const headTarget = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const p = Math.max(0, Math.min(3, story.current?.p ?? 0));
    const i = Math.min(2, Math.floor(p));
    const f = smooth(p - i);
    const A = POSES[i], B = POSES[i + 1];
    const LA = LIGHTS[i], LB = LIGHTS[i + 1];
    const lerp = THREE.MathUtils.lerp;
    const d = dragRef.current;

    // After a drag, the bike eases back into the story's pose.
    if (!d.active) d.yaw *= reduced ? 0.9 : 0.965;

    const t = state.clock.elapsedTime;
    const sway = reduced ? 0 : Math.sin(t * 0.35) * 0.05;
    const bob = reduced ? 0 : Math.sin(t * 0.9) * 0.012;
    const c = cur.current;
    c.yaw = THREE.MathUtils.damp(c.yaw, lerp(A.yaw, B.yaw, f) + d.yaw + sway, 5, dt);
    c.lift = THREE.MathUtils.damp(c.lift, lerp(A.lift, B.lift, f) + bob, 5, dt);
    if (bike.current) {
      bike.current.rotation.y = c.yaw;
      bike.current.position.y = c.lift;
    }

    const { a, b } = tmp.current;
    const mix = (ref: React.RefObject<THREE.SpotLight | null>, ca: string, cb: string, ia: number, ib: number) => {
      const l = ref.current;
      if (!l) return;
      l.color.copy(a.set(ca).lerp(b.set(cb), f));
      l.intensity = lerp(ia, ib, f);
    };
    mix(key, LA.key, LB.key, LA.keyI, LB.keyI);
    mix(rimL, LA.rimL, LB.rimL, LA.rimLI, LB.rimLI);
    mix(rimR, LA.rimR, LB.rimR, LA.rimRI, LB.rimRI);
    if (amb.current) amb.current.intensity = lerp(LA.amb, LB.amb, f);
    glow.current = lerp(LA.glow, LB.glow, f);
    if (head.current) head.current.intensity = 22 * glow.current;
    spin.current = reduced ? 0 : lerp(LA.spin, LB.spin, f);

    // Dynamic light: the key light drifts slowly so highlights travel over the paint.
    if (key.current && !reduced) {
      key.current.position.x = 2.2 + Math.sin(t * 0.25) * 0.9;
      key.current.position.z = 3 + Math.cos(t * 0.21) * 0.6;
    }
  });

  return (
    <>
      <ambientLight ref={amb} intensity={0.32} />
      <spotLight ref={key} position={[2.2, 4.2, 3]} angle={0.55} penumbra={0.9} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <spotLight ref={rimL} position={[-3.4, 2.2, -2.2]} angle={0.7} penumbra={1} />
      <spotLight ref={rimR} position={[3.4, 2, -2.6]} angle={0.7} penumbra={1} />

      <group position={[stand.x, stand.y, 0]} scale={stand.s}>
        <group ref={bike}>
          <RallyBike spin={spin} glow={glow} reduced={reduced} />
          <primitive object={headTarget} position={[3, 0.2, 0]} />
          <spotLight ref={head} position={[0.8, 1.19, 0]} angle={0.42} penumbra={0.7} distance={6} color="#fff1d0" target={headTarget} />
        </group>
        <ContactShadows position={[0, 0.001, 0]} opacity={0.75} scale={5} blur={2.4} far={1.4} resolution={512} color="#000000" />
      </group>

      {/* a thin stream of sand crossing the frame */}
      <group position={[0, -0.55, 0]}>
        <Particles mode="dust" count={140} color="#e3c48e" reduced={reduced} />
      </group>
    </>
  );
}

export default function Scene({ story, reduced, active = true }: { story: React.RefObject<Story>; reduced: boolean; active?: boolean }) {
  // The live thing: grab the bike and turn it. Horizontal drags rotate;
  // vertical swipes still scroll the page on a phone (.grab sets touch-action).
  const drag = useRef<Drag>({ yaw: 0, active: false, lastX: 0 });
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current.active = true;
    drag.current.lastX = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.active) return;
    drag.current.yaw += (e.clientX - drag.current.lastX) * 0.009;
    drag.current.lastX = e.clientX;
  };
  const onUp = () => {
    drag.current.active = false;
  };

  return (
    <div className="grab h-full w-full" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <Canvas
        shadows
        frameloop={active ? "always" : "never"}
        dpr={[1, 1.75]}
        camera={{ position: [0, 0.55, 5.6], fov: 30 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        aria-hidden
      >
        <Rig story={story} dragRef={drag} reduced={reduced} />
        {/* Reflections come from light panels rendered once into an env map.
            No HDRI is fetched: drei's presets would load one from a CDN. */}
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={3.2} color="#fff1dc" position={[0, 5, 0.5]} rotation-x={Math.PI / 2} scale={[9, 1.6, 1]} />
          <Lightformer form="rect" intensity={5} color="#e10600" position={[-5, 1.2, -0.5]} rotation-y={Math.PI / 2} scale={[1.2, 5, 1]} />
          <Lightformer form="rect" intensity={5} color="#e6b450" position={[5, 1.2, -0.5]} rotation-y={-Math.PI / 2} scale={[1.2, 5, 1]} />
          <Lightformer form="ring" intensity={2.2} color="#ffffff" position={[0, 1.4, 5]} scale={2.4} />
          <Lightformer form="rect" intensity={1.2} color="#c19a6b" position={[0, -2, 0]} rotation-x={-Math.PI / 2} scale={[9, 9, 1]} />
        </Environment>
      </Canvas>
    </div>
  );
}
