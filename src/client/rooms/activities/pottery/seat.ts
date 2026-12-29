// World-space placement for Clay Day's player wheel seat so throwing from
// the walk-in studio seats her at the wheel inside the city rather than at the
// city origin. Used by `../Pottery.tsx` each frame the wheel is in use.
import * as THREE from "three";

/** Where she sits, in the pottery room's own frame (meters; y is the seat
 * height): at the middle wheel's stool, 0.45 m north of the room origin and
 * 1.35 m in front (south) of the wheel at z -1.8. */
export const WHEEL_SEAT_LOCAL = [0, 0.07, -0.45] as const;
/** Her facing in room space (0 faces +z): half a turn, so she faces north (-z). */
export const WHEEL_SEAT_YAW = Math.PI;

// Scratch vector reused across calls (not re-entrant, never allocated per frame).
const FORWARD = new THREE.Vector3();

/**
 * Transform Clay Day's room-local wheel seat into world space using the room
 * group's matrixWorld (position, rotation, and any walk-in inset scale).
 * Writes the position into `outPos` (a new vector by default) and returns it
 * with the world yaw (0 faces +z) of the seat facing.
 */
export function wheelSeatWorld(
  matrixWorld: THREE.Matrix4,
  outPos: THREE.Vector3 = new THREE.Vector3(),
): { position: THREE.Vector3; yaw: number } {
  outPos.set(WHEEL_SEAT_LOCAL[0], WHEEL_SEAT_LOCAL[1], WHEEL_SEAT_LOCAL[2]);
  outPos.applyMatrix4(matrixWorld);
  FORWARD.set(
    Math.sin(WHEEL_SEAT_YAW),
    0,
    Math.cos(WHEEL_SEAT_YAW),
  ).transformDirection(matrixWorld);
  return { position: outPos, yaw: Math.atan2(FORWARD.x, FORWARD.z) };
}
