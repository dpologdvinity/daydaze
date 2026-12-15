// The Velvet Room's measurements and the close-up camera pose for its back
// bar, shared by the scene and the walkable area.
import * as THREE from "three";

/** Half the room's width: walls stand at x = ±ROOM and z = -ROOM. */
export const ROOM = 6;
/** Ceiling height: a hotel bar's 3.5 m, under the 4.6 m the old walls had. */
export const HEIGHT = 3.5;
export const BOOTH = new THREE.Vector3(4.2, 0, 0.7);
export const DANCE = new THREE.Vector3(-2.4, 0, 1.5);

/** The bar counter along the north wall: center x, length, center z. */
export const BAR_CX = -0.8;
export const BAR_LEN = 6.2;
export const BAR_Z = -4.7;
/** The bar stools' x; the seats in seats.ts stand at z = -4.05. */
export const STOOL_XS: readonly number[] = [-3.2, -2.3, -0.5, 0.5, 1.4];
