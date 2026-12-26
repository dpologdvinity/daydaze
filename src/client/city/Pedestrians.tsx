// The city's pedestrians and pets: every walker follows its scripted path (or
// where a car has put her: knocked down, dodging, staring; streetHits.ts),
// and only the ones nearest the player are full dolls or creatures.
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { useGLTF } from "@react-three/drei";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  PEDESTRIANS,
  nearestPedestrians,
  pedestrianAt,
  type PedestrianPose,
} from "../../game/city/pedestrians.ts";
import { CROWD_CAP } from "../../game/city/tuning.ts";
import {
  CROWD_DRAW_RADIUS,
  PED_DOLL_COUNT,
  PED_DOLL_RADIUS,
} from "../../game/city/lod.ts";
import { bodyOf } from "../../game/look.ts";
import {
  heldForFight,
  streetPose,
  type StreetPose,
} from "../../game/city/streetKnocks.ts";
import { fighting as fightStatus, fightWitness } from "../fight/state.ts";
import { npcFightReaction } from "../fight/npcPose.ts";
import {
  reactionClip,
  reactionSeconds,
  type ReactionId,
} from "../../game/reactions.ts";
import {
  coldRoll,
  coughInfectionChance,
  germCloudChance,
  npcAngerReaction,
  npcColdSeverity,
  npcCoversSneeze,
  npcHasCold,
  npcWearsMask,
  NPC_VISIBLE_SICK_LINES,
  pickSneezeLine,
  sickAvoidance,
  sneezeInfectionChance,
  SNEEZE_MAX_DIST,
} from "../../game/cold.ts";
import {
  playCough,
  playSneeze,
  playSneezeBuildUp,
} from "../../audio/coldSounds.ts";
import {
  coldDesk,
  healedNpcs,
  infectedNpcs,
  isNpcInfected,
  mountedWalkers,
  npcSneezeCounts,
} from "../world/cold.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { useDetail, useGraphics } from "../world/quality.ts";
import { Doll, type WalkState } from "../avatar/Doll.tsx";
import { Creature, type CreaturePose } from "../creatures/Creature.tsx";
import type { Player } from "../world/PlayerController.tsx";
import { cityHour } from "./daylight.ts";
import { usePersonAt } from "../rooms/speedway/peopleModel.ts";
import { FAN_LOOKS, RIDER_LOOKS, crowdUrl } from "../../game/crowd.ts";
import { liveStreetPose, streetHits, streetSeconds } from "./streetHits.ts";

/** Walker `i` at `time`: on her path, or where a car has put her. */
function walkerAt(i: number, time: number, out: StreetPose): StreetPose {
  const s = streetHits.walkers.get(i);
  if (s) return streetPose(PEDESTRIANS[i], s, time, out);
  pedestrianAt(PEDESTRIANS[i], time, out);
  out.held = false;
  out.reaction = null;
  return out;
}

const standing = (): StreetPose => ({
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
});

/** Seconds between re-picking who is nearest. */
const REPICK = 0.75;
/** How often a sick pedestrian sneezes (seconds). */
const NPC_SNEEZE_MIN_S = 22;
const NPC_SNEEZE_SPAN_S = 20;
/** Seconds of "ah... ah..." before a built-up sneeze. */
const BUILD_UP_S = 0.9;
const SNEEZE_CLIP_S = reactionSeconds("sneeze");

/** Shared canvas texture for the dev-only floating "COLD" tag above sick NPCs. */
let coldLabelMaterial: THREE.SpriteMaterial | null = null;
export function getColdLabelMaterial(): THREE.SpriteMaterial | null {
  if (coldLabelMaterial) return coldLabelMaterial;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 48;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "rgba(180, 30, 50, 0.9)";
  ctx.beginPath();
  ctx.roundRect(4, 4, 152, 40, 10);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 24px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("COLD", 80, 25);
  const tex = new THREE.CanvasTexture(c);
  coldLabelMaterial = new THREE.SpriteMaterial({
    map: tex,
    depthTest: false,
    transparent: true,
  });
  return coldLabelMaterial;
}

function Walker({ index }: { index: number }) {
  const g = useRef<THREE.Group>(null);
  const labelRef = useRef<THREE.Sprite>(null);
  const labelMat = useMemo(() => getColdLabelMaterial(), []);
  const pose = useRef<StreetPose>(standing());
  const shown = useRef<ReactionId | null>(null);
  const nextSneeze = useRef(0);
  const holdUntil = useRef(0);
  const pendingSneeze = useRef(0);
  const pausedLag = useRef(0);
  const avoidX = useRef(0);
  const avoidZ = useRef(0);
  const lastSickLine = useRef(0);
  const nextCloudCheck = useRef(0);
  const heardSneeze = useRef(coldDesk.lastPlayerSneezeAt);
  const heardForceSick = useRef(coldDesk.forceNearestNpcSickAt);
  const walkerPos = useRef({ x: 0, z: 0, yaw: 0 });
  const p = PEDESTRIANS[index];
  const fighting = fightStatus.use().npc === index;
  const npcId = `ped-${index}`;
  useEffect(() => {
    mountedWalkers.set(index, walkerPos.current);
    return () => {
      mountedWalkers.delete(index);
    };
  }, [index]);
  // her own pace over the ground, so her legs keep up with it
  const walking = useMemo<{ current: WalkState }>(
    () => ({ current: { speed: p.speed } }),
    [p],
  );
  useFrame(({ clock }, dt) => {
    if (!g.current) return;
    const t = clock.elapsedTime;
    const streetTime = streetSeconds();
    const streetState = streetHits.walkers.get(index);
    const fightHeld =
      fighting ||
      (streetState !== undefined && heldForFight(streetState, streetTime));
    if (fightHeld) {
      pausedLag.current = 0;
      holdUntil.current = 0;
      pendingSneeze.current = 0;
      avoidX.current = 0;
      avoidZ.current = 0;
    }
    const holding = t < holdUntil.current;
    if (holding) {
      pausedLag.current += Math.min(dt, 0.25);
    }
    const now = walkerAt(index, streetTime - pausedLag.current, pose.current);
    if (
      coldDesk.forceNearestNpcSickAt !== heardForceSick.current &&
      coldDesk.forcedSickNpcId === npcId
    ) {
      heardForceSick.current = coldDesk.forceNearestNpcSickAt;
      nextSneeze.current = t + 0.5;
    }
    const avoid = sickAvoidance(coldDesk.cold, Date.now());
    let fleeing = false;
    let outX = now.x;
    let outZ = now.z;
    if (avoid.radius > 0 && !holding && !fightHeld) {
      const dx = now.x + avoidX.current - playerSpot.x;
      const dz = now.z + avoidZ.current - playerSpot.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01 && dist < avoid.radius) {
        fleeing = true;
        const push = Math.min(dt, 0.25) * 1.4 * avoid.speedMult;
        avoidX.current = Math.max(
          -3.2,
          Math.min(3.2, avoidX.current + (dx / dist) * push),
        );
        avoidZ.current = Math.max(
          -3.2,
          Math.min(3.2, avoidZ.current + (dz / dist) * push),
        );
        if (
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
      }
    } else if (!holding) {
      const relax = Math.max(0, 1 - Math.min(dt, 0.25) * 1.5);
      avoidX.current *= relax;
      avoidZ.current *= relax;
    }
    outX += avoidX.current;
    outZ += avoidZ.current;
    walkerPos.current.x = outX;
    walkerPos.current.z = outZ;
    walkerPos.current.yaw = now.yaw;
    g.current.position.set(outX, 0, outZ);
    g.current.rotation.y = now.yaw;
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
      for (let i = 0; i < coldDesk.germClouds.length; i++) {
        const c = coldDesk.germClouds[i];
        const chance = germCloudChance(c, [now.x, now.z], nowMs, false, npcId);
        if (chance > 0 && coldRoll() < chance) {
          healedNpcs.delete(npcId);
          infectedNpcs.set(npcId, nowMs);
          break;
        }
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
        if (!forced && coldRoll() < (sev === "flu" ? 0.45 : 0.3)) {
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
              fromYaw: now.yaw,
              sneezerMasked: npcMasked,
              severity: sev,
              kind: "cough",
              coverKind: covered ? "elbow" : "none",
              indoor: false,
            });
          }
          return;
        }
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
    // knocked down, frozen, staring, or sneezing, she stands; fleeing flu runs
    walking.current.speed =
      fightHeld || now.held || t < holdUntil.current
        ? 0
        : fleeing && avoid.run
          ? p.speed * 2.2
          : p.speed;
    const fightReaction = npcFightReaction(index) ?? now.reaction;
    if (fightReaction !== shown.current) {
      shown.current = fightReaction;
      if (fightReaction)
        walking.current.react = {
          id: reactionClip(fightReaction),
          n: (walking.current.react?.n ?? 0) + 1,
        };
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
    out.clip = "walk";
  };
  return (
    <>
      <group ref={g}>
        <Doll
          look={p.look}
          mood={fighting ? "dance" : "idle"}
          dance={fighting ? "fight-stance" : undefined}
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

/** Per look and stride: 4 looks x 2 strides, each its own instanced mesh. */
// the stands' four looks walk the street too
const LOOKS = FAN_LOOKS;
const STRIDES = ["walk-a", "walk-b"] as const;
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
  if (!person) return null;
  return (
    <instancedMesh
      ref={mesh}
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
  const pose = useRef<PedestrianPose>({ x: 0, z: 0, yaw: 0 });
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
    pedestrianAt(PEDESTRIANS[i], streetSeconds(), pose.current);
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
 * The crowd past the nearest dolls: doll people baked in two stride poses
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
    const t = streetSeconds();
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
      const rest = all.filter((i) => !dolls.current.includes(i));
      picked.current = rest.filter((i) => !PEDESTRIANS[i].bike);
      bikers.current = rest.filter((i) => PEDESTRIANS[i].bike);
    }
    counts.current.fill(0);
    for (const i of picked.current) {
      if (dolls.current.includes(i)) continue;
      const look = i % LOOKS.length;
      walkerAt(i, t, pose.current);
      // standing still (stopped by a car, staring): one pose, not a stride
      // shortcut: a far walker knocked down stays upright; she is a doll
      // when the car that hit her is near, so this shows only past the dolls
      const stride =
        pose.current.held || (t * STEP_RATE + i * 0.37) % 1 < 0.5 ? 0 : 1;
      const slot = look * STRIDES.length + stride;
      const m = meshes.current[slot];
      if (!m || counts.current[slot] >= CROWD_CAP) continue;
      dummy.position.set(pose.current.x, 0.14, pose.current.z);
      dummy.rotation.y = pose.current.yaw;
      dummy.updateMatrix();
      m.setMatrixAt(counts.current[slot]++, dummy.matrix);
    }
    meshes.current.forEach((m, slot) => {
      if (!m) return;
      m.count = counts.current[slot];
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
  const selected =
    npc !== null && npc >= 0
      ? [npc, ...shown.filter((i) => i !== npc).slice(0, drawn - 1)]
      : shown;
  dolls.current = selected;
  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current < REPICK) return;
    last.current = clock.elapsedTime;
    const t = streetSeconds();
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
        <Walker key={i} index={i} />
      ))}
      <CrowdFigures player={player} dolls={dolls} />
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
