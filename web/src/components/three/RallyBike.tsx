"use client";

import * as THREE from "three";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox, useGLTF } from "@react-three/drei";
import Particles from "./Particles";

// A Dakar-style rally bike, modelled from primitives with physically based
// materials. Units: the bike faces +X, wheels touch y = 0, width along Z.
//
// Drop a licensed model at /public/models/bike.glb and it replaces this one
// automatically (see useModelUrl below); the materials, lights and story
// carry over unchanged.

const MODEL_URL = "/models/bike.glb";
const UP = new THREE.Vector3(0, 1, 0);
type V3 = [number, number, number];

function useMaterials() {
  return useMemo(
    () => ({
      // Satin bordeaux plastic, lightly dusty — a race-worn fairing, not showroom candy.
      paint: new THREE.MeshPhysicalMaterial({
        color: "#7a1020", metalness: 0.0, roughness: 0.52,
        clearcoat: 0.5, clearcoatRoughness: 0.4, envMapIntensity: 0.9,
      }),
      // Red kept for thin accents only (stripes, grips), still a bit glossy.
      red: new THREE.MeshPhysicalMaterial({
        color: "#c40600", metalness: 0.1, roughness: 0.4,
        clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1,
      }),
      // Matte black plastic bodywork (shrouds, fender, tower shell).
      gloss: new THREE.MeshPhysicalMaterial({
        color: "#151416", metalness: 0.0, roughness: 0.5,
        clearcoat: 0.4, clearcoatRoughness: 0.4, envMapIntensity: 0.8,
      }),
      gold: new THREE.MeshStandardMaterial({ color: "#e6b450", metalness: 1, roughness: 0.28, envMapIntensity: 1.3 }),
      chrome: new THREE.MeshStandardMaterial({ color: "#d9d7db", metalness: 1, roughness: 0.14, envMapIntensity: 1.5 }),
      steel: new THREE.MeshStandardMaterial({ color: "#7e8186", metalness: 1, roughness: 0.4, envMapIntensity: 1 }),
      dark: new THREE.MeshStandardMaterial({ color: "#1c1b1e", metalness: 0.7, roughness: 0.5, envMapIntensity: 0.9 }),
      black: new THREE.MeshStandardMaterial({ color: "#0f0e10", metalness: 0.2, roughness: 0.6 }),
      rubber: new THREE.MeshStandardMaterial({ color: "#121113", metalness: 0, roughness: 0.95 }),
      seat: new THREE.MeshStandardMaterial({ color: "#1a1416", metalness: 0, roughness: 0.78 }),
      // Rider gear: matte fabric, a glossy helmet shell, a dark visor.
      jersey: new THREE.MeshStandardMaterial({ color: "#8a1626", metalness: 0, roughness: 0.78 }),
      pants: new THREE.MeshStandardMaterial({ color: "#17161a", metalness: 0, roughness: 0.72 }),
      boot: new THREE.MeshStandardMaterial({ color: "#211d20", metalness: 0.1, roughness: 0.55 }),
      bone: new THREE.MeshStandardMaterial({ color: "#efe8db", metalness: 0, roughness: 0.5 }),
      helmet: new THREE.MeshPhysicalMaterial({
        color: "#f1ebe0", metalness: 0, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.3,
      }),
      visor: new THREE.MeshPhysicalMaterial({
        color: "#0c0d10", metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6,
      }),
      // Smoked glass: mostly transmissive, with a hard clearcoat so the
      // environment's light strips slide across it as the bike turns.
      glass: new THREE.MeshPhysicalMaterial({
        color: "#8fa1aa", metalness: 0, roughness: 0.03, transmission: 0.86,
        thickness: 0.05, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.01,
        envMapIntensity: 2.6, transparent: true,
      }),
      lamp: new THREE.MeshBasicMaterial({ color: "#fff3d2", toneMapped: false }),
    }),
    []
  );
}
type Mats = ReturnType<typeof useMaterials>;

/** A cylinder stretched between two points. */
function Tube({ a, b, r = 0.024, m }: { a: V3; b: V3; r?: number; m: THREE.Material }) {
  const { pos, quat, len } = useMemo(() => {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const len = dir.length();
    return {
      len,
      pos: va.clone().add(vb).multiplyScalar(0.5),
      quat: new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()),
    };
  }, [a[0], a[1], a[2], b[0], b[1], b[2]]); // eslint-disable-line react-hooks/exhaustive-deps -- by value: callers pass fresh array literals
  return (
    <mesh position={pos} quaternion={quat} material={m} castShadow>
      <cylinderGeometry args={[r, r, len, 18]} />
    </mesh>
  );
}

function Knobs({ m }: { m: Mats }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const N = 44;
  useEffect(() => {
    const d = new THREE.Object3D();
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      d.position.set(Math.cos(t) * 0.38, Math.sin(t) * 0.38, i % 2 ? 0.036 : -0.036);
      d.rotation.set(0, 0, t);
      d.updateMatrix();
      ref.current!.setMatrixAt(i, d.matrix);
    }
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} material={m.rubber} castShadow>
      <boxGeometry args={[0.032, 0.03, 0.052]} />
    </instancedMesh>
  );
}

function Wheel({ x, m, spin }: { x: number; m: Mats; spin: React.RefObject<number> }) {
  const rot = useRef<THREE.Group>(null);
  const spokes = useMemo(() => {
    const out: [V3, V3][] = [];
    for (let i = 0; i < 18; i++) {
      const t = (i / 18) * Math.PI * 2;
      const z = i % 2 ? 0.022 : -0.022;
      out.push([[Math.cos(t) * 0.045, Math.sin(t) * 0.045, z * 1.6], [Math.cos(t + 0.35) * 0.228, Math.sin(t + 0.35) * 0.228, z]]);
    }
    return out;
  }, []);
  useFrame((_, dt) => {
    if (rot.current) rot.current.rotation.z -= (spin.current ?? 0) * Math.min(dt, 1 / 30);
  });
  return (
    <group position={[x, 0.38, 0]}>
      <group ref={rot}>
        <mesh material={m.rubber} castShadow>
          <torusGeometry args={[0.31, 0.078, 24, 80]} />
        </mesh>
        <Knobs m={m} />
        <mesh material={m.dark}>
          <torusGeometry args={[0.236, 0.017, 12, 72]} />
        </mesh>
        {spokes.map(([a, b], i) => (
          <Tube key={i} a={a} b={b} r={0.0045} m={m.steel} />
        ))}
        <mesh material={m.steel} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.042, 0.042, 0.17, 24]} />
        </mesh>
        <mesh material={m.chrome} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.07]}>
          <cylinderGeometry args={[0.135, 0.135, 0.007, 48]} />
        </mesh>
      </group>
    </group>
  );
}

/** A rally rider in full kit, standing in the attack position: weight forward,
    hands on the bars, knees gripping the tank, boots on the pegs. Original
    livery — bordeaux jersey, bone helmet with a gold peak. Faces +X. */
function Rider({ m }: { m: Mats }) {
  const arms: [V3, V3, V3][] = [
    [[0.0, 1.57, 0.2], [0.3, 1.46, 0.28], [0.52, 1.31, 0.33]],
    [[0.0, 1.57, -0.2], [0.3, 1.46, -0.28], [0.52, 1.31, -0.33]],
  ];
  const legs: [V3, V3, V3][] = [
    [[-0.2, 1.12, 0.13], [0.12, 1.0, 0.25], [0.05, 0.66, 0.18]],
    [[-0.2, 1.12, -0.13], [0.12, 1.0, -0.25], [0.05, 0.66, -0.18]],
  ];
  return (
    <group>
      {/* hips + leaning torso */}
      <mesh position={[-0.24, 1.13, 0]} material={m.pants} castShadow><sphereGeometry args={[0.14, 20, 16]} /></mesh>
      <Tube a={[-0.24, 1.13, 0]} b={[0.02, 1.58, 0]} r={0.145} m={m.jersey} />
      {/* a hydration / tool pack on the back */}
      <RoundedBox args={[0.2, 0.26, 0.26]} radius={0.05} position={[-0.17, 1.42, 0]} rotation={[0, 0, 0.5]} material={m.pants} castShadow />
      {/* shoulders + neck */}
      <Tube a={[0.0, 1.58, -0.2]} b={[0.0, 1.58, 0.2]} r={0.08} m={m.jersey} />
      <Tube a={[0.03, 1.6, 0]} b={[0.14, 1.69, 0]} r={0.052} m={m.boot} />

      {/* arms to the grips */}
      {arms.map(([s, e, h], i) => (
        <group key={i}>
          <Tube a={s} b={e} r={0.058} m={m.jersey} />
          <Tube a={e} b={h} r={0.046} m={m.pants} />
          <mesh position={h} material={m.pants} castShadow><sphereGeometry args={[0.055, 14, 12]} /></mesh>
        </group>
      ))}
      {/* legs to the pegs */}
      {legs.map(([h, k, f], i) => (
        <group key={i}>
          <Tube a={h} b={k} r={0.078} m={m.pants} />
          <Tube a={k} b={f} r={0.06} m={m.boot} />
          <RoundedBox args={[0.22, 0.1, 0.12]} radius={0.04} position={[f[0] + 0.05, f[1] - 0.04, f[2]]} material={m.boot} castShadow />
        </group>
      ))}

      {/* helmet: shell, chin bar, dark visor, gold peak */}
      <group position={[0.2, 1.78, 0]}>
        <mesh material={m.helmet} castShadow><sphereGeometry args={[0.135, 24, 20]} /></mesh>
        <RoundedBox args={[0.17, 0.11, 0.22]} radius={0.05} position={[0.07, -0.06, 0]} material={m.helmet} />
        <RoundedBox args={[0.08, 0.1, 0.2]} radius={0.03} position={[0.13, 0.0, 0]} material={m.visor} />
        <RoundedBox args={[0.22, 0.028, 0.28]} radius={0.012} position={[0.07, 0.11, 0]} rotation={[0, 0, 0.26]} material={m.gold} castShadow />
        <mesh position={[-0.02, 0.1, 0]} material={m.red}><boxGeometry args={[0.1, 0.03, 0.2]} /></mesh>
      </group>
    </group>
  );
}

/** The bike's race number on a bone number board, drawn once the display face has loaded. */
function useNumberTexture() {
  const [tex, setTex] = useState<THREE.CanvasTexture | null>(null);
  useEffect(() => {
    let alive = true;
    const draw = () => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 320;
      const g = c.getContext("2d")!;
      g.fillStyle = "#f4efe7";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#e10600";
      g.fillRect(0, 0, c.width, 22);
      const face = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim();
      g.fillStyle = "#0b0a0c";
      g.font = `900 270px ${face || "sans-serif"}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("07", c.width / 2, c.height / 2 + 18); // taste-skill-ignore: the bike's race number, not page index numbering
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      if (alive) setTex(t);
    };
    (document.fonts?.ready ?? Promise.resolve()).then(draw);
    return () => {
      alive = false;
    };
  }, []);
  return tex;
}

/** Soft additive halo so the headlights read as lit without a bloom pass. */
function useGlowTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "rgba(255,244,214,1)");
    r.addColorStop(0.25, "rgba(255,214,150,0.45)");
    r.addColorStop(1, "rgba(255,180,90,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

export type BikeControls = { spin: React.RefObject<number>; glow: React.RefObject<number> };

function ProceduralBike({ spin, glow, reduced }: BikeControls & { reduced: boolean }) {
  const m = useMaterials();
  const numberTex = useNumberTexture();
  const glowTex = useGlowTexture();
  const halos = useRef<THREE.Sprite[]>([]);

  useFrame(() => {
    const g = glow.current ?? 1;
    halos.current.forEach((s) => {
      if (!s) return;
      (s.material as THREE.SpriteMaterial).opacity = 0.55 * g;
      s.scale.setScalar(0.32 + 0.12 * g);
    });
  });

  const plate = numberTex ? (
    <meshStandardMaterial map={numberTex} roughness={0.5} metalness={0} />
  ) : (
    <meshStandardMaterial color="#f4efe7" roughness={0.5} />
  );

  return (
    <group>
      <Rider m={m} />
      <Wheel x={-0.76} m={m} spin={spin} />
      <Wheel x={0.78} m={m} spin={spin} />

      {/* swingarm + chain */}
      <Tube a={[-0.12, 0.57, 0.09]} b={[-0.76, 0.38, 0.09]} r={0.03} m={m.dark} />
      <Tube a={[-0.12, 0.57, -0.09]} b={[-0.76, 0.38, -0.09]} r={0.03} m={m.dark} />
      <Tube a={[-0.04, 0.53, 0.125]} b={[-0.74, 0.47, 0.125]} r={0.008} m={m.black} />
      <Tube a={[-0.04, 0.47, 0.125]} b={[-0.74, 0.29, 0.125]} r={0.008} m={m.black} />
      <mesh material={m.dark} rotation={[Math.PI / 2, 0, 0]} position={[-0.76, 0.38, 0.125]}>
        <cylinderGeometry args={[0.095, 0.095, 0.01, 36]} />
      </mesh>

      {/* fork: dark lowers, gold-anodised stanchions, triple clamps */}
      {[0.1, -0.1].map((z) => (
        <group key={z}>
          <Tube a={[0.78, 0.38, z]} b={[0.66, 0.7, z]} r={0.042} m={m.black} />
          <Tube a={[0.66, 0.7, z]} b={[0.5, 1.13, z]} r={0.03} m={m.gold} />
        </group>
      ))}
      <RoundedBox args={[0.1, 0.05, 0.3]} radius={0.015} position={[0.53, 1.06, 0]} rotation={[0, 0, -0.36]} material={m.dark} />
      <RoundedBox args={[0.1, 0.045, 0.3]} radius={0.015} position={[0.5, 1.14, 0]} rotation={[0, 0, -0.36]} material={m.chrome} />

      {/* frame */}
      <Tube a={[0.5, 1.1, 0.06]} b={[0.2, 0.42, 0.06]} r={0.026} m={m.steel} />
      <Tube a={[0.5, 1.1, -0.06]} b={[0.2, 0.42, -0.06]} r={0.026} m={m.steel} />
      <Tube a={[0.5, 1.09, 0.07]} b={[-0.1, 0.95, 0.07]} r={0.024} m={m.steel} />
      <Tube a={[0.5, 1.09, -0.07]} b={[-0.1, 0.95, -0.07]} r={0.024} m={m.steel} />
      <Tube a={[-0.1, 0.95, 0.08]} b={[-0.12, 0.57, 0.08]} r={0.026} m={m.steel} />
      <Tube a={[-0.1, 0.95, -0.08]} b={[-0.12, 0.57, -0.08]} r={0.026} m={m.steel} />
      <Tube a={[-0.1, 0.96, 0.08]} b={[-0.86, 1.0, 0.08]} r={0.018} m={m.steel} />
      <Tube a={[-0.1, 0.96, -0.08]} b={[-0.86, 1.0, -0.08]} r={0.018} m={m.steel} />

      {/* engine: block, head fins, side cover */}
      <RoundedBox args={[0.46, 0.4, 0.27]} radius={0.05} position={[0.06, 0.62, 0]} material={m.dark} />
      {[0, 1, 2, 3].map((i) => (
        <RoundedBox key={i} args={[0.26, 0.014, 0.3]} radius={0.006} position={[0.12, 0.84 + i * 0.03, 0]} rotation={[0, 0, -0.18]} material={m.steel} />
      ))}
      <mesh material={m.steel} rotation={[Math.PI / 2, 0, 0]} position={[0.03, 0.6, 0.142]}>
        <cylinderGeometry args={[0.12, 0.12, 0.022, 40]} />
      </mesh>
      <mesh material={m.chrome} rotation={[Math.PI / 2, 0, 0]} position={[0.03, 0.6, 0.155]}>
        <cylinderGeometry args={[0.05, 0.05, 0.012, 32]} />
      </mesh>

      {/* rally tank, front pods, shrouds */}
      <RoundedBox args={[0.62, 0.3, 0.46]} radius={0.12} position={[0.15, 1.07, 0]} rotation={[0, 0, -0.06]} material={m.paint} castShadow />
      {[0.18, -0.18].map((z) => (
        <RoundedBox key={z} args={[0.28, 0.4, 0.13]} radius={0.06} position={[0.4, 0.95, z]} rotation={[0, 0, -0.22]} material={m.gloss} castShadow />
      ))}

      {/* seat, tail, number boards */}
      <RoundedBox args={[0.74, 0.085, 0.27]} radius={0.035} position={[-0.43, 1.03, 0]} rotation={[0, 0, 0.04]} material={m.seat} castShadow />
      <RoundedBox args={[0.36, 0.05, 0.21]} radius={0.02} position={[-0.9, 1.07, 0]} rotation={[0, 0, 0.24]} material={m.paint} castShadow />
      <mesh position={[-0.5, 0.86, 0.142]}>
        <planeGeometry args={[0.36, 0.225]} />
        {plate}
      </mesh>
      <mesh position={[-0.5, 0.86, -0.142]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.36, 0.225]} />
        {plate}
      </mesh>

      {/* rally tower, high fender, smoked windscreen */}
      <RoundedBox args={[0.13, 0.36, 0.42]} radius={0.04} position={[0.67, 1.2, 0]} rotation={[0, 0, -0.08]} material={m.paint} castShadow />
      <RoundedBox args={[0.06, 0.3, 0.3]} radius={0.02} position={[0.6, 1.24, 0]} material={m.gloss} />
      {/* a gold pinstripe across the tower and along the tank */}
      <RoundedBox args={[0.135, 0.018, 0.425]} radius={0.006} position={[0.672, 1.07, 0]} rotation={[0, 0, -0.08]} material={m.gold} />
      <RoundedBox args={[0.5, 0.016, 0.47]} radius={0.006} position={[0.15, 0.97, 0]} rotation={[0, 0, -0.06]} material={m.gold} />
      <RoundedBox args={[0.44, 0.04, 0.18]} radius={0.018} position={[0.75, 0.86, 0]} rotation={[0, 0, -0.12]} material={m.gloss} castShadow />
      <RoundedBox args={[0.022, 0.34, 0.4]} radius={0.01} position={[0.645, 1.45, 0]} rotation={[0, 0, 0.34]} material={m.glass} />

      {/* twin headlights with chrome bezels and glow */}
      {[0.078, -0.078].map((z, i) => (
        <group key={z} position={[0.738, 1.19, z]}>
          <mesh material={m.chrome} rotation={[0, 0, -Math.PI / 2]}>
            <torusGeometry args={[0.058, 0.012, 12, 32]} />
          </mesh>
          <mesh material={m.lamp} rotation={[0, 0, -Math.PI / 2]}>
            <cylinderGeometry args={[0.052, 0.052, 0.02, 32]} />
          </mesh>
          <sprite ref={(s) => { if (s) halos.current[i] = s; }} position={[0.04, 0, 0]}>
            <spriteMaterial map={glowTex} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
      ))}

      {/* handlebars, grips, hand guards */}
      <Tube a={[0.46, 1.28, -0.38]} b={[0.46, 1.28, 0.38]} r={0.016} m={m.dark} />
      {[0.33, -0.33].map((z) => (
        <group key={z}>
          <Tube a={[0.46, 1.28, z]} b={[0.46, 1.28, z + Math.sign(z) * 0.07]} r={0.024} m={m.black} />
          <RoundedBox args={[0.14, 0.07, 0.05]} radius={0.02} position={[0.53, 1.29, z]} material={m.red} />
        </group>
      ))}

      {/* exhaust: header, muffler, tip (the steam's emitter) */}
      <Tube a={[0.22, 0.52, 0.12]} b={[-0.12, 0.44, 0.15]} r={0.026} m={m.steel} />
      <Tube a={[-0.12, 0.44, 0.15]} b={[-0.5, 0.8, 0.16]} r={0.026} m={m.steel} />
      <Tube a={[-0.48, 0.79, 0.16]} b={[-0.92, 1.0, 0.16]} r={0.058} m={m.chrome} />
      <Tube a={[-0.92, 1.0, 0.16]} b={[-0.96, 1.02, 0.16]} r={0.045} m={m.black} />
      <Particles mode="steam" count={56} color="#f2ece4" origin={[-0.98, 1.03, 0.16]} reduced={reduced} />
    </group>
  );
}

/** A dropped-in GLB, centred and scaled to the procedural bike's footprint. */
function ModelBike({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  const fitted = useMemo(() => {
    const root = scene.clone(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const s = 2.2 / Math.max(size.x, size.z);
    root.scale.setScalar(s);
    const b2 = new THREE.Box3().setFromObject(root);
    const c = b2.getCenter(new THREE.Vector3());
    root.position.set(-c.x, -b2.min.y, -c.z);
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    return root;
  }, [scene]);
  return <primitive object={fitted} />;
}

/** Uses /models/bike.glb when one exists, otherwise the procedural bike. */
function useModelUrl() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(MODEL_URL, { method: "HEAD" })
      .then((r) => {
        if (alive && r.ok && !(r.headers.get("content-type") ?? "").includes("text/html")) setUrl(MODEL_URL);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return url;
}

export default function RallyBike(props: BikeControls & { reduced: boolean }) {
  const url = useModelUrl();
  const procedural = <ProceduralBike {...props} />;
  if (!url) return procedural;
  return (
    <Suspense fallback={procedural}>
      <ModelBike url={url} />
    </Suspense>
  );
}
