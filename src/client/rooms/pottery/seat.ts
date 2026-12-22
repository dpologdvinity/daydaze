// World-space placement for Clay Day's player wheel seat so throwing from
// the walk-in studio seats her at the wheel inside the city rather than at the
// city origin.
import * as THREE from "three";

export const WHEEL_SEAT_LOCAL = [0, 0.07, -0.45] as const;
export const WHEEL_SEAT_YAW = Math.PI;

const FORWARD = new THREE.Vector3();

/**
 * Transform Clay Day's room-local wheel seat into world space using the room
 * group's matrixWorld (position, rotation, and any walk-in inset scale).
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
