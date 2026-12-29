// The walkable floors of two clubs, Clay Day and the Aquarium, shared by their
// rooms (rooms.ts) and their walk-in shells in the city (city/walkInShells.ts),
// which cannot import rooms.ts without a cycle through city/layout.ts.
import type { Vec2 } from "../../core/walk.ts";

// Velvet Room (prototype lounge): walls at x = +-6 and z = -6, open towards the
// camera at z = +6. The prototype clamped walking to x +-5.3, z -3.9..5.5,
// which keeps the player in front of the bar counter. The notch on the right
// wall wraps the round booth at (4.2, 0.7); every vertex and chord stays at
// least 1.9 m from its center, the prototype's keep-out radius.
export const VELVET_ROOM_FLOOR: readonly Vec2[] = [
  [-5.3, -3.9],
  [5.3, -3.9],
  [5.3, -1.0],
  [4.2, -1.3],
  [3.2, -1.05],
  [2.45, -0.3],
  [2.2, 0.7],
  [2.45, 1.7],
  [3.2, 2.45],
  [4.2, 2.7],
  [5.3, 2.4],
  [5.3, 5.5],
  [-5.3, 5.5],
];

// Pulse: a 10.8 m x 9.1 m dance club. The DJ booth and the podiums stand
// behind the back edge at z = -3.5; the bar runs down the left wall.
export const PULSE_FLOOR: readonly Vec2[] = [
  [-5.4, -3.5],
  [5.4, -3.5],
  [5.4, 5.6],
  [-5.4, 5.6],
];

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

// Clay Day: a 12 m x 9.8 m studio with the wheels along the middle, the kiln
// bench on the back wall and the glaze shelf on the east side.
export const POTTERY_FLOOR: readonly Vec2[] = box(-6, -4.8, 6, 5);
/** Clay Day's solid furniture: three wheels, the kiln bench, the glaze shelf
 * and one more fixture on the east side (room-local meters). */
export const POTTERY_BLOCKERS: readonly (readonly Vec2[])[] = [
  box(-4.8, -2.7, -3.2, -0.9),
  box(2.2, -2.7, 3.8, -0.9),
  box(-0.8, -2.7, 0.8, -0.9),
  box(-5.9, -4.8, 1.8, -3.7),
  box(3.8, -4.8, 5.8, -3),
  box(4.25, 0.05, 5.35, 2.15),
];

// The Aquarium: a 16 m x 14 m hall. The shark tunnel runs down the middle
// (z -6..1), the jellyfish room is the left bay and the reef wall the right;
// the touch pool sits by the door.
/** The Aquarium's floor; its exhibits are scenery, so it has no blockers here. */
export const AQUARIUM_FLOOR: readonly Vec2[] = box(-8, -7, 8, 7);
