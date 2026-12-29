// The city's pedestrians and pets: every walker follows its scripted path (or
// where a car has put her: knocked down, dodging, staring; streetHits.ts),
// and only the ones nearest the player are full dolls or creatures. Past them,
// a farther ring is drawn as cheap baked figures (CrowdFigures) and cyclists.
// One simulation step per frame (the `-1` priority useFrame in `Pedestrians`)
// moves every walker's collision body, so dolls, figures and cars agree on
// where each one is. Sick walkers also sneeze and cough here (the cold sim).
import { useFrame } from "@react-three/fiber";
import { Html, useGLTF } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { getColdLabelMaterial } from "../../world/coldLabel.ts";
import {
  PEDESTRIANS,
  nearestPedestrians,
  pedestrianOut,
  pedestrianAt,
  type PedestrianPose,
} from "../../../game/city/crowd/pedestrians.ts";
import { CROWD_CAP } from "../../../game/city/tuning.ts";
import {
  CROWD_DRAW_RADIUS,
  PED_DOLL_COUNT,
  PED_DOLL_RADIUS,
} from "../../../game/city/lod.ts";
import { bodyOf } from "../../../game/avatar/look.ts";
import {
  heldForFight,
  streetPose,
  constrainStreetWalker,
  yieldStreetWalker,
  type StreetPose,
} from "../../../game/city/traffic/streetKnocks.ts";
import { fighting as fightStatus, fightWitness } from "../../fight/state.ts";
import { npcFightReaction } from "../../fight/npcPose.ts";
import { bodyScales, DEFAULT_BODY } from "../../../game/avatar/body.ts";
import { turnToward } from "../../../game/venues/outdoors/creature.ts";
import { useReducedMotion } from "../../motion.ts";
import { driving } from "../../world/driving.ts";
import {
  reactionClip,
  reactionSeconds,
  type ReactionId,
} from "../../../game/social/reactions.ts";
import {
  coldRoll,
  coughInfectionChance,
  catchFromClouds,
  npcAngerReaction,
  npcColdSeverity,
  npcCoughsInstead,
  npcCoversSneeze,
  npcHasCold,
  npcWearsMask,
  NPC_VISIBLE_SICK_LINES,
  pickSneezeLine,
  sickAvoidance,
  sneezeInfectionChance,
  SNEEZE_MAX_DIST,
} from "../../../game/health/cold.ts";
import {
  playCough,
  playSneeze,
  playSneezeBuildUp,
} from "../../../audio/coldSounds.ts";
import {
  coldDesk,
  healedNpcs,
  infectedNpcs,
  isNpcInfected,
  mountedWalkers,
  npcSneezeCounts,
} from "../../world/cold.ts";
import { playerSpot } from "../../world/playerSpot.ts";
import { useDetail, useGraphics } from "../../world/quality.ts";
import { Doll, type WalkState } from "../../avatar/Doll.tsx";
import { Creature, type CreaturePose } from "../../creatures/Creature.tsx";
import type { Player } from "../../world/PlayerController.tsx";
import { cityHour } from "../weather/daylight.ts";
import { parkedCarSolids } from "../traffic/carSolidStore.ts";
import { usePersonAt } from "../../rooms/activities/speedway/peopleModel.ts";
import {
  CROWD_PEOPLE,
  FAN_LOOKS,
  RIDER_LOOKS,
  crowdUrl,
} from "../../../game/social/crowd.ts";
import { createNpcBody, NpcBodyGrid } from "../../../game/core/npcBodies.ts";
import {
  currentNpcBodies,
  registerNpc,
  useNpcInstances,
} from "../../world/npcSolids.ts";
import {
  liveStreetPose,
  streetHits,
  streetSeconds,
  walkerState,
} from "../traffic/streetHits.ts";

/** Walker `i` at `time` (street seconds): on her path, or where a car has put her. Writes into `out`. */
function walkerAt(i: number, time: number, out: StreetPose): StreetPose {
  const s = streetHits.walkers.get(i);
  if (s) return streetPose(PEDESTRIANS[i], s, time, out);
  pedestrianAt(PEDESTRIANS[i], time, out);
  out.held = false;
  out.reaction = null;
  return out;
}

/** A fresh pose at the origin, standing still, for a ref to hold. */
const standing = (): StreetPose => ({
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
});

/** The sidewalk height (meters) walkers stand at (and their germ clouds hang over). */
const WALK_Y = 0.14;
/** Seconds between re-picking who is nearest. */
const REPICK = 0.75;
/** How often a sick pedestrian sneezes (seconds): the minimum gap, plus up to the span more. */
const NPC_SNEEZE_MIN_S = 22;
const NPC_SNEEZE_SPAN_S = 20;
/** Seconds of "ah... ah..." before a built-up sneeze. */
const BUILD_UP_S = 0.9;
const SNEEZE_CLIP_S = reactionSeconds("sneeze");

/** Whether the player is on foot, at the same height and within 2.8 m of (x, z). */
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

/**
 * One full doll walking pedestrian `index`: follows `walkerAt`, greets a
 * passing player, reacts to cars and fights, and (if sick) sneezes or coughs
 * and exposes the player. Every frame it reads and writes the shared cold
 * desk and street-hit state, so the cold-sim logic lives in the `useFrame`.
 */
function Walker({
  index,
  player,
  frameTime,
}: {
  index: number;
  player: Player;
  frameTime: React.RefObject<number>;
}) {
  const g = useRef<THREE.Group>(null);
  const labelRef = useRef<THREE.Sprite>(null);
  const labelMat = useMemo(() => getColdLabelMaterial(), []);
  const pose = useRef<StreetPose>(standing());
  const shown = useRef<ReactionId | null>(null);
  const nextSneeze = useRef(0);
  const holdUntil = useRef(0);
  const pendingSneeze = useRef(0);
  const lastSickLine = useRef(0);
  const nextCloudCheck = useRef(0);
  const heardSneeze = useRef(coldDesk.lastPlayerSneezeAt);
  const heardForceSick = useRef(coldDesk.forceNearestNpcSickAt);
  const walkerPos = useRef({ x: 0, z: 0, yaw: 0 });
  const p = PEDESTRIANS[index];
  const fighting = fightStatus.use().npc === index;
  const reduced = useReducedMotion();
  const [activity, setActivity] = useState<PedestrianPose["activity"]>();
  const greeted = useRef(false);
  const body = useMemo(
    () => ({ ...DEFAULT_BODY, height: p.height ?? 50 }),
    [p],
  );
  const npcId = `ped-${index}`;
  useEffect(() => {
    mountedWalkers.set(index, walkerPos.current);
    return () => {
      mountedWalkers.delete(index);
      const state = streetHits.walkers.get(index);
      if (state) state.coldHold = false;
    };
  }, [index]);
  // her own pace over the ground, so her legs keep up with it
  const walking = useMemo<{ current: WalkState }>(
    () => ({ current: { speed: p.speed, react: { id: "", n: 0 } } }),
    [p],
  );
  useFrame(({ clock }, dt) => {
    if (!g.current) return;
    const t = clock.elapsedTime;
    const street = walkerState(index);
    // the fight's opponent and its watchers stand where the fight put them
    const fightHeld = fighting || heldForFight(street, frameTime.current);
    if (fightHeld) {
      holdUntil.current = 0;
      pendingSneeze.current = 0;
    }
    const holding = t < holdUntil.current;
    street.coldHold = holding;
    const now = walkerAt(index, frameTime.current, pose.current);
    walkerPos.current.x = now.x;
    walkerPos.current.z = now.z;
    if (
      coldDesk.forceNearestNpcSickAt !== heardForceSick.current &&
      coldDesk.forcedSickNpcId === npcId
    ) {
      heardForceSick.current = coldDesk.forceNearestNpcSickAt;
      nextSneeze.current = t + 0.5;
    }
    const avoid = sickAvoidance(coldDesk.cold, Date.now());
    const outX = now.x;
    const outZ = now.z;
    const fleeing =
      avoid.radius > 0 &&
      !holding &&
      !fightHeld &&
      Math.abs((player.seat?.position ?? player.pos).y - 0.14) < 1.25 &&
      Math.hypot(outX - playerSpot.x, outZ - playerSpot.z) < avoid.radius;
    if (
      fleeing &&
      t - lastSickLine.current > 25 &&
      coldRoll() < 0.02 * avoid.speedMult
    ) {
      lastSickLine.current = t;
      const line =
        NPC_VISIBLE_SICK_LINES[
          Math.floor(coldRoll() * NPC_VISIBLE_SICK_LINES.length)
        ];
      if (line) coldDesk.onNotice?.(line);
    }
    walkerPos.current.yaw = now.yaw;
    const nearby = !reduced && playerNearby(player, outX, outZ, 0.14);
    const dx = player.pos.x - outX;
    const dz = player.pos.z - outZ;
    const facing = dx * Math.sin(now.yaw) + dz * Math.cos(now.yaw) > 0;
    const greeting =
      nearby &&
      facing &&
      !fleeing &&
      !holding &&
      !fightHeld &&
      (now.activity || street.waiting) &&
      now.activity !== "phone" &&
      index % 3 !== 0;
    if (!nearby) greeted.current = false;
    const yaw = greeting ? Math.atan2(dx, dz) : now.yaw;
    g.current.position.set(outX, 0.14, outZ);
    g.current.rotation.y = g.current.visible
      ? turnToward(g.current.rotation.y, yaw, dt * 5)
      : yaw;
    g.current.visible = true;
    const nextActivity =
      reduced || holding || fightHeld ? undefined : now.activity;
    if (activity !== nextActivity) setActivity(nextActivity);
    const nowMs = Date.now();
    const hourBucket = Math.floor(nowMs / 3_600_000);
    const isSickNpc =
      !healedNpcs.has(npcId) &&
      (isNpcInfected(npcId, nowMs) || npcHasCold(npcId, hourBucket));
    const sev = npcColdSeverity(npcId, hourBucket);
    // player sneezed: check if this walker was in the spray cone
    if (coldDesk.lastPlayerSneezeAt !== heardSneeze.current) {
      heardSneeze.current = coldDesk.lastPlayerSneezeAt;
      const chance = sneezeInfectionChance({
        fromPos: [playerSpot.x, playerSpot.z],
        fromYaw: coldDesk.yaw,
        toPos: [now.x, now.z],
        targetMasked: false,
        sneezerMasked: coldDesk.cold.masked,
        coverKind: coldDesk.lastSneezeCovered ? "elbow" : "none",
        indoor: false,
      });
      if (chance > 0) {
        if (coldRoll() < chance) {
          healedNpcs.delete(npcId);
          infectedNpcs.set(npcId, Date.now());
        }
      }
      if (chance > 0 && !fightHeld) {
        if (!now.reaction) {
          walking.current.react = {
            id: reactionClip("sneezed-on"),
            n: (walking.current.react?.n ?? 0) + 1,
          };
          holdUntil.current = t + reactionSeconds("sneezed-on");
        }
        const count = (npcSneezeCounts.get(npcId) ?? 0) + 1;
        npcSneezeCounts.set(npcId, count);
        const dist = Math.hypot(now.x - playerSpot.x, now.z - playerSpot.z);
        const anger = npcAngerReaction(dist, count, coldRoll());
        if (anger === "hit") {
          coldDesk.onNotice?.(pickSneezeLine("hit", coldRoll()));
          coldDesk.onHitByNpc?.([now.x, now.z], isSickNpc, sev);
        } else if (anger === "annoyed") {
          coldDesk.onStartArg?.(
            "player-sneezed",
            [now.x, now.z],
            isSickNpc,
            sev,
          );
        }
      }
    }
    // healthy pedestrians walking through lingering uncovered germ clouds can catch it
    if (
      !isSickNpc &&
      coldDesk.germClouds.length > 0 &&
      t >= nextCloudCheck.current
    ) {
      nextCloudCheck.current = t + 1;
      if (
        catchFromClouds(
          coldDesk.germClouds,
          now.x,
          WALK_Y,
          now.z,
          nowMs,
          npcWearsMask(npcId, hourBucket),
          npcId,
          coldRoll,
        )
      ) {
        healedNpcs.delete(npcId);
        infectedNpcs.set(npcId, nowMs);
      }
    }
    // sick pedestrians (natural ~8% or infected by the player) sneeze periodically
    if (labelRef.current) {
      labelRef.current.visible = coldDesk.showColdLabels && isSickNpc;
    }
    // if player stands right in front of a sick walker, trigger a sneeze sooner
    if (isSickNpc && !fightHeld && !now.held && !now.reaction && !holding) {
      const dist = Math.hypot(playerSpot.x - now.x, playerSpot.z - now.z);
      if (dist <= SNEEZE_MAX_DIST * 0.85) {
        const blocking =
          sneezeInfectionChance({
            fromPos: [now.x, now.z],
            fromYaw: now.yaw,
            toPos: [playerSpot.x, playerSpot.z],
            targetMasked: false,
            sneezerMasked: false,
          }) > 0;
        if (blocking)
          nextSneeze.current = Math.min(nextSneeze.current, t + 1.2);
      }
    }
    if (nextSneeze.current === 0) {
      nextSneeze.current = t + 8 + ((index * 13) % 22);
    } else if (
      t >= nextSneeze.current &&
      !fightHeld &&
      !now.held &&
      !now.reaction
    ) {
      nextSneeze.current =
        t + NPC_SNEEZE_MIN_S + ((index * 7) % NPC_SNEEZE_SPAN_S);
      if (isSickNpc) {
        const forced = coldDesk.forcedSickNpcId === npcId;
        // Sick walkers sometimes cough instead of sneezing (skip for dev-forced sneeze).
        if (!forced && npcCoughsInstead(sev, coldRoll())) {
          const dist = Math.hypot(outX - playerSpot.x, outZ - playerSpot.z);
          if (dist <= 10)
            playCough(sev !== "mild", dist, bodyOf(p.look) !== "masculine");
          const covered = npcCoversSneeze(coldRoll());
          const npcMasked = npcWearsMask(npcId, hourBucket);
          if (
            !npcMasked &&
            coughInfectionChance({
              fromPos: [outX, outZ],
              fromYaw: now.yaw,
              toPos: [playerSpot.x, playerSpot.z],
              targetMasked: coldDesk.cold.masked,
              sneezerMasked: npcMasked,
              indoor: false,
              coverKind: covered ? "elbow" : "none",
            }) > 0
          ) {
            coldDesk.onExpose?.({
              fromPos: [outX, outZ],
              fromY: WALK_Y,
              fromYaw: now.yaw,
              sneezerMasked: npcMasked,
              severity: sev,
              kind: "cough",
              coverKind: covered ? "elbow" : "none",
              indoor: false,
            });
          }
        } else {
          // some sneezes build up first ("ah... ah..."), the walker stopping
          // in place the whole time
          const build = coldRoll() < 0.4;
          pendingSneeze.current = t + (build ? BUILD_UP_S : 0);
          holdUntil.current = t + (build ? BUILD_UP_S : 0) + SNEEZE_CLIP_S;
          if (build) {
            const d = Math.hypot(now.x - playerSpot.x, now.z - playerSpot.z);
            if (d <= 10) playSneezeBuildUp(d);
          }
        }
      }
    }
    if (!isSickNpc) {
      pendingSneeze.current = 0;
    } else if (pendingSneeze.current > 0 && t >= pendingSneeze.current) {
      pendingSneeze.current = 0;
      walking.current.react = {
        id: reactionClip("sneeze"),
        n: (walking.current.react?.n ?? 0) + 1,
      };
      const dist = Math.hypot(outX - playerSpot.x, outZ - playerSpot.z);
      if (dist <= 10) playSneeze(dist, bodyOf(p.look) !== "masculine");
      const forced = coldDesk.forcedSickNpcId === npcId;
      if (forced) coldDesk.forcedSickNpcId = null;
      const covered = forced ? false : npcCoversSneeze(coldRoll());
      const npcMasked = forced ? false : npcWearsMask(npcId, hourBucket);
      if (!npcMasked) {
        coldDesk.onExpose?.({
          fromPos: [outX, outZ],
          fromY: WALK_Y,
          fromYaw: now.yaw,
          sneezerMasked: npcMasked,
          severity: sev,
          kind: "sneeze",
          coverKind: covered ? "elbow" : "none",
          indoor: false,
        });
      }
      if (
        !covered &&
        !npcMasked &&
        !coldDesk.cold.masked &&
        sneezeInfectionChance({
          fromPos: [outX, outZ],
          fromYaw: now.yaw,
          toPos: [playerSpot.x, playerSpot.z],
          targetMasked: false,
          sneezerMasked: false,
        }) > 0
      ) {
        coldDesk.onStartArg?.("npc-sneezed", [now.x, now.z], true, sev);
      }
    }
    street.coldHold = t < holdUntil.current;
    walking.current.speed =
      fightHeld || now.held || now.activity || street.coldHold
        ? 0
        : p.speed * street.speedScale;
    // a fight's reactions (blocks, hits, falls) win over the street's
    const reaction = npcFightReaction(index) ?? now.reaction;
    const streetReaction = reaction !== shown.current ? reaction : null;
    shown.current = reaction;
    if (streetReaction || (greeting && !greeted.current && !street.coldHold)) {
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
          npcGroup="street"
          mood={fighting ? "dance" : activity === "phone" ? "pose" : "idle"}
          dance={fighting ? "fight-stance" : undefined}
          hold={!fighting && activity === "phone" ? "pose-phone" : undefined}
          walk={walking}
          seed={100 + index}
        />
        {labelMat && (
          <sprite
            ref={labelRef}
            material={labelMat}
            position={[0, 2.1, 0]}
            scale={[0.55, 0.165, 1]}
            visible={false}
            renderOrder={999}
          />
        )}
      </group>
      {dog && <Creature kind={dog} drive={drive} />}
    </>
  );
}

// the stands' four looks walk the street too: the far crowd is drawn from them,
// one instanced mesh per look and pose
const LOOKS = FAN_LOOKS;
// poses of the far crowd: two stride frames and an idle (art/crowd/)
const STRIDES = ["walk-a", "walk-b", "idle"] as const;
const skinColors = LOOKS.map(
  (look) => new THREE.Color(CROWD_PEOPLE[look].look.skin),
);
// For each pedestrian, the far-crowd look whose skin color is nearest among the
// looks of her build, and her height scale, so the far figures match the dolls.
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
// URL of the baked far-tier model for a look and stride.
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
  useNpcInstances(ref, person, 1.8, "street");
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
  frameTime,
}: {
  slot: number;
  bikers: React.RefObject<readonly number[]>;
  frameTime: React.RefObject<number>;
}) {
  const group = useRef<THREE.Group>(null);
  const pose = useRef<StreetPose>(standing());
  useLayoutEffect(() => {
    if (group.current)
      return registerNpc(group.current, 1.8, 0.5, undefined, "street");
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
    walkerAt(i, frameTime.current, pose.current);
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
 * as people walking. The per-frame loop allocates nothing (the 0.75 s re-pick
 * of who is near does).
 */
function CrowdFigures({
  player,
  dolls,
  frameTime,
}: {
  player: Player;
  dolls: React.RefObject<readonly number[]>;
  frameTime: React.RefObject<number>;
}) {
  const tier = useDetail();
  const { lod } = useGraphics();
  const drawn = PED_DOLL_COUNT[lod][tier];
  const bikers = useRef<readonly number[]>([]);
  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const picked = useRef<readonly number[]>([]);
  const last = useRef(-Infinity);
  useEffect(() => {
    last.current = -Infinity;
  }, [tier, lod]);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const pose = useRef<StreetPose>(standing());
  const counts = useRef<number[]>(
    new Array<number>(LOOKS.length * STRIDES.length).fill(0),
  );
  useFrame(({ clock }) => {
    const t = frameTime.current;
    // repick on the monotonic frame clock: a device clock set back must not stall it
    if (clock.elapsedTime - last.current >= REPICK) {
      last.current = clock.elapsedTime;
      const all = nearestPedestrians(
        [player.pos.x, player.pos.z],
        t,
        CROWD_CAP * LOOKS.length + drawn,
        CROWD_DRAW_RADIUS[lod][tier],
        cityHour(),
        true,
        (i) => liveStreetPose(i, t),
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
        <Cyclist key={slot} slot={slot} bikers={bikers} frameTime={frameTime} />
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
 * every REPICK (0.75) seconds as everyone moves. Their paths are pure functions of time
 * (src/game/city/crowd/pedestrians.ts), so a walker carries on where she was when
 * she comes back into range.
 */
export function Pedestrians({ player }: { player: Player }) {
  const { bubble } = fightWitness.use();
  const { npc } = fightStatus.use();
  const tier = useDetail();
  const { lod } = useGraphics();
  const drawn = PED_DOLL_COUNT[lod][tier];
  const radius = PED_DOLL_RADIUS[lod][tier];
  const [shown, setShown] = useState<readonly number[]>([]);
  const last = useRef(-Infinity);
  useEffect(() => {
    last.current = -Infinity;
  }, [tier, lod]);
  const dolls = useRef<readonly number[]>([]);
  const obstacle = useMemo(() => createNpcBody("street-player", 0, 0, 0), []);
  const obstacles = useRef<(typeof obstacle)[]>([]);
  const grid = useMemo(() => new NpcBodyGrid(), []);
  const lastStreet = useRef<number | null>(null);
  // Every visual representation uses the collision simulation's timestamp.
  const frameTime = useRef(streetSeconds());
  const simulation = useMemo(
    () =>
      PEDESTRIANS.map((p, i) =>
        createNpcBody(`street-${i}`, 0, 0.14, 0, p.bike ? 0.5 : 0.35),
      ),
    [],
  );
  const active = useRef(new Uint8Array(PEDESTRIANS.length));
  const simulatedPose = useRef(standing());
  useFrame(() => {
    const now = streetSeconds();
    frameTime.current = now;
    const previous = lastStreet.current ?? now;
    const elapsed = Math.max(0, now - previous);
    const dt = Math.min(0.25, elapsed);
    lastStreet.current = now;
    if (dt <= 0) return;
    const { x, y, z } = player.seat?.position ?? player.pos;
    const avoid = sickAvoidance(coldDesk.cold, Date.now());
    obstacle.shape.r = Math.max(0.35, avoid.radius - 0.35);
    obstacle.shape.cx = x;
    obstacle.shape.cz = z;
    obstacle.baseY = y;
    obstacle.topY = y + 1.8;
    const playerBody =
      driving.session || driving.passenger || player.seat?.inside
        ? null
        : obstacle;
    const people = obstacles.current;
    grid.clear();
    for (const body of currentNpcBodies()) {
      if (!body.id.startsWith("street-")) grid.add(body);
    }
    const hour = cityHour();
    const parked = parkedCarSolids();
    // Canonical bodies exist across rendering tiers. Later movers see earlier
    // accepted positions in this same simulation step.
    for (let i = 0; i < PEDESTRIANS.length; i++) {
      active.current[i] = Number(pedestrianOut(PEDESTRIANS[i], hour));
      if (!active.current[i]) {
        // a stale yield wait would keep her selectable after her hours
        const idle = streetHits.walkers.get(i);
        if (idle) idle.waiting = false;
        continue;
      }
      const pose = walkerAt(i, previous, simulatedPose.current);
      const own = simulation[i];
      own.shape.cx = pose.x;
      own.shape.cz = pose.z;
      grid.add(own);
    }
    for (let i = 0; i < PEDESTRIANS.length; i++) {
      if (!active.current[i]) continue;
      const p = PEDESTRIANS[i];
      const own = simulation[i];
      const state = walkerState(i);
      // The longest swept reaction step is 3m. Include another 2m for bodies
      // and their clearance; the enlarged sick-player radius is checked separately.
      grid.nearby(own.shape.cx, own.shape.cz, 5, people);
      if (playerBody) people.push(playerBody);
      if (state.ev || state.correctionX || state.correctionZ) {
        constrainStreetWalker(p, state, now, dt, people, previous, own, parked);
      } else {
        // Preserve the previously simulated point through a slow frame.
        state.yieldLag += elapsed - dt;
        yieldStreetWalker(
          p,
          state,
          now,
          dt,
          people,
          avoid.speedMult,
          playerBody,
          own,
          parked,
        );
      }
      const pose = walkerAt(i, now, simulatedPose.current);
      grid.move(own, pose.x, pose.z);
    }
  }, -1);
  // the fight's opponent is always a full doll, whatever else is near
  const selected = useMemo(
    () =>
      npc !== null && npc >= 0
        ? [npc, ...shown.filter((i) => i !== npc).slice(0, drawn - 1)]
        : shown,
    [npc, shown, drawn],
  );
  useLayoutEffect(() => {
    dolls.current = selected;
  }, [selected]);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < REPICK) return;
    last.current = clock.elapsedTime;
    const t = frameTime.current;
    const next = nearestPedestrians(
      [player.pos.x, player.pos.z],
      t,
      drawn,
      radius,
      cityHour(),
      false,
      (i) => liveStreetPose(i, t),
    );
    // only re-render when the set changes, not when the order does
    const same =
      next.length === shown.length && next.every((i) => shown.includes(i));
    if (!same) setShown(next);
  });
  return (
    <>
      {selected.map((i) => (
        <Walker key={i} index={i} player={player} frameTime={frameTime} />
      ))}
      <CrowdFigures player={player} dolls={dolls} frameTime={frameTime} />
      {bubble && (
        <Html position={[bubble.x, 2.4, bubble.z]} center>
          <p className="bubble" style={{ width: "max-content" }}>
            {bubble.text}
          </p>
        </Html>
      )}
    </>
  );
}
