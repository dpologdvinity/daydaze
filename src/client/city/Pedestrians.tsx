// The city's pedestrians and pets: every walker follows its scripted path (or
// where a car has put her: knocked down, dodging, staring; streetHits.ts),
// and only the ones nearest the player are full dolls or creatures.
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  PEDESTRIANS,
  nearestPedestrians,
  pedestrianOut,
  pedestrianAt,
  type PedestrianPose,
} from "../../game/city/pedestrians.ts";
import {
  CROWD_CAP,
  CROWD_RADIUS,
  PEDESTRIAN_DOLLS,
  PEDESTRIAN_DOLL_RADIUS,
} from "../../game/city/tuning.ts";
import {
  streetPose,
  yieldStreetWalker,
  type StreetPose,
} from "../../game/city/streetKnocks.ts";
import { bodyScales, DEFAULT_BODY } from "../../game/body.ts";
import { bodyOf } from "../../game/look.ts";
import { turnToward } from "../../game/creature.ts";
import { reactionClip, type ReactionId } from "../../game/reactions.ts";
import { useReducedMotion } from "../motion.ts";
import { driving } from "../world/driving.ts";
import { useDetail } from "../world/quality.ts";
import { Doll, type WalkState } from "../avatar/Doll.tsx";
import { Creature, type CreaturePose } from "../creatures/Creature.tsx";
import type { Player } from "../world/PlayerController.tsx";
import { cityHour } from "./daylight.ts";
import { usePersonAt } from "../rooms/speedway/peopleModel.ts";
import {
  CROWD_PEOPLE,
  FAN_LOOKS,
  RIDER_LOOKS,
  crowdUrl,
} from "../../game/crowd.ts";
import { createNpcBody } from "../../game/npcBodies.ts";
import { registerNpc, useNpcInstances } from "../world/npcSolids.ts";
import { streetHits, streetSeconds, walkerState } from "./streetHits.ts";

/** Walker `i` at `time`: on her path, or where a car has put her. */
function walkerAt(i: number, time: number, out: StreetPose): StreetPose {
  const s = streetHits.walkers.get(i);
  if (s) return streetPose(PEDESTRIANS[i], s, time, out);
  pedestrianAt(PEDESTRIANS[i], time, out);
  out.held = false;
  out.reaction = null;
  return out;
}

const localTime = (i: number, time: number): number => {
  const state = streetHits.walkers.get(i);
  return state ? time - state.lag - state.yieldLag : time;
};

const standing = (): StreetPose => ({
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
});

/** Seconds between re-picking who is nearest. */
const REPICK = 0.75;

function playerNearby(
  player: Player,
  x: number,
  z: number,
  y: number,
): boolean {
  return (
    !driving.session &&
    !driving.passenger &&
    Math.abs(player.pos.y - y) < 1.25 &&
    (player.pos.x - x) ** 2 + (player.pos.z - z) ** 2 < 2.8 ** 2
  );
}

function Walker({ index, player }: { index: number; player: Player }) {
  const g = useRef<THREE.Group>(null);
  const pose = useRef<StreetPose>(standing());
  const shown = useRef<ReactionId | null>(null);
  const p = PEDESTRIANS[index];
  const reduced = useReducedMotion();
  const [activity, setActivity] = useState<PedestrianPose["activity"]>();
  const greeted = useRef(false);
  const body = useMemo(
    () => ({ ...DEFAULT_BODY, height: p.height ?? 50 }),
    [p],
  );
  // her own pace over the ground, so her legs keep up with it
  const walking = useMemo<{ current: WalkState }>(
    () => ({ current: { speed: p.speed, react: { id: "", n: 0 } } }),
    [p],
  );
  useFrame((_, dt) => {
    const group = g.current;
    if (!group) return;
    const now = walkerAt(index, streetSeconds(), pose.current);
    const dx = player.pos.x - now.x;
    const dz = player.pos.z - now.z;
    const nearby =
      !reduced && playerNearby(player, now.x, now.z, group.position.y);
    const street = streetHits.walkers.get(index);
    // A regular who is taking a break may acknowledge someone passing in
    // front of them. One gesture per encounter, with room to walk away.
    const facing = dx * Math.sin(now.yaw) + dz * Math.cos(now.yaw) > 0;
    const greeting =
      nearby &&
      facing &&
      (now.activity || street?.waiting) &&
      now.activity !== "phone" &&
      index % 3 !== 0;
    if (!nearby) greeted.current = false;
    const yaw = greeting ? Math.atan2(dx, dz) : now.yaw;
    group.position.set(now.x, 0.14, now.z);
    group.rotation.y = group.visible
      ? turnToward(group.rotation.y, yaw, dt * 5)
      : yaw;
    group.visible = true;
    const catchingUp = street && street.yieldLag > 0 && !street.ev;
    walking.current.speed =
      now.held || now.activity ? 0 : p.speed * (catchingUp ? 1.25 : 1);
    const nextActivity = reduced ? undefined : now.activity;
    if (activity !== nextActivity) setActivity(nextActivity);
    const streetReaction = now.reaction !== shown.current ? now.reaction : null;
    shown.current = now.reaction;
    if (streetReaction || (greeting && !greeted.current)) {
      walking.current.react = {
        id: streetReaction ? reactionClip(streetReaction) : "wave",
        n: (walking.current.react?.n ?? 0) + 1,
      };
      if (!streetReaction) greeted.current = true;
    }
  });
  // a dog walker's dog trots at her left hand (+x at yaw 0, facing +z), a
  // little ahead
  const dog = p.dog;
  const drive = (_dt: number, out: CreaturePose) => {
    const { x, z, yaw } = pose.current;
    out.x = x + Math.cos(yaw) * 1.0 + Math.sin(yaw) * 0.5;
    out.z = z - Math.sin(yaw) * 1.0 + Math.cos(yaw) * 0.5;
    out.yaw = yaw;
    out.clip = pose.current.held ? "idle" : "walk";
  };
  return (
    <>
      <group ref={g} visible={false}>
        <Doll
          look={p.look}
          body={body}
          scriptedNpcMotion
          mood={activity === "phone" ? "pose" : "idle"}
          hold={activity === "phone" ? "pose-phone" : undefined}
          walk={walking}
          seed={100 + index}
        />
      </group>
      {dog && <Creature kind={dog} drive={drive} />}
    </>
  );
}

/** Per look and pose: each has its own instanced mesh. */
// the stands' four looks walk the street too
const LOOKS = FAN_LOOKS;
const STRIDES = ["walk-a", "walk-b", "idle"] as const;
const skinColors = LOOKS.map(
  (look) => new THREE.Color(CROWD_PEOPLE[look].look.skin),
);
const standIns = PEDESTRIANS.map(({ look, height }) => {
  const skin = new THREE.Color(look.skin);
  const build = bodyOf(look);
  let match = 0;
  let best = Infinity;
  for (const [index, id] of LOOKS.entries()) {
    if (bodyOf(CROWD_PEOPLE[id].look) !== build) continue;
    const color = skinColors[index];
    const difference =
      (skin.r - color.r) ** 2 +
      (skin.g - color.g) ** 2 +
      (skin.b - color.b) ** 2;
    if (difference < best) {
      best = difference;
      match = index;
    }
  }
  return {
    look: match,
    height: bodyScales({ ...DEFAULT_BODY, height: height ?? 50 }).height,
  };
});
const walkerUrl = (
  look: (typeof LOOKS)[number],
  stride: (typeof STRIDES)[number],
) => crowdUrl(look, stride, "far");
for (const l of LOOKS)
  for (const s of STRIDES) useGLTF.preload(walkerUrl(l, s));
/** Steps per second of the far crowd's two-pose walk. */
const STEP_RATE = 2.2;

/** One look in one stride: an instanced mesh holding whoever is in it now. */
function WalkerMesh({
  look,
  stride,
  mesh,
}: {
  look: (typeof LOOKS)[number];
  stride: (typeof STRIDES)[number];
  mesh: (m: THREE.InstancedMesh | null) => void;
}) {
  const person = usePersonAt(walkerUrl(look, stride));
  const ref = useRef<THREE.InstancedMesh>(null);
  useNpcInstances(ref, person);
  if (!person) return null;
  return (
    <instancedMesh
      ref={(m) => {
        ref.current = m;
        mesh(m);
      }}
      args={[person.geometry, person.material, CROWD_CAP]}
      frustumCulled={false}
    />
  );
}

const BIKE_URL = "/models/street/bicycle.glb";
// a cyclist's number picks the first rider when even, the second when odd
const [RIDER_A, RIDER_B] = RIDER_LOOKS.map((look) =>
  crowdUrl(look, "ride", "far"),
);
useGLTF.preload(BIKE_URL);
useGLTF.preload(RIDER_A);
useGLTF.preload(RIDER_B);
/** Where the baked rider's feet go so they sit on the saddle (meters, bike
 * space: the saddle is 1.04 m up at x -0.41, a seated rider's hips 0.47 m
 * over their feet), and the turn that faces them along the bike (+x). */
const SADDLE: readonly [number, number, number] = [-0.41, 0.57, 0];
const ALONG_BIKE = Math.PI / 2;

/** One cyclist: a downloaded bicycle with a baked doll rider, riding the deck. */
function Cyclist({
  slot,
  bikers,
}: {
  slot: number;
  bikers: React.RefObject<readonly number[]>;
}) {
  const group = useRef<THREE.Group>(null);
  const pose = useRef<StreetPose>(standing());
  useLayoutEffect(() => {
    if (group.current) return registerNpc(group.current, 1.8, 0.5);
  }, []);
  const bike = useGLTF(BIKE_URL).scene;
  const riderA = useGLTF(RIDER_A).scene;
  const riderB = useGLTF(RIDER_B).scene;
  const parts = useMemo(
    () => ({
      bike: bike.clone(true),
      a: riderA.clone(true),
      b: riderB.clone(true),
    }),
    [bike, riderA, riderB],
  );
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const i = bikers.current[slot];
    g.visible = i !== undefined;
    if (i === undefined) return;
    walkerAt(i, streetSeconds(), pose.current);
    g.position.set(pose.current.x, 0.14, pose.current.z);
    g.rotation.y = pose.current.yaw;
    // the rider is the one this walker's number picks
    parts.a.visible = i % 2 === 0;
    parts.b.visible = i % 2 === 1;
  });
  return (
    <group ref={group} visible={false}>
      <primitive object={parts.bike} />
      <group position={SADDLE} rotation-y={ALONG_BIKE}>
        <primitive object={parts.a} />
        <primitive object={parts.b} />
      </group>
    </group>
  );
}

/**
 * The crowd past the nearest dolls: doll people baked in two strides and an idle
 * (art/crowd/, the far tier), instanced per look and pose.
 * Each walker swaps between the two poses as she goes, so the far deck reads
 * as people walking. Allocates nothing per frame.
 */
function CrowdFigures({
  player,
  dolls,
}: {
  player: Player;
  dolls: React.RefObject<readonly number[]>;
}) {
  const tier = useDetail();
  const drawn = PEDESTRIAN_DOLLS[tier];
  const bikers = useRef<readonly number[]>([]);
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const picked = useRef<readonly number[]>([]);
  const last = useRef(-Infinity);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pose = useRef<StreetPose>(standing());
  const counts = useRef<number[]>(
    new Array<number>(LOOKS.length * STRIDES.length).fill(0),
  );
  useFrame(({ clock }) => {
    const t = streetSeconds();
    // repick on the monotonic frame clock: a device clock set back must not stall it
    if (clock.elapsedTime - last.current >= REPICK) {
      last.current = clock.elapsedTime;
      const all = nearestPedestrians(
        [player.pos.x, player.pos.z],
        t,
        CROWD_CAP * LOOKS.length + drawn,
        CROWD_RADIUS[tier],
        cityHour(),
        true,
        localTime,
      );
      picked.current = all.filter((i) => !PEDESTRIANS[i].bike);
      bikers.current = all.filter((i) => PEDESTRIANS[i].bike);
    }
    counts.current.fill(0);
    for (const i of picked.current) {
      // Read the live doll set each frame: an identity entering or leaving
      // it can switch tiers between the crowd's distance refreshes.
      if (dolls.current.includes(i)) continue;
      const standIn = standIns[i];
      walkerAt(i, t, pose.current);
      // standing still (stopped by a car, staring): one pose, not a stride
      // shortcut: a far walker knocked down stays upright; she is a doll
      // when the car that hit her is near, so this shows only past the dolls
      const stride =
        pose.current.held || pose.current.activity
          ? 2
          : (t * STEP_RATE + (tier === "low" ? standIn.look : i) * 0.37) % 1 <
              0.5
            ? 0
            : 1;
      const slot = standIn.look * STRIDES.length + stride;
      const m = meshes.current[slot];
      if (!m || counts.current[slot] >= CROWD_CAP) continue;
      dummy.position.set(pose.current.x, 0.14, pose.current.z);
      dummy.rotation.y = pose.current.yaw;
      dummy.scale.y = standIn.height;
      dummy.updateMatrix();
      m.setMatrixAt(counts.current[slot]++, dummy.matrix);
    }
    meshes.current.forEach((m, slot) => {
      if (!m) return;
      m.count = counts.current[slot];
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
    });
  });
  return (
    <>
      {[0, 1, 2].map((slot) => (
        <Cyclist key={slot} slot={slot} bikers={bikers} />
      ))}
      {LOOKS.flatMap((look, l) =>
        STRIDES.map((stride, s) => (
          <WalkerMesh
            key={`${look}-${stride}`}
            look={look}
            stride={stride}
            mesh={(m) => {
              meshes.current[l * STRIDES.length + s] = m;
            }}
          />
        )),
      )}
    </>
  );
}

/**
 * People walking the sidewalks: the nearest few to the player, re-picked
 * every moment as everyone moves. Their paths are pure functions of time
 * (src/game/city/pedestrians.ts), so a walker carries on where she was when
 * she comes back into range.
 */
export function Pedestrians({ player }: { player: Player }) {
  const tier = useDetail();
  const drawn = PEDESTRIAN_DOLLS[tier];
  const radius = PEDESTRIAN_DOLL_RADIUS[tier];
  const [shown, setShown] = useState<readonly number[]>([]);
  const last = useRef(-Infinity);
  const dolls = useRef<readonly number[]>([]);
  const obstacle = useMemo(() => createNpcBody("street-player", 0, 0, 0), []);
  const obstacles = useMemo(() => [obstacle], [obstacle]);
  const clear = useRef<readonly (typeof obstacle)[]>([]);
  const lastStreet = useRef<number | null>(null);
  useFrame(() => {
    const now = streetSeconds();
    const dt =
      lastStreet.current === null
        ? 0
        : Math.min(0.25, Math.max(0, now - lastStreet.current));
    lastStreet.current = now;
    if (dt <= 0) return;
    const { x, y, z } = player.pos;
    obstacle.shape.cx = x;
    obstacle.shape.cz = z;
    obstacle.baseY = y;
    obstacle.topY = y + 1.8;
    const people =
      driving.session || driving.passenger || player.seat?.inside
        ? clear.current
        : obstacles;
    const hour = cityHour();
    for (let i = 0; i < PEDESTRIANS.length; i++) {
      const p = PEDESTRIANS[i];
      const state = streetHits.walkers.get(i);
      if (state && state.yieldLag > 0) {
        yieldStreetWalker(p, state, now, dt, people);
        continue;
      }
      const [x0, x1, z0, z1] = p.bounds;
      if (x < x0 - 2 || x > x1 + 2 || z < z0 - 2 || z > z1 + 2) continue;
      if (people.length && pedestrianOut(p, hour))
        yieldStreetWalker(p, walkerState(i), now, dt, people);
    }
  }, -1);
  useLayoutEffect(() => {
    dolls.current = shown;
  }, [shown]);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < REPICK) return;
    last.current = clock.elapsedTime;
    const next = nearestPedestrians(
      [player.pos.x, player.pos.z],
      streetSeconds(),
      drawn,
      radius,
      cityHour(),
      false,
      localTime,
    );
    // only re-render when the set changes, not when the order does
    const same =
      next.length === shown.length && next.every((i) => shown.includes(i));
    if (!same) setShown(next);
  });
  return (
    <>
      {shown.map((i) => (
        <Walker key={i} index={i} player={player} />
      ))}
      <CrowdFigures player={player} dolls={dolls} />
    </>
  );
}
