"use client";

import * as THREE from "three";
import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";

// One GPU points system, two behaviours:
//  - "steam": rises and swells from an emitter (the exhaust tip), then fades.
//  - "dust":  a thin stream of sand drifting across the frame, wrapping round.
// Each point is a soft round sprite; nothing here allocates per frame.
//
// Render stays pure: the buffers are allocated zero-filled, and all the
// randomness happens on the first frame. Every mutation goes through a ref.

// aSize is in world units. uPx converts a world unit at depth 1 into
// framebuffer pixels (from the camera's field of view and the canvas height),
// so a 0.3-unit steam puff is drawn 0.3 units wide at any screen size.
const vertex = /* glsl */ `
  uniform float uPx;
  attribute float aAlpha;
  attribute float aSize;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPx / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(uColor, a * a * vAlpha);
  }
`;

type Props = {
  mode: "steam" | "dust";
  count: number;
  color: string;
  origin?: [number, number, number];
  reduced?: boolean;
};
type Sim = { vel: Float32Array; age: Float32Array; life: Float32Array };

export default function Particles({ mode, count, color, origin = [0, 0, 0], reduced = false }: Props) {
  const points = useRef<THREE.Points>(null);
  const sim = useRef<Sim | null>(null);

  const buffers = useMemo(
    () => ({ pos: new Float32Array(count * 3), alpha: new Float32Array(count), size: new Float32Array(count) }),
    [count]
  );

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: { uColor: { value: new THREE.Color(color) }, uPx: { value: 1000 } },
        transparent: true,
        depthWrite: false,
        blending: mode === "steam" ? THREE.NormalBlending : THREE.AdditiveBlending,
      }),
    [color, mode]
  );

  const height = useThree((s) => s.size.height);
  const dpr = useThree((s) => s.viewport.dpr);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;

  useFrame((_, rawDt) => {
    const pts = points.current;
    if (!pts) return;
    const geo = pts.geometry;
    const pos = geo.attributes.position.array as Float32Array;
    const alpha = geo.attributes.aAlpha.array as Float32Array;
    const size = geo.attributes.aSize.array as Float32Array;
    (pts.material as THREE.ShaderMaterial).uniforms.uPx.value = (height * dpr * 0.5) / Math.tan((camera.fov * Math.PI) / 360);

    // First frame: seed every particle. Steam is born at the exhaust and
    // pre-advanced by its age, so the plume is already flowing.
    if (!sim.current) {
      const s: Sim = { vel: new Float32Array(count * 3), age: new Float32Array(count), life: new Float32Array(count) };
      for (let i = 0; i < count; i++) {
        const j = i * 3;
        s.life[i] = mode === "steam" ? 2.2 + Math.random() * 1.4 : 1;
        s.age[i] = Math.random() * s.life[i];
        if (mode === "steam") {
          s.vel[j] = -0.18 - Math.random() * 0.12;
          s.vel[j + 1] = 0.22 + Math.random() * 0.18;
          s.vel[j + 2] = (Math.random() - 0.5) * 0.08;
          pos[j] = origin[0] + s.vel[j] * s.age[i];
          pos[j + 1] = origin[1] + s.vel[j + 1] * s.age[i];
          pos[j + 2] = origin[2] + s.vel[j + 2] * s.age[i];
        } else {
          pos[j] = (Math.random() - 0.5) * 9;
          pos[j + 1] = Math.random() * 1.6;
          pos[j + 2] = (Math.random() - 0.5) * 4;
          s.vel[j] = -(0.18 + Math.random() * 0.4);
          size[i] = 0.004 + Math.random() * 0.009; // grains: a few pixels across
          alpha[i] = 0.25 + Math.random() * 0.5;
        }
      }
      sim.current = s;
    }

    const { vel, age, life } = sim.current;
    const dt = Math.min(rawDt, 1 / 30);
    for (let i = 0; i < count; i++) {
      const j = i * 3;
      if (mode === "steam") {
        age[i] += reduced ? 0 : dt;
        if (age[i] >= life[i]) {
          age[i] = 0;
          pos[j] = origin[0] + (Math.random() - 0.5) * 0.04;
          pos[j + 1] = origin[1] + (Math.random() - 0.5) * 0.04;
          pos[j + 2] = origin[2] + (Math.random() - 0.5) * 0.04;
          vel[j] = -0.18 - Math.random() * 0.12; // trails behind the bike
          vel[j + 1] = 0.22 + Math.random() * 0.18; // and rises
          vel[j + 2] = (Math.random() - 0.5) * 0.08;
        }
        const t = age[i] / life[i];
        pos[j] += vel[j] * dt;
        pos[j + 1] += vel[j + 1] * dt;
        pos[j + 2] += vel[j + 2] * dt;
        vel[j + 1] *= 0.992;
        size[i] = 0.05 + t * 0.32; // a puff swells from 5 cm to ~37 cm as it rises
        // fade in fast, out slowly: steam, not smoke. Frozen steam reads as a
        // smudge, so under reduced motion the plume is simply not drawn.
        alpha[i] = reduced ? 0 : Math.min(1, t * 6) * (1 - t) * 0.22;
      } else if (!reduced) {
        pos[j] += vel[j] * dt;
        age[i] += dt;
        pos[j + 1] += Math.sin(age[i]) * 0.0009;
        if (pos[j] < -4.5) pos[j] = 4.5;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
  });

  return (
    <points ref={points} material={material} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.pos, 3]} />
        <bufferAttribute attach="attributes-aAlpha" args={[buffers.alpha, 1]} />
        <bufferAttribute attach="attributes-aSize" args={[buffers.size, 1]} />
      </bufferGeometry>
    </points>
  );
}
