// Pulse's measurements: walls, DJ booth, bar, dance floor and podiums, shared
// by the set, the crowd and the walkable area.
import * as THREE from "three";

/** Walls: the side walls at x = ±WALL_X and the back at z = BACK_Z. The street side is open. */
export const WALL_X = 6.6;
export const BACK_Z = -7;
/** Ceiling height: a warehouse club's 5 m, black, with truss at TRUSS_Y. */
export const HEIGHT = 5;
export const TRUSS_Y = 4.2;

/** The DJ booth's counter front, against the back of the dance floor. */
export const DJ_BOOTH = new THREE.Vector3(0, 0, -5.3);
/** The bartender's counter runs down the left wall. */
export const BAR_X = -5.9;
/** The dance floor's center on the XZ plane. */
export const DANCE = new THREE.Vector2(0, 1.2);

/** Podium centers; the dancers stand on top at PODIUM_TOP. */
export const PODIUMS: readonly THREE.Vector3[] = [
  new THREE.Vector3(-3.4, 0, -5.1),
  new THREE.Vector3(3.4, 0, -5.1),
];
export const PODIUM_TOP = 0.5;
