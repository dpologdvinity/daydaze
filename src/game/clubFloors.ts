// The walkable floors of two clubs, shared by their rooms (rooms.ts) and
// their walk-in shells in the city (city/walkInShells.ts), which cannot
// import rooms.ts without a cycle through city/layout.ts.
import type { Vec2 } from "./walk.ts";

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
