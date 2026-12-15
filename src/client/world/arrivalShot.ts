// The city's wide shot (CameraRig's ROOM_SHOTS.city) is framed in world
// coordinates around the plaza spawn. For anyone standing elsewhere (a saved
// spot, ?at= in a screenshot) the camera flew to the plaza, 280 m from the
// beach she stands on, while the city streamed for the beach: so the shot
// moves with her.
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
