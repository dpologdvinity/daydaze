// World-only NPC collision registry. Full dolls use their world transform,
// and baked crowds use the very same instance transforms as their renderer.
import { createContext, useLayoutEffect, type RefObject } from "react";
import * as THREE from "three";
import { stepInArea, type WalkArea } from "../../game/area.ts";
import {
  blocksNpcStep,
  createNpcBody,
  type NpcBody,
} from "../../game/npcBodies.ts";
import {
  BODY_HEIGHT,
  circleVsSolidMtv,
  queryNearbySolids,
  type SolidVolume,
} from "../../game/solids.ts";
import { stepTowards } from "../../game/walk.ts";
import type { WalkState } from "../avatar/human/HumanDoll.tsx";

export const NpcSolidScope = createContext(false);

type Motion = {
  source: { current: WalkState };
  shown: { current: WalkState };
};

type Entry = {
  node: THREE.Object3D;
  body: NpcBody;
  height: number;
  motion?: Motion | undefined;
  active: boolean;
  desired: THREE.Vector3;
};

type Instances = {
  mesh: THREE.InstancedMesh;
  bodies: NpcBody[];
  height: number;
};

const dolls = new Set<Entry>();
const batches = new Set<Instances>();
const world = new THREE.Vector3();
const local = new THREE.Vector3();
const desiredLocal = new THREE.Vector3();
const matrix = new THREE.Matrix4();
const mtv = { x: 0, z: 0, depth: 0 };
const nearby: SolidVolume[] = [];
const empty: readonly SolidVolume[] = [];
const playerBody = createNpcBody("local-player", 0, 0, 0);
let nextId = 0;

export function registerNpc(
  node: THREE.Object3D,
  height: number,
  radius = 0.35,
  motion?: Motion,
): () => void {
  const entry: Entry = {
    node,
    height,
    motion,
    body: createNpcBody(`npc-${nextId++}`, 0, 0, 0, radius, height),
    active: false,
    desired: new THREE.Vector3(),
  };
  dolls.add(entry);
  return () => {
    dolls.delete(entry);
  };
}

export function registerNpcInstances(
  mesh: THREE.InstancedMesh,
  height = 1.8,
): () => void {
  const batch: Instances = {
    mesh,
    height,
    bodies: Array.from({ length: mesh.instanceMatrix.count }, () =>
      createNpcBody(`npc-instance-${nextId++}`, 0, 0, 0),
    ),
  };
  batches.add(batch);
  return () => {
    batches.delete(batch);
  };
}

export function useNpcInstances(
  ref: RefObject<THREE.InstancedMesh | null>,
  ready: unknown,
  height = 1.8,
): void {
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (mesh) return registerNpcInstances(mesh, height);
  }, [ref, ready, height]);
}

function visible(node: THREE.Object3D): boolean {
  for (let n: THREE.Object3D | null = node; n; n = n.parent)
    if (!n.visible) return false;
  return true;
}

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
  const from: readonly [number, number] = [body.shape.cx, body.shape.cz];
  const to: readonly [number, number] = [desired.x, desired.z];
  const speed = Math.max(0, motion.source.current.speed);
  const step = Math.min(0.25, speed * dt);
  const next =
    desired.y < 1.5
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

function blockedBySolid(
  statics: readonly SolidVolume[],
  x: number,
  y: number,
  z: number,
  body: NpcBody,
): boolean {
  queryNearbySolids(statics, empty, x, z, body.shape.r, nearby);
  return nearby.some(
    (solid) =>
      solid.topY > y + 0.5 &&
      solid.baseY < y + BODY_HEIGHT &&
      circleVsSolidMtv(x, z, body.shape.r, solid, mtv),
  );
}

/** Collect before the player's fixed steps. Hidden or unmounted NPCs have
 * no collider. The player is temporarily part of moving NPC avoidance. */
export function collectNpcBodies(
  out: NpcBody[],
  area: WalkArea,
  statics: readonly SolidVolume[],
  player: THREE.Vector3 | null,
  dt: number,
): void {
  out.length = 0;
  for (const entry of dolls) {
    const { node, body, motion, desired, height } = entry;
    const actor = node.children.length
      ? node.children.find((child) => child.visible)
      : node;
    if (!actor || !visible(node)) {
      entry.active = false;
      continue;
    }
    if (motion) node.position.set(0, 0, 0);
    actor.getWorldPosition(desired);
    if (!motion || !entry.active) place(body, desired, height);
    entry.active = true;
    out.push(body);
  }
  for (const { mesh, bodies, height } of batches) {
    if (!visible(mesh)) continue;
    mesh.updateWorldMatrix(true, false);
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      world.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
      const body = bodies[i];
      if (player && Math.hypot(world.x - player.x, world.z - player.z) > 16)
        continue;
      place(body, world, height);
      out.push(body);
    }
  }
  if (player) {
    place(playerBody, player, 1.8);
    out.push(playerBody);
  }
  for (const entry of dolls) {
    if (entry.active && entry.motion) moveNpc(entry, area, out, statics, dt);
  }
  if (player) out.pop();
}
