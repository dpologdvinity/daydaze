// Written by PlayerController each frame (meters, world x/y/z).
/** Where the player stands, copied each frame for panels outside the canvas
 * that appear by place (the beach volleyball net) and for NPC cold reach,
 * which also checks the floor (y). */
export const playerSpot = { x: 0, y: 0, z: 0, yaw: 0 };
