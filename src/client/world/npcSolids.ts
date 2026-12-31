// World-only NPC collision registry. Full dolls use their world transform,
// and baked crowds use the very same instance transforms as their renderer.
// Each frame PlayerController calls collectNpcBodies before the player's fixed
// steps: it gathers every visible NPC's circle body (dolls, instanced crowds),
// moves scripted dolls around obstacles and people, and keeps a snapshot that
// gameplay actors use (stepNpcActor, stepSceneNpcActor) to share the same
// clearance. Lengths are meters; y is the floor height of the body's base.
import { createContext, useLayoutEffect, type RefObject } from "react";
import * as THREE from "three";
import { isBlocked, stepInArea, type WalkArea } from "../../game/area.ts";
import {
  blocksNpcStep,
  createNpcBody,
  npcOccupies,
  type NpcBody,
} from "../../game/core/npcBodies.ts";
import {
  BODY_HEIGHT,
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../../game/core/solids.ts";
import { stepTowards, type Vec2 } from "../../game/core/walk.ts";
import type { WalkState } from "../avatar/human/HumanDoll.tsx";

/** True inside World's scene subtree: dolls there register as solid NPCs (Doll.tsx reads it). */
export const NpcSolidScope = createContext(false);

/** A scripted doll's walk state: `source` is what its animation wants, `shown` what is drawn once collisions have limited it. */
type Motion = {
  source: { current: WalkState };
  shown: { current: WalkState };
};

/**
 * One registered full doll. `active` means its body is in the collision set
 * this frame; `ready` means its destination was read this pass; `pace` is its
 * last natural speed in m/s; `from`, `to` and `desired` are scratch for moveNpc.
 */
type Entry = {
  node: THREE.Object3D;
  body: NpcBody;
  height: number;
  motion?: Motion | undefined;
  active: boolean;
  ready: boolean;
  pace: number;
  from: [number, number];
  to: [number, number];
  desired: THREE.Vector3;
};

/** An instanced crowd: one body per instance, kept in step with its matrices. */
type Instances = {
  mesh: THREE.InstancedMesh;
  bodies: NpcBody[];
  height: number;
};

// Registries, and scratch objects reused every frame so collecting allocates nothing.
const dolls = new Set<Entry>();
const batches = new Set<Instances>();
const world = new THREE.Vector3();
const local = new THREE.Vector3();
const desiredLocal = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const mtv = { x: 0, z: 0, depth: 0 };
const nearby: SolidVolume[] = [];
const empty: readonly SolidVolume[] = [];
const noBodies: readonly NpcBody[] = [];
// the player's own body (1.8 m tall), so moving NPCs avoid her
const playerBody = createNpcBody("local-player", 0, 0, 0);
const playerOnly = [playerBody];
let playerPresent = false;
/** Counter for unique body ids. */
let nextId = 0;
/** Every active NPC body this pass (the player's is added only while dolls move, then removed). */
const actorBodies: NpcBody[] = [];
// the area, statics and dynamics of the latest collection, for stepSceneNpcActor
let lastArea: WalkArea | null = null;
let lastStatics: readonly SolidVolume[] = [];
let lastDynamics: readonly SolidVolume[] = empty;

/** Latest world body snapshot for authoritative movement outside the collector. Excludes the player; the array is reused, so copy it to keep it past the next frame. */
export function currentNpcBodies(): readonly NpcBody[] {
  return actorBodies;
}

/**
 * Registers a full doll as a solid NPC. `node` is her group, `height` and
 * `radius` size her body (meters), `motion` (scripted dolls) lets the collector
 * move her visible position around obstacles, and `group` prefixes her body id.
 * Returns the unregister function.
 */
export function registerNpc(
  node: THREE.Object3D,
  height: number,
  radius = 0.35,
  motion?: Motion,
  group = "npc",
): () => void {
  const entry: Entry = {
    node,
    height,
    motion,
    body: createNpcBody(`${group}-${nextId++}`, 0, 0, 0, radius, height),
    active: false,
    ready: false,
    pace: 1.2,
    from: [0, 0],
    to: [0, 0],
    desired: new THREE.Vector3(),
  };
  dolls.add(entry);
  return () => {
    dolls.delete(entry);
  };
}

/**
 * Registers an instanced crowd: each instance (matrix) gets a body, or the
 * given `physical` bodies are used. Instances scaled to ~0 are skipped as absent.
 * Returns the unregister function.
 */
export function registerNpcInstances(
  mesh: THREE.InstancedMesh,
  height = 1.8,
  group = "npc",
  physical?: NpcBody[],
): () => void {
  const batch: Instances = {
    mesh,
    height,
    bodies:
      physical ??
      Array.from({ length: mesh.instanceMatrix.count }, () =>
        createNpcBody(`${group}-instance-${nextId++}`, 0, 0, 0),
      ),
  };
  batches.add(batch);
  return () => {
    batches.delete(batch);
  };
}

/** Registers `ref`'s instanced mesh while mounted; re-registers it whenever `ready` changes (e.g. once instances exist). */
export function useNpcInstances(
  ref: RefObject<THREE.InstancedMesh | null>,
  ready: unknown,
  height = 1.8,
  group = "npc",
): void {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) return registerNpcInstances(mesh, height, group);
  }, [ref, ready, height, group]);
}

/** Whether the node and all its ancestors are visible. */
function visible(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent)
    if (!n.visible) return false;
  return true;
}

/** Moves a body to `pos` (its feet) with a given height. */
function place(body: NpcBody, pos: THREE.Vector3, height: number): void {
  body.shape.cx = pos.x;
  body.shape.cz = pos.z;
  body.baseY = pos.y;
  body.topY = pos.y + height;
}

/** Update the moving doll's visible position and collision body together.
 * The source animation supplies a destination; the actual movement uses
 * the same walkable area as the player and yields to other people. */
function moveNpc(
  entry: Entry,
  area: WalkArea,
  people: readonly NpcBody[],
  statics: readonly SolidVolume[],
  dt: number,
): void {
  const { node, body, desired, motion } = entry;
  if (!motion || !node.parent) return;
  const { from, to } = entry;
  from[0] = body.shape.cx;
  from[1] = body.shape.cz;
  to[0] = desired.x;
  to[1] = desired.z;
  if (motion.source.current.speed > 0) entry.pace = motion.source.current.speed;
  // A scripted stop can arrive before the blocked body catches up. Keep its
  // last natural pace until it has physically reached the destination.
  const step = Math.min(0.25, entry.pace * dt);
  const next =
    desired.y < 1.5 || statics.length === 0
      ? stepInArea(area, from, to, step)
      : stepTowards(from, to, step);
  const blocked =
    blocksNpcStep(people, from, next, desired.y, body) ||
    blockedBySolid(statics, next[0], desired.y, next[1], body);
  if (!blocked) {
    body.shape.cx = next[0];
    body.shape.cz = next[1];
  }
  body.baseY = desired.y;
  body.topY = desired.y + entry.height;
  local.set(body.shape.cx, desired.y, body.shape.cz);
  node.parent.worldToLocal(local);
  node.parent.worldToLocal(desiredLocal.copy(desired));
  node.position.copy(local.sub(desiredLocal));
  Object.assign(motion.shown.current, motion.source.current);
  motion.shown.current.speed =
    dt > 0
      ? Math.hypot(body.shape.cx - from[0], body.shape.cz - from[1]) / dt
      : 0;
}

/** Whether a body at (x, y, z) would overlap a solid it cannot step over (0.03 m step-up). */
function blockedBySolid(
  statics: readonly SolidVolume[],
  x: number,
  y: number,
  z: number,
  body: NpcBody,
): boolean {
  queryNearbySolids(statics, lastDynamics, x, z, body.shape.r, nearby);
  for (const solid of nearby) {
    if (
      solid.topY > y + 0.03 &&
      solid.baseY < y + BODY_HEIGHT &&
      circleVsSolidMtv(x, z, body.shape.r, solid, mtv)
    )
      return true;
  }
  return false;
}

/** Whether `at` (x, z) at height `y` is clear ground for a gameplay actor to appear: walkable, and free of NPCs, the player and solids. */
export function npcSpawnClear(
  area: WalkArea,
  statics: readonly SolidVolume[],
  at: Vec2,
  y: number,
): boolean {
  return (
    !isBlocked(area, at) &&
    !npcOccupies(actorBodies, at, y) &&
    !(playerPresent && npcOccupies(playerOnly, at, y)) &&
    !blockedBySolid(statics, at[0], y, at[1], playerBody)
  );
}

/** The body of the active registered doll that `owner` is (or is inside), if any. */
function actorBody(owner: THREE.Object3D | null): NpcBody | undefined {
  if (!owner) return undefined;
  for (const entry of dolls) {
    if (!entry.active) continue;
    for (
      let node: THREE.Object3D | null = entry.node;
      node;
      node = node.parent
    ) {
      if (node === owner) return entry.body;
    }
  }
  return undefined;
}

/** Move a gameplay actor at its authoritative position, using the same
 * clearance as the visible crowd. Returns the new position, or `from` when blocked.
 * With `out`, the position is written into it and `out` is returned (no new pair); `out` must not be `from`. */
export function stepNpcActor(
  owner: THREE.Object3D | null,
  area: WalkArea,
  statics: readonly SolidVolume[],
  from: Vec2,
  to: Vec2,
  y: number,
  step: number,
  out?: [number, number],
): Vec2 {
  return stepNpcBody(
    actorBody(owner),
    area,
    statics,
    from,
    to,
    y,
    step,
    noBodies,
    out,
  );
}

/** Instanced actors and full dolls share the same authoritative clearance. `own` is her body (updated on success), `additional` are extra bodies to avoid; returns `from` when blocked. With `out`, the result is written into it and `out` is returned (no new pair); `out` must not be `from`. */
export function stepNpcBody(
  own: NpcBody | undefined,
  area: WalkArea,
  statics: readonly SolidVolume[],
  from: Vec2,
  to: Vec2,
  y: number,
  step: number,
  additional: readonly NpcBody[] = noBodies,
  out?: [number, number],
): Vec2 {
  const next = stepInArea(area, from, to, step, out);
  if (
    blocksNpcStep(actorBodies, from, next, y, own) ||
    blocksNpcStep(additional, from, next, y, own) ||
    (playerPresent && blocksNpcStep(playerOnly, from, next, y)) ||
    blockedBySolid(statics, next[0], y, next[1], own ?? playerBody)
  ) {
    if (!out) return from;
    out[0] = from[0];
    out[1] = from[1];
    return out;
  }
  if (own) {
    own.shape.cx = next[0];
    own.shape.cz = next[1];
  }
  return next;
}

/** Gameplay actors that step after the player use her newly accepted position. */
export function syncNpcPlayerPosition(position: THREE.Vector3): void {
  if (playerPresent) place(playerBody, position, 1.8);
}

/** Actors shared between the city and stand-alone venues use the active scene's
 * collision geometry, as collected immediately before the player's walk. */
export function stepSceneNpcActor(
  owner: THREE.Object3D | null,
  from: Vec2,
  to: Vec2,
  y: number,
  step: number,
): Vec2 {
  return lastArea && actorBody(owner)
    ? stepNpcActor(owner, lastArea, lastStatics, from, to, y, step)
    : from;
}

/** Collect before the player's fixed steps. Hidden or unmounted NPCs have
 * no collider. The player is temporarily part of moving NPC avoidance.
 * `out` receives the bodies the player's walk should collide with (instanced
 * crowd members only within 16 m of her); `dt` is the frame time in seconds. */
export function collectNpcBodies(
  out: NpcBody[],
  area: WalkArea,
  statics: readonly SolidVolume[],
  player: THREE.Vector3 | null,
  dt: number,
  dynamics: readonly SolidVolume[] = empty,
): void {
  out.length = 0;
  actorBodies.length = 0;
  lastArea = area;
  lastStatics = statics;
  lastDynamics = dynamics;
  playerPresent = player !== null;
  for (const entry of dolls) {
    const { node, body, motion, desired, height } = entry;
    let actor: THREE.Object3D | undefined = node;
    if (node.children.length) {
      actor = undefined;
      for (const child of node.children) {
        if (child.visible) {
          actor = child;
          break;
        }
      }
    }
    entry.ready = false;
    if (!actor || !visible(motion && node.parent ? node.parent : node)) {
      entry.active = false;
      continue;
    }
    if (motion) node.position.set(0, 0, 0);
    actor.getWorldPosition(desired);
    entry.ready = true;
    if (!motion) {
      place(body, desired, height);
      entry.active = true;
    }
    if (entry.active) {
      out.push(body);
      actorBodies.push(body);
    }
  }
  for (const { mesh, bodies, height } of batches) {
    if (!visible(mesh)) continue;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      // A size-zero crowd figure has not arrived or has already left.
      if (
        Math.hypot(matrix.elements[0], matrix.elements[1], matrix.elements[2]) <
        1e-4
      )
        continue;
      world.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
      const body = bodies[i];
      place(body, world, height);
      actorBodies.push(body);
      if (!player || Math.hypot(world.x - player.x, world.z - player.z) <= 16)
        out.push(body);
    }
  }
  const playerIndex = actorBodies.length;
  if (player) {
    place(playerBody, player, 1.8);
    actorBodies.push(playerBody);
  }
  for (const entry of dolls) {
    if (!entry.motion || !entry.ready) continue;
    if (!entry.active) {
      const { node, desired, body, height, to } = entry;
      to[0] = desired.x;
      to[1] = desired.z;
      const blocked =
        npcOccupies(actorBodies, to, desired.y) ||
        blockedBySolid(statics, desired.x, desired.y, desired.z, body) ||
        ((desired.y < 1.5 || statics.length === 0) && isBlocked(area, to));
      node.visible = !blocked;
      if (blocked) continue;
      place(body, desired, height);
      entry.active = true;
      out.push(body);
      actorBodies.push(body);
    }
    moveNpc(entry, area, actorBodies, statics, dt);
  }
  if (player) actorBodies.splice(playerIndex, 1);
}
