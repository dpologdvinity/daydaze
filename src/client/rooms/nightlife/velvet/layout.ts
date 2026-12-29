// The Velvet Room's measurements (meters, +x east, +z south), shared by the
// scene (../VelvetRoom.tsx and the other files in this folder) and the
// walkable area. There is no camera pose here, despite older notes.
import * as THREE from "three";

/** Half the room's width: walls stand at x = ±ROOM and z = -ROOM. */
export const ROOM = 6;
/** Ceiling height: a hotel bar's 3.5 m, under the 4.6 m the old walls had. */
export const HEIGHT = 3.5;
/** Center of the booth's table (the oxblood booth on the east side). */
export const BOOTH = new THREE.Vector3(4.2, 0, 0.7);
/** Center of the oak dance inlay on the west side (x, 0, z). */
export const DANCE = new THREE.Vector3(-2.4, 0, 1.5);

/** The bar counter along the north wall: center x, length along x, center z (meters). */
export const BAR_CX = -0.8;
export const BAR_LEN = 6.2;
export const BAR_Z = -4.7;
// Bar stool positions live with the walkable layout in src/game; re-exported
// so the room's pieces import every measurement from here.
export {
  STOOL_XS,
  STOOL_Z,
} from "../../../../game/venues/nightlife/velvetRoom.ts";
