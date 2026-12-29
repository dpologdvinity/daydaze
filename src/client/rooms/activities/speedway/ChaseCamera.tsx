// The camera that follows the car in a race, part of `activities/speedway`
// (mounted by `../Speedway.tsx` while a drive session runs): from behind and
// above, or from the car's right in side view, with a steadier, higher shot
// and no shake under reduced motion. Damping holds at any frame rate. It also
// publishes the car's position as `driving.focus` for other systems (such as
// the city streaming) while it runs.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, type RefObject } from "react";
import * as THREE from "three";
import { driving } from "../../../world/driving.ts";
import { useReducedMotion } from "../../../motion.ts";

// Reduced motion gets the steadier, higher shot with no shake. Damping is
// the share of the gap closed per 60 Hz frame, so it holds at any frame rate.
/**
 * Per-mode follow shot, meters behind and above the car (the arena doubles
 * them), the damping, and the camera shake amplitude in meters at full speed.
 */
const CHASE = {
  calm: { back: 9, up: 5, damping: 0.05, shake: 0 },
  lively: { back: 6, up: 2.5, damping: 0.1, shake: 0.03 },
} as const;
/** Side view: meters out to the car's right and up. */
const SIDE = { out: 10, up: 3.5 };

// Scratch values reused every frame so the camera loop allocates nothing.
const goal = new THREE.Vector3();
const aim = new THREE.Vector3();
const chaseFocus = { x: 0, y: 1, z: 0 };

/**
 * Follows the player's car from behind, or from its right in side view. The
 * car's yaw uses walk.ts's convention: forward is (sin yaw, cos yaw) in x, z.
 * `target` is the car's object; with no target or no drive session it does
 * nothing and clears `driving.focus`. The shake is a 31 rad/s sideways
 * (x) wobble scaled by speed (full at 20 m/s or more).
 */
export function ChaseCamera({
  target,
}: {
  target: RefObject<THREE.Object3D | null>;
}) {
  const camera = useThree((s) => s.camera);
  const calm = useReducedMotion();
  useEffect(
    () => () => {
      driving.focus = null;
    },
    [],
  );
  useFrame((state, dt) => {
    const car = target.current;
    const session = driving.session;
    if (!car || !session) {
      driving.focus = null;
      return;
    }
    const { x, y, z } = car.position;
    chaseFocus.x = x;
    chaseFocus.y = y + 1;
    chaseFocus.z = z;
    driving.focus = chaseFocus;
    const fx = Math.sin(car.rotation.y);
    const fz = Math.cos(car.rotation.y);
    const base = calm ? CHASE.calm : CHASE.lively;
    // the arena is far smaller than a track, so its shot stands further off
    const scale = session.kind === "bumpers" ? 2 : 1;
    const back = base.back * scale;
    const up = base.up * scale;
    const speed =
      session.kind === "race"
        ? session.race.cars[0].state.speed
        : session.kind === "city"
          ? session.car.speed
          : session.cars[0].state.speed;
    const shake =
      base.shake *
      Math.min(1, Math.abs(speed) / 20) *
      Math.sin(state.clock.elapsedTime * 31);
    if (driving.sideView) {
      // the right-hand side, which is (-fz, fx) for this heading
      goal.set(x - fz * SIDE.out, y + SIDE.up, z + fx * SIDE.out);
      aim.set(x, y + 1, z);
    } else {
      goal.set(x - fx * back, y + up, z - fz * back);
      aim.set(x + fx * 2, y + 1, z + fz * 2);
    }
    goal.x += shake;
    // frame-rate independent smoothing: the same fraction per second at any fps
    const ease = 1 - Math.pow(1 - base.damping, dt * 60);
    camera.position.lerp(goal, ease);
    camera.lookAt(aim);
  });
  return null;
}
