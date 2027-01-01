// The city's two crowd events, drawn on their shared clocks: the flash mob in
// Downtown Plaza (strangers run in from the edges, fall into one dance, and
// scatter) and the celebrity sighting (a gold-lit star strolls across the
// plaza and fans stream in to ring her). The crowd's figures are instanced
// capsules with a head and two arms each, so a whole crowd is a handful of
// draw calls (a doll per person would blow the low tier's budget; the
// city's pedestrians only get dolls when near, and the queues bake theirs);
// the star herself is a real Doll so she reads as the one person who matters.
// The frame loops reuse module-level scratch objects, and the collision step
// (`stepNpcBody`/`stepNpcActor`) writes into a shared out pair, so the figures
// add no result pair per frame. No real light is
// added (the glow is unlit). Schedules: game/city/events/flashMob.ts and
// celebrity.ts; clocks: eventClocks.ts.

import { useFrame } from "@react-three/fiber";
import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import {
  npcSpawnClear,
  registerNpcInstances,
  stepNpcBody,
  stepNpcActor,
} from "../../world/npcSolids.ts";
import {
  CELEBRITY_FANS,
  CELEBRITY_LENGTH,
  CELEBRITY_SLOT,
  CELEBRITY_WALK,
  celebrityInto,
  celebrityWhere,
} from "../../../game/city/events/celebrity.ts";
import {
  FLASHMOB_DANCERS,
  FLASHMOB_LENGTH,
  FLASHMOB_SLOT,
  flashMobInto,
  flashMobSpot,
} from "../../../game/city/events/flashMob.ts";
import { ARM_SPREAD, armOutward } from "../../../game/city/events/crowdArm.ts";
import { CITY_AREA } from "../../../game/city/layout.ts";
import {
  createNpcBody,
  npcOccupies,
  type NpcBody,
} from "../../../game/core/npcBodies.ts";
import { getCityStatics } from "../cityStaticStore.ts";
import { hash } from "../../../game/city/hash.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { Doll } from "../../avatar/Doll.tsx";
import { hdr } from "../../rooms/shared/materials.ts";
import { useReducedMotion } from "../../motion.ts";
import { celebrityClock, flashMobClock } from "./eventClocks.ts";
import { ColdCrowd, type CrowdSpot } from "../../world/ColdCrowd.tsx";

/** Fans and dancers wear no pink or gold: those are the floor's and the star's. */
const SHIRTS = [
  "#4fe3ff",
  "#9b6bff",
  "#5ee6a0",
  "#ff8a4f",
  "#f4f0ff",
  "#3a7bff",
  "#2a2440",
  "#c8433b",
] as const;
const SKINS = ["#f3d4c4", "#d9a88a", "#94603f", "#633c29"] as const;

/** The star's scripted place this frame (reused, written by `celebrityWhere`). */
const starAt: [number, number] = [0, 0];
/** Where her stroll ends, used only to work out her heading. */
const routeEnd: [number, number] = [0, 0];
const scratch = {
  o: new THREE.Object3D(),
  c: new THREE.Color(),
  /** An arm on a figure's shoulder: `pivot` places the figure and `arm`
   * swings from the shoulder, so arm matrices follow the lean and the turn. */
  pivot: new THREE.Object3D(),
  arm: new THREE.Object3D(),
};
scratch.pivot.add(scratch.arm);

/** Scratch [x, z] pairs for one figure's collision step (current and goal). */
const eventFrom: [number, number] = [0, 0];
const eventGoal: [number, number] = [0, 0];
/** Out pair for the collision step, shared by every figure and the star. */
const eventNext: [number, number] = [0, 0];
/** Arm angle (radians from straight down) hanging at the side, and raised up and out. */
const ARM_DOWN = 0.15;
const ARM_UP = 2.5;

/** The two arm indices (0 left, 1 right), as a constant so the per-figure loop allocates nothing. */
const ARM_SIDES = [0, 1] as const;

/** Smooth 0..1 ramp. */
const ramp = (k: number): number => {
  const x = Math.min(1, Math.max(0, k));
  return x * x * (3 - 2 * x);
};

/**
 * A crowd of `count` figures: bodies and heads as two instanced meshes that
 * share one transform per figure (the head's geometry sits at head height),
 * plus two arm instances per figure. `physical` holds each figure's collision
 * body, `active` marks which are in the world (spawned clear of obstacles),
 * `yaw` their live facing, and `people` the active bodies (for mutual
 * blocking). Registers the bodies with the NPC solids for the player to bump.
 */
function useCrowd(count: number, kind: "flashmob" | "celebrity") {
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
    const armGeo = new THREE.CapsuleGeometry(0.06, 0.45, 3, 6);
    armGeo.translate(0, -0.3, 0);
    const arms = new THREE.InstancedMesh(
      armGeo,
      new THREE.MeshStandardMaterial({ roughness: 0.6, color: "#d9a88a" }),
      count * 2,
    );
    for (let i = 0; i < count; i++) {
      bodies.setColorAt(i, scratch.c.set(SHIRTS[i % SHIRTS.length]));
      heads.setColorAt(i, scratch.c.set(SKINS[(i * 3) % SKINS.length]));
    }
    for (const m of [bodies, heads, arms]) {
      m.visible = false;
      m.frustumCulled = false;
    }
    const people: NpcBody[] = [];
    return {
      bodies,
      heads,
      arms,
      physical: Array.from({ length: count }, (_, i) =>
        createNpcBody(`${kind}-${i}`, 0, 0, 0),
      ),
      active: new Uint8Array(count),
      // each figure's live facing, for the way her sneeze carries (CrowdCold)
      yaw: new Float32Array(count),
      people,
    };
  }, [count, kind]);
  useEffect(
    () => () => {
      for (const m of [crowd.bodies, crowd.heads, crowd.arms]) {
        m.dispose();
        m.geometry.dispose();
        if (!Array.isArray(m.material)) m.material.dispose();
      }
    },
    [crowd],
  );
  useLayoutEffect(
    () => registerNpcInstances(crowd.bodies, 1.8, "event", crowd.physical),
    [crowd],
  );
  return crowd;
}

/**
 * Puts figure `i` at (x, y, z), turned `yaw`, leaning `roll`, `size` big (0
 * hides it and frees its body), its left arm (at local +x; a figure faces +z)
 * and its right arm (at -x) raised `left` and `right` of the way (0 to 1). (x, z) is the goal:
 * the figure walks there under collision at up to 3.5 m/s, capped at 0.25 m
 * a frame (`dt` seconds), so the drawn spot can lag it. A figure that cannot
 * spawn clear is skipped (size 0) and retried next frame.
 */
function place(
  crowd: ReturnType<typeof useCrowd>,
  i: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  roll: number,
  size: number,
  left: number,
  right: number,
  dt: number,
): void {
  const body = crowd.physical[i];
  if (size > 0) {
    eventGoal[0] = x;
    eventGoal[1] = z;
    const statics = getCityStatics();
    if (!crowd.active[i]) {
      if (
        npcSpawnClear(CITY_AREA, statics, eventGoal, y) &&
        !npcOccupies(crowd.people, eventGoal, y)
      ) {
        crowd.active[i] = 1;
        body.shape.cx = x;
        body.shape.cz = z;
        crowd.people.push(body);
      } else size = 0;
    } else {
      eventFrom[0] = body.shape.cx;
      eventFrom[1] = body.shape.cz;
      const next = stepNpcBody(
        body,
        CITY_AREA,
        statics,
        eventFrom,
        eventGoal,
        y,
        Math.min(0.25, 3.5 * dt),
        crowd.people,
        eventNext,
      );
      x = next[0];
      z = next[1];
    }
  } else if (crowd.active[i]) {
    crowd.active[i] = 0;
    const index = crowd.people.indexOf(body);
    if (index >= 0) crowd.people.splice(index, 1);
  }
  crowd.yaw[i] = yaw;
  const { o, pivot, arm } = scratch;
  o.position.set(x, y, z);
  o.rotation.set(0, yaw, roll);
  o.scale.setScalar(size);
  o.updateMatrix();
  crowd.bodies.setMatrixAt(i, o.matrix);
  crowd.heads.setMatrixAt(i, o.matrix);
  pivot.position.set(x, y, z);
  pivot.rotation.set(0, yaw, roll);
  pivot.scale.setScalar(size);
  for (const side of ARM_SIDES) {
    const lift = side === 0 ? left : right;
    const sign = armOutward(side);
    arm.position.set(sign * ARM_SPREAD, 1.15, 0);
    arm.rotation.set(0, 0, sign * (ARM_DOWN + (ARM_UP - ARM_DOWN) * lift));
    pivot.updateMatrixWorld(true);
    crowd.arms.setMatrixAt(i * 2 + side, arm.matrixWorld);
  }
}

/** Shows or hides the crowd; hiding also releases every body. Uploads matrices when shown. */
function commit(crowd: ReturnType<typeof useCrowd>, on: boolean): void {
  crowd.bodies.visible = on;
  crowd.heads.visible = on;
  crowd.arms.visible = on;
  if (!on) {
    crowd.active.fill(0);
    crowd.people.length = 0;
    return;
  }
  crowd.bodies.instanceMatrix.needsUpdate = true;
  crowd.heads.instanceMatrix.needsUpdate = true;
  crowd.arms.instanceMatrix.needsUpdate = true;
}

/**
 * Event figures in the cold sim: a figure counts while it stands in the
 * event, at its physical body's live spot, so dancers and fans can catch,
 * spread, sneeze and cough like anyone else (ColdCrowd).
 */
function CrowdCold({
  crowd,
  prefix,
}: {
  crowd: ReturnType<typeof useCrowd>;
  prefix: string;
}) {
  const spotAt = useCallback(
    (i: number, out: CrowdSpot): boolean => {
      if (!crowd.active[i]) return false;
      const body = crowd.physical[i];
      out.x = body.shape.cx;
      out.y = body.baseY;
      out.z = body.shape.cz;
      out.yaw = crowd.yaw[i];
      return true;
    },
    [crowd],
  );
  return (
    <ColdCrowd
      prefix={prefix}
      count={crowd.physical.length}
      spotAt={spotAt}
      female={eventFemale}
    />
  );
}

/** Event figures alternate female and male sneeze recordings (even index: female). */
const eventFemale = (i: number): boolean => i % 2 === 0;

/** Seconds the mob takes to run in, and to scatter at the end. */
const GATHER = 12;
const SCATTER = 10;
/** Dance floor grid: columns, and the spacing between dancers in meters. */
const COLS = 4;
const GAP = 1.5;
/** How far out the mob's members start and end, meters. */
const EDGE = 13;
/** Beats per second (120 bpm). */
const BEAT = 2;

/** The flash mob: `FLASHMOB_DANCERS` (16) dancers in a 4x4 block on a glowing floor. */
function FlashMob() {
  const calm = useReducedMotion();
  const crowd = useCrowd(FLASHMOB_DANCERS, "flashmob");
  const floor = useRef<THREE.Mesh>(null);
  // each dancer's way in from the edge, worked out once per occurrence
  const edge = useMemo(
    () => ({
      slot: -1,
      ex: new Float32Array(FLASHMOB_DANCERS),
      ez: new Float32Array(FLASHMOB_DANCERS),
    }),
    [],
  );
  useFrame((_, dt) => {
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
    if (edge.slot !== slot) {
      edge.slot = slot;
      for (let k = 0; k < FLASHMOB_DANCERS; k++) {
        const a = hash(slot, k, 1.3) * Math.PI * 2;
        edge.ex[k] = Math.cos(a) * EDGE;
        edge.ez[k] = Math.sin(a) * EDGE;
      }
    }
    const rows = FLASHMOB_DANCERS / COLS;
    for (let k = 0; k < FLASHMOB_DANCERS; k++) {
      const col = k % COLS;
      const row = Math.floor(k / COLS);
      const fx = (col - (COLS - 1) / 2) * GAP;
      const fz = (row - (rows - 1) / 2) * GAP;
      const ex = edge.ex[k];
      const ez = edge.ez[k];
      const phase = into * Math.PI * BEAT + k * 0.9;
      const beat = calm ? 0 : Math.abs(Math.sin(phase));
      // arms alternate up and down on the beat, so even one frame reads as
      // dancing (calm: a held pose, one arm up, by dancer)
      const swing = calm ? k % 2 : 0.5 + 0.5 * Math.sin(phase);
      const dancing = form > 0.95;
      place(
        crowd,
        k,
        sx + ex + (fx - ex) * form,
        dancing ? beat * 0.25 : 0,
        sz + ez + (fz - ez) * form,
        // dancers face -z (north) once formed, their way in before
        dancing ? Math.PI : Math.atan2(-ex, -ez),
        dancing && !calm ? Math.sin(phase) * 0.22 : 0,
        Math.min(1, 0.4 + form * 2),
        dancing ? swing : 0,
        dancing ? 1 - swing : 0,
        dt,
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
      <primitive object={crowd.arms} />
      <CrowdCold crowd={crowd} prefix="flashmob" />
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

/** Seconds between one fan setting off and the next. */
const FAN_EVERY = 3.5;
/** Seconds each fan takes to run in. */
const FAN_RUN = 6;
/** Fans leave over the last seconds. */
const FAN_LEAVE = 10;

/** The star's look: a gold-sequined doll, unmistakable among the capsule fans. */
const STAR_LOOK: Look = {
  skin: "#c49b72",
  hairStyle: "waves",
  hairColor: "#1b1014",
  outfit: "sequin-slip",
  outfitColor: "#ffd84f",
  body: "feminine",
  lips: "lips-hot-pink-glam",
  brows: "brows-feathered-honey",
  shadow: "#8a5a3c",
};

/** The celebrity sighting: a doll in a gold gown under a beam of light, fans arriving
 * one by one to ring her, arms up with their phones. The doll mounts only
 * while the sighting is on, so the city carries no extra doll the rest of
 * the time. */
function Celebrity() {
  const calm = useReducedMotion();
  const crowd = useCrowd(CELEBRITY_FANS, "celebrity");
  const star = useRef<THREE.Group>(null);
  const walking = useMemo(() => ({ current: { speed: 0 } }), []);
  const [on, setOn] = useState(false);
  const physical = useRef<{
    slot: number;
    active: boolean;
    at: [number, number];
  }>({ slot: -1, active: false, at: [0, 0] });
  // each fan's place in the ring, worked out once per occurrence
  const ring = useMemo(
    () => ({
      slot: -1,
      angle: new Float32Array(CELEBRITY_FANS),
      radius: new Float32Array(CELEBRITY_FANS),
    }),
    [],
  );
  useFrame((_, dt) => {
    const t = celebrityClock();
    const into = celebrityInto(t);
    if ((into !== null) !== on) setOn(into !== null);
    const g = star.current;
    if (into === null) {
      physical.current.active = false;
      if (g) g.visible = false;
      commit(crowd, false);
      return;
    }
    const slot = Math.floor(t / CELEBRITY_SLOT);
    celebrityWhere(slot, into, starAt);
    const body = physical.current;
    const statics = getCityStatics();
    if (body.slot !== slot) {
      body.slot = slot;
      body.active = false;
    }
    if (!body.active) {
      body.active = npcSpawnClear(CITY_AREA, statics, starAt, 0);
      if (!body.active) {
        if (g) g.visible = false;
        commit(crowd, false);
        return;
      }
      body.at[0] = starAt[0];
      body.at[1] = starAt[1];
    }
    const next = stepNpcActor(
      g,
      CITY_AREA,
      statics,
      body.at,
      starAt,
      0,
      Math.min(0.25, 1.2 * dt),
      eventNext,
    );
    walking.current.speed =
      dt > 0 ? Math.hypot(next[0] - body.at[0], next[1] - body.at[1]) / dt : 0;
    body.at[0] = next[0];
    body.at[1] = next[1];
    const [cx, cz] = body.at;
    // she faces the way she walks, and keeps that heading when she stops
    celebrityWhere(slot, CELEBRITY_WALK, routeEnd);
    const heading = Math.atan2(routeEnd[0] - cx, routeEnd[1] - cz);
    const strolling = into < CELEBRITY_WALK;
    if (g) {
      g.visible = true;
      g.position.set(cx, 0, cz);
      // once stopped she turns to face the crowd's front
      g.rotation.y = strolling ? heading : heading + Math.PI / 2;
    }
    if (ring.slot !== slot) {
      ring.slot = slot;
      for (let k = 0; k < CELEBRITY_FANS; k++) {
        ring.angle[k] =
          (k / CELEBRITY_FANS) * Math.PI * 2 + hash(slot, k, 2.1) * 0.4;
        ring.radius[k] = 2.4 + hash(slot, k, 3.7) * 1.6;
      }
    }
    const leave = ramp((into - (CELEBRITY_LENGTH - FAN_LEAVE)) / FAN_LEAVE);
    for (let k = 0; k < CELEBRITY_FANS; k++) {
      const arrive = ramp((into - 4 - k * FAN_EVERY) / FAN_RUN) * (1 - leave);
      const a = ring.angle[k];
      const r = ring.radius[k];
      const far = 16;
      const rr = r + (far - r) * (1 - arrive);
      const sway = calm ? 0 : Math.sin(into * 3 + k) * 0.06;
      // every other fan holds a phone up to get the shot
      const phone =
        k % 2 === 0 ? 0.55 + (calm ? 0 : Math.sin(into * 2 + k) * 0.05) : 0;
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
        0,
        phone,
        dt,
      );
    }
    commit(crowd, true);
  });
  return (
    <>
      <primitive object={crowd.bodies} />
      <primitive object={crowd.heads} />
      <primitive object={crowd.arms} />
      <CrowdCold crowd={crowd} prefix="fan" />
      <group ref={star} visible={on}>
        <Suspense fallback={null}>
          {on && (
            <Doll
              look={STAR_LOOK}
              mood="idle"
              walk={walking}
              seed={3}
              scriptedNpcMotion
            />
          )}
        </Suspense>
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
