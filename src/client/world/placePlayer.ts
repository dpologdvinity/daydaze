// Puts the player's doll on a point at once. Split out of PlayerController.tsx
// so modules that only need to move the doll (net/ride.ts) and their tests do
// not load the whole controller (React, three.js, the walker loop).

import type { Player } from "./PlayerController.tsx";

/** Puts the player on a point at once, without walking there. */
export function placePlayer(player: Player, x: number, z: number) {
  player.walk.pos = [x, z];
  player.walk.y = 0;
  player.walk.vy = 0;
  player.walk.grounded = true;
  player.walk.supportId = null;
  player.walk.climb = null;
  player.before.pos = player.walk.pos;
  player.before.yaw = player.walk.yaw;
  player.before.y = 0;
  player.pos.set(x, 0, z);
  player.acc = 0;
  player.placeSeq++;
}
