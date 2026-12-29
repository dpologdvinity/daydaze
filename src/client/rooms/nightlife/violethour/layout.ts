// The Violet Hour's measurements: walls, bar counter and tables, shared by
// the decor (./Decor.tsx, ./build.ts, ./Npcs.tsx, ../VioletHour.tsx) and the
// walkable area. Meters, +x east, +z south.
import * as THREE from "three";

/** Walls: the side walls at x = ±WALL_X and the back at z = BACK_Z. The front is open to the street. */
export const WALL_X = 6;
export const BACK_Z = -6;
/** Ceiling height: a hotel cocktail room's 3.4 m, under tin tiles and a cove. */
export const HEIGHT = 3.4;

/** The bar counter along the back wall: z of its front face, center x and length along x (meters). */
export const BAR_Z = -4.9;
export const BAR_CENTER_X = -2.3;
export const BAR_LENGTH = 6;
/** The bar stools' x; they stand at z = BAR_Z + 0.65. */
export const STOOL_XS: readonly number[] = [-4.6, -3.5, -2.4, -1.3, -0.2];

/** The reading nook past the floor's east (right) edge: a low table at this point and two wingbacks west of it. */
export const NOOK = new THREE.Vector3(4.9, 0, 0);

/** The small dance floor's center on the XZ plane: `x` east, `y` holds the room z (south). */
export const DANCE = new THREE.Vector2(-1, 1.4);

/** The regulars' corner: a round table (center) and a banquette on the west (left) wall. */
export const CORNER_TABLE = new THREE.Vector3(-4.3, 0, 3.6);
