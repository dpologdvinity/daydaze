// The city's arrival shot (CameraRig's ROOM_SHOTS.city) is framed in world
// coordinates around the plaza spawn. Anyone who arrives elsewhere (a saved
// spot, ?at= in a screenshot) would start 280 m from the beach they stand on,
// with the city streaming for the wrong place, so the shot moves with her.
import * as THREE from "three";

type Shot = { eye: THREE.Vector3; look: THREE.Vector3 };

/** `shot` moved sideways by how far `at` is from `spawn`; height is kept. */
export function arrivalShot(
  shot: Shot,
  at: readonly [number, number],
  spawn: readonly [number, number],
): Shot {
  const move = new THREE.Vector3(at[0] - spawn[0], 0, at[1] - spawn[1]);
  return {
    eye: shot.eye.clone().add(move),
    look: shot.look.clone().add(move),
  };
}
