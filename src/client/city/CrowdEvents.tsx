// The city's two crowd events, drawn on their shared clocks: the flash mob in
// Downtown Plaza (strangers run in from the edges, fall into one dance, and
// scatter) and the celebrity sighting (a gold-lit star strolls across the
// plaza and fans stream in to ring her). Each figure is one instanced
// capsule plus one instanced head, so a whole crowd is a handful of draw
// calls; nothing is allocated per frame and no real light is added (the
// glow is emissive). Schedules: game/city/flashMob.ts and celebrity.ts.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  CELEBRITY_FANS,
  CELEBRITY_LENGTH,
  CELEBRITY_SLOT,
  celebrityInto,
  celebrityWhere,
} from "../../game/city/celebrity.ts";
import {
  FLASHMOB_DANCERS,
  FLASHMOB_LENGTH,
  FLASHMOB_SLOT,
  flashMobInto,
  flashMobSpot,
} from "../../game/city/flashMob.ts";
import { hash } from "../../game/city/hash.ts";
import { hdr } from "../rooms/shared/materials.ts";
import { useReducedMotion } from "../motion.ts";
import { celebrityClock, flashMobClock } from "./eventClocks.ts";

const SHIRTS = [
  "#ff4fb3",
  "#4fe3ff",
  "#ffd84f",
  "#9b6bff",
  "#5ee6a0",
  "#ff8a4f",
  "#f4f0ff",
  "#3a7bff",
] as const;
const SKINS = ["#f3d4c4", "#d9a88a", "#94603f", "#633c29"] as const;

/** The star's place this frame (reused: nothing is allocated per frame). */
const starAt: [number, number] = [0, 0];
const scratch = {
  o: new THREE.Object3D(),
  c: new THREE.Color(),
};

/** Smooth 0..1 ramp. */
const ramp = (k: number): number => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};

/** A crowd of `count` figures: bodies and heads as two instanced meshes that
 * share one transform per figure (the head's geometry sits at head height). */
function useCrowd(count: number) {
  const crowd = useMemo(() => {
    const body = new THREE.CapsuleGeometry(0.22, 0.7, 4, 8);
    body.translate(0, 0.7, 0);
    const head = new THREE.SphereGeometry(0.17, 10, 8);
    head.translate(0, 1.5, 0);
    const bodies = new THREE.InstancedMesh(
      body,
      new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      count,
    );
    const heads = new THREE.InstancedMesh(
      head,
      new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      count,
    );
    for (let i = 0; i < count; i++) {
      bodies.setColorAt(i, scratch.c.set(SHIRTS[i % SHIRTS.length]));
      heads.setColorAt(i, scratch.c.set(SKINS[(i * 3) % SKINS.length]));
    }
    for (const m of [bodies, heads]) {
      m.visible = false;
      m.frustumCulled = false;
    }
    return { bodies, heads };
  }, [count]);
  useEffect(
    () => () => {
      crowd.bodies.dispose();
      crowd.heads.dispose();
      for (const m of [crowd.bodies, crowd.heads]) {
        m.geometry.dispose();
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    },
    [crowd],
  );
  return crowd;
}

/** Puts figure `i` at (x, y, z), turned `yaw`, leaning `roll`, `size` big. */
function place(
  crowd: ReturnType<typeof useCrowd>,
  i: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  roll: number,
  size: number,
): void {
  const { o } = scratch;
  o.position.set(x, y, z);
  o.rotation.set(0, yaw, roll);
  o.scale.setScalar(size);
  o.updateMatrix();
  crowd.bodies.setMatrixAt(i, o.matrix);
  crowd.heads.setMatrixAt(i, o.matrix);
}

function commit(crowd: ReturnType<typeof useCrowd>, on: boolean): void {
  crowd.bodies.visible = on;
  crowd.heads.visible = on;
  if (!on) return;
  crowd.bodies.instanceMatrix.needsUpdate = true;
  crowd.heads.instanceMatrix.needsUpdate = true;
}

/** Seconds the mob takes to run in, and to scatter at the end. */
const GATHER = 12;
const SCATTER = 10;
/** Dance floor grid: columns and the spacing between dancers, meters. */
const COLS = 4;
const GAP = 1.5;
/** How far out the mob's members start and end, meters. */
const EDGE = 13;
/** Beats per second (120 bpm). */
const BEAT = 2;

/** The flash mob: sixteen dancers in a 4x4 block on a glowing floor. */
function FlashMob() {
  const calm = useReducedMotion();
  const crowd = useCrowd(FLASHMOB_DANCERS);
  const floor = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = flashMobClock();
    const into = flashMobInto(t);
    if (into === null) {
      commit(crowd, false);
      if (floor.current) floor.current.visible = false;
      return;
    }
    const slot = Math.floor(t / FLASHMOB_SLOT);
    const [sx, sz] = flashMobSpot(slot);
    const gather = ramp(into / GATHER);
    const scatter = ramp((into - (FLASHMOB_LENGTH - SCATTER)) / SCATTER);
    const form = gather * (1 - scatter);
    const rows = FLASHMOB_DANCERS / COLS;
    for (let k = 0; k < FLASHMOB_DANCERS; k++) {
      const col = k % COLS;
      const row = Math.floor(k / COLS);
      const fx = (col - (COLS - 1) / 2) * GAP;
      const fz = (row - (rows - 1) / 2) * GAP;
      const a = hash(slot, k, 1.3) * Math.PI * 2;
      const ex = Math.cos(a) * EDGE;
      const ez = Math.sin(a) * EDGE;
      const beat = calm
        ? 0
        : Math.abs(Math.sin(into * Math.PI * BEAT + row * 0.5));
      place(
        crowd,
        k,
        sx + ex + (fx - ex) * form,
        form > 0.95 ? beat * 0.2 : 0,
        sz + ez + (fz - ez) * form,
        // dancers face the avenue (south, -z) once formed, their way in before
        form > 0.95 ? Math.PI : Math.atan2(-ex, -ez),
        form > 0.95 && !calm ? Math.sin(into * Math.PI * BEAT) * 0.12 : 0,
        Math.min(1, 0.4 + form * 2),
      );
    }
    commit(crowd, true);
    const f = floor.current;
    if (f) {
      f.visible = form > 0.1;
      f.position.set(sx, 0.15, sz);
      f.scale.setScalar(form);
    }
  });
  return (
    <>
      <primitive object={crowd.bodies} />
      <primitive object={crowd.heads} />
      <mesh ref={floor} rotation-x={-Math.PI / 2} visible={false}>
        <circleGeometry args={[5.5, 32]} />
        <meshBasicMaterial
          color={hdr("#ff4fb3", 1.4)}
          transparent
          opacity={0.45}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>
    </>
  );
}

/** Seconds between one fan arriving and the next, and each fan's run-in. */
const FAN_EVERY = 3.5;
const FAN_RUN = 6;
/** Fans leave over the last seconds. */
const FAN_LEAVE = 10;

/** The celebrity: a tall gold figure under a beam of light, fans arriving
 * one by one to ring her. */
function Celebrity() {
  const calm = useReducedMotion();
  const crowd = useCrowd(CELEBRITY_FANS);
  const star = useRef<THREE.Group>(null);
  const star1 = useMemo(() => {
    const body = new THREE.CapsuleGeometry(0.22, 0.7, 4, 8);
    body.translate(0, 0.7, 0);
    const head = new THREE.SphereGeometry(0.17, 10, 8);
    head.translate(0, 1.5, 0);
    return { body, head };
  }, []);
  useEffect(
    () => () => {
      star1.body.dispose();
      star1.head.dispose();
    },
    [star1],
  );
  useFrame(() => {
    const t = celebrityClock();
    const into = celebrityInto(t);
    const g = star.current;
    if (into === null) {
      commit(crowd, false);
      if (g) g.visible = false;
      return;
    }
    const slot = Math.floor(t / CELEBRITY_SLOT);
    const [cx, cz] = celebrityWhere(slot, into, starAt);
    if (g) {
      g.visible = true;
      g.position.set(cx, 0, cz);
    }
    const leave = ramp((into - (CELEBRITY_LENGTH - FAN_LEAVE)) / FAN_LEAVE);
    for (let k = 0; k < CELEBRITY_FANS; k++) {
      const arrive = ramp((into - 4 - k * FAN_EVERY) / FAN_RUN) * (1 - leave);
      const a = (k / CELEBRITY_FANS) * Math.PI * 2 + hash(slot, k, 2.1) * 0.4;
      const r = 2.4 + hash(slot, k, 3.7) * 1.6;
      const far = 16;
      const rr = r + (far - r) * (1 - arrive);
      const sway = calm ? 0 : Math.sin(into * 3 + k) * 0.06;
      place(
        crowd,
        k,
        cx + Math.cos(a) * rr,
        0,
        cz + Math.sin(a) * rr,
        // face the star
        Math.atan2(-Math.cos(a), -Math.sin(a)),
        sway,
        arrive > 0.01 ? 1 : 0,
      );
    }
    commit(crowd, true);
  });
  return (
    <>
      <primitive object={crowd.bodies} />
      <primitive object={crowd.heads} />
      <group ref={star} visible={false}>
        <mesh geometry={star1.body} scale={1.3}>
          <meshStandardMaterial
            color="#ffd84f"
            emissive="#ffb000"
            emissiveIntensity={0.6}
            roughness={0.3}
            metalness={0.4}
          />
        </mesh>
        <mesh geometry={star1.head} scale={1.3}>
          <meshStandardMaterial color="#f3d4c4" roughness={0.6} />
        </mesh>
        {/* the beam: an open cone of light over her, glowing not lit */}
        <mesh position={[0, 4, 0]}>
          <cylinderGeometry args={[0.5, 2.2, 8, 20, 1, true]} />
          <meshBasicMaterial
            color={hdr("#ffe9a0", 1.6)}
            transparent
            opacity={0.22}
            side={THREE.DoubleSide}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
      </group>
    </>
  );
}

/** Both crowd events; each hides itself outside its run. */
export function CrowdEvents() {
  return (
    <>
      <FlashMob />
      <Celebrity />
    </>
  );
}
