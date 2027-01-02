// Idle movement for a standing NPC (game/idleWander.ts): she steps around her
// spot, turns now and then, and (staff) turns to face a player who walks up.
// Steps go through the NPC collision registry (stepSceneNpcActor), so she never
// walks into furniture, another NPC or the player; a blocked step just leaves
// her where she is. Her doll plays its walk clip from `walk` while she moves.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { newWanderGoal, wanderGoal } from "../../game/dance/idleWander.ts";
import { npcGlancing } from "../../game/effects/substances.ts";
import type { WalkState } from "../avatar/Doll.tsx";
import { liveParanoia } from "../effects/high.ts";
import { useReducedMotion } from "../motion.ts";
import { stepSceneNpcActor } from "./npcSolids.ts";
import { playerSpot } from "./playerSpot.ts";

/** An unhurried step, in meters per second. */
const PACE = 0.55;
/** A player this close (same floor) gets looked at. */
const FACE_PLAYER = 2;
/** Close enough to her goal to stop walking. */
const ARRIVED = 0.03;

// scratch, written and read within one NPC's frame (no allocation in useFrame)
const goal = newWanderGoal();
const world = new THREE.Vector3();
const target = new THREE.Vector3();
const quat = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");
const from: [number, number] = [0, 0];
const to: [number, number] = [0, 0];

/** `angle` turned a share `k` of the short way toward `aim`. */
export const turnToward = (angle: number, aim: number, k: number): number =>
  angle + Math.atan2(Math.sin(aim - angle), Math.cos(aim - angle)) * k;

/** What useWander hands back: attach `group` to the NPC and feed `walk` to her doll. */
export type Wander = {
  /** The group that moves: wrap the doll (and anything that follows her) in it. */
  group: RefObject<THREE.Group | null>;
  /** Her doll's walk state (pass with `scriptedNpcMotion`). */
  walk: { current: WalkState };
};

/**
 * Idle movement for one NPC. `seed` makes her goals her own, `radius` is how
 * far (meters, in her parent's space) she strays from her spot, `on` switches
 * it off (she then stands still), and `facePlayer` makes her turn to a player
 * within FACE_PLAYER meters on her floor. Does nothing under reduced motion.
 */
export function useWander(
  seed: number,
  radius: number,
  on: boolean,
  facePlayer = false,
  /** Holds her spot (she's talking) but still turns to face the player. */
  stay = false,
): Wander {
  const group = useRef<THREE.Group>(null);
  const walk = useMemo<{ current: WalkState }>(
    () => ({ current: { speed: 0 } }),
    [],
  );
  const calm = useReducedMotion();
  useFrame(({ clock }, dt) => {
    const node = group.current;
    walk.current.speed = 0;
    if (!on || calm || !node?.parent || !(dt > 0)) return;
    const parent = node.parent;
    // turn rate: a share of the remaining angle each frame (about a quarter second to settle)
    const k = Math.min(1, dt * 4);
    node.getWorldPosition(world);
    const px = playerSpot.x - world.x;
    const pz = playerSpot.z - world.z;
    const dist = Math.hypot(px, pz);
    const sameFloor = Math.abs(playerSpot.y - world.y) < 1.5;
    if (
      sameFloor &&
      ((facePlayer && dist < FACE_PLAYER) ||
        npcGlancing(
          clock.elapsedTime,
          seed,
          FACE_PLAYER,
          dist,
          liveParanoia.glanceChance,
        ))
    ) {
      // aim in the parent's frame: world bearing minus the parent's yaw
      parent.getWorldQuaternion(quat);
      euler.setFromQuaternion(quat);
      node.rotation.y = turnToward(
        node.rotation.y,
        Math.atan2(px, pz) - euler.y,
        k,
      );
      return;
    }
    if (stay) return;
    wanderGoal(seed, clock.elapsedTime, radius, goal);
    const ox = goal.x - node.position.x;
    const oz = goal.z - node.position.z;
    if (Math.hypot(ox, oz) > ARRIVED) {
      parent.localToWorld(target.set(goal.x, node.position.y, goal.z));
      from[0] = world.x;
      from[1] = world.z;
      to[0] = target.x;
      to[1] = target.z;
      const next = stepSceneNpcActor(node, from, to, world.y, PACE * dt);
      const moved = Math.hypot(next[0] - from[0], next[1] - from[1]);
      if (moved > 0) {
        parent.worldToLocal(target.set(next[0], world.y, next[1]));
        node.position.x = target.x;
        node.position.z = target.z;
        walk.current.speed = moved / dt;
        node.rotation.y = turnToward(node.rotation.y, Math.atan2(ox, oz), k);
        return;
      }
    }
    node.rotation.y = turnToward(node.rotation.y, goal.yaw, k / 2);
  });
  return { group, walk };
}
