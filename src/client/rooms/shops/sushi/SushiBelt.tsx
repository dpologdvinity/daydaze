// The sushi conveyor: plates instanced along the counter's belt, moving with
// the round's clock. Each plate is in its price tier's color, some wear a clear
// dome cover, and each carries its piece of sushi in the kind's own color. The
// belt's ends slide under the covers SushiBar builds, so plates emerge and
// vanish out of sight like a real loop. Positions and kinds come from
// src/game/minigames/sushiCatch.ts; the belt's y and z from ./plates.ts. This
// component also ticks the round's clock each frame (./session.ts `tick`).
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import { useFitted } from "../../shared/Prop.tsx";
import { useEndOnUnmount } from "../../shared/useNow.ts";
import * as THREE from "three";
import {
  BELT,
  onBelt,
  plateKind,
  plateX,
  PLATES,
  ROUND_SECONDS,
  SEAT_X,
} from "../../../../game/minigames/sushiCatch.ts";
import { leave, secondsIn, sushi, tick } from "./session.ts";
import { BELT_Y, BELT_Z, PLATE_D, plateColor } from "./plates.ts";

/** World meters per game unit: the belt's game length `BELT` maps to the counter's 6 m. */
const K = 6 / BELT;
/** Instances per mesh: every plate that can be on the belt at once, plus two spare. */
const MAX = Math.ceil(BELT / 0.8) + 2;
/** Per-kind colors for the piece of sushi and for the plate (its price tier), indexed like PLATES. */
const COLORS = PLATES.map((p) => new THREE.Color(p.color));
const PLATE_COLORS = PLATES.map((p) => new THREE.Color(plateColor(p.id)));
/** Scratch matrices reused every frame (no allocation in useFrame); `hidden` collapses an unused instance. */
const m = new THREE.Matrix4();
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);

/**
 * The conveyor along the counter: plates, each with its piece of sushi in
 * the plate's color, riding left to right. Out of a round it idles at the
 * starting speed; in one it is the round's own belt.
 */
export function SushiBelt(): JSX.Element {
  return (
    <Suspense fallback={null}>
      <Belt />
    </Suspense>
  );
}

/**
 * The instanced plates, sushi pieces and domes. Each frame it ticks the round,
 * picks the round's time (or a 20 s idle loop outside a round), and rewrites
 * the matrices of the plates currently on the belt; taken plates are hidden.
 * The dome and cover are created here and not disposed on unmount.
 */
function Belt(): JSX.Element {
  const plates = useRef<THREE.InstancedMesh>(null);
  const pieces = useRef<THREE.InstancedMesh>(null);
  const lids = useRef<THREE.InstancedMesh>(null);
  const plate = useFitted("sushi-Environment_Plate", {
    width: PLATE_D,
    depth: PLATE_D,
    height: 0.04,
  });
  const food = useFitted("sushi-Food_SalmonNigiri", {
    width: 0.12,
    depth: 0.08,
    height: 0.06,
  });
  // a clear dome: a half sphere, one per covered plate
  const dome = useMemo(
    () => new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    [],
  );
  const cover = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e8f4f4",
        roughness: 0.05,
        metalness: 0.1,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      dome.dispose();
      cover.dispose();
    },
    [dome, cover],
  );
  // `tick` only runs here, so a round must not outlive the belt: reset the
  // store on a real unmount. The shared hook defers the reset a microtask so
  // StrictMode's simulated unmount (which lands after a click that started a
  // round before the belt's models loaded) does not end the round at once.
  useEndOnUnmount(leave, sushi);
  useFrame(() => {
    const p = plates.current;
    const q = pieces.current;
    const l = lids.current;
    if (!p || !q || !l) return;
    const now = performance.now();
    tick(now);
    const s = sushi.get();
    const t = s.on
      ? Math.min(secondsIn(now), ROUND_SECONDS)
      : (now / 1000) % 20;
    const seed = s.on ? s.round.seed : 1;
    const { first, last } = onBelt(t);
    let i = 0;
    for (let n = first; n <= last && i < MAX; n++, i++) {
      const gone = s.on && s.round.taken.includes(n);
      if (gone) {
        p.setMatrixAt(i, hidden);
        q.setMatrixAt(i, hidden);
        l.setMatrixAt(i, hidden);
        continue;
      }
      const x = plateX(n, t) * K;
      m.makeTranslation(x, BELT_Y, BELT_Z);
      p.setMatrixAt(i, m);
      m.makeTranslation(x, BELT_Y + 0.035, BELT_Z);
      q.setMatrixAt(i, m);
      // every third plate wears a cover
      if (n % 3 === 0) {
        m.makeScale(0.17, 0.1, 0.17).setPosition(x, BELT_Y + 0.03, BELT_Z);
        l.setMatrixAt(i, m);
      } else l.setMatrixAt(i, hidden);
      const kind = PLATES.findIndex((k) => k.id === plateKind(seed, n));
      const c = COLORS[kind];
      if (c) q.setColorAt(i, c);
      const pc = PLATE_COLORS[kind];
      if (pc) p.setColorAt(i, pc);
    }
    for (; i < MAX; i++) {
      p.setMatrixAt(i, hidden);
      q.setMatrixAt(i, hidden);
      l.setMatrixAt(i, hidden);
    }
    p.instanceMatrix.needsUpdate = true;
    q.instanceMatrix.needsUpdate = true;
    l.instanceMatrix.needsUpdate = true;
    if (q.instanceColor) q.instanceColor.needsUpdate = true;
    if (p.instanceColor) p.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      {/* your spot, marked on the counter's lip in front of the belt */}
      <mesh position={[SEAT_X * K, 0.768, -0.54]}>
        <boxGeometry args={[0.5, 0.008, 0.02]} />
        <meshBasicMaterial color="#ffd166" />
      </mesh>
      <instancedMesh
        ref={plates}
        args={[plate.geometry, plate.material, MAX]}
        frustumCulled={false}
      ></instancedMesh>
      <instancedMesh
        ref={pieces}
        args={[food.geometry, food.material, MAX]}
        frustumCulled={false}
      ></instancedMesh>
      <instancedMesh
        ref={lids}
        args={[dome, cover, MAX]}
        frustumCulled={false}
      ></instancedMesh>
    </group>
  );
}
