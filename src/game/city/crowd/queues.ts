// The people waiting outside the clubs: three in the queue, four behind them
// and a bouncer at each end of the door (buildings with `queue: true`). Pure
// positions and looks; src/client/city/crowd/QueueCrowd.tsx draws them as baked
// doll people (src/game/social/crowd.ts), one instanced mesh per look. They stand
// facing the door.

import { BUILDINGS } from "../layout.ts";
import { frontOf } from "../street/dressing.ts";
import { hash } from "../hash.ts";
import { CROWD_TRIS, type CrowdLook } from "../../social/crowd.ts";

/** The looks in line (crowdUrl(look, "idle", "near")). */
export const QUEUE_LOOKS: readonly CrowdLook[] = [
  "male-a",
  "female-c",
  "male-d",
  "female-a",
  "male-c",
  "male-e",
  "female-b",
  "female-d",
];
/** On the low tier, queues farther than this (meters, from where the plan was
 * cut) are not drawn. */
export const QUEUE_NEAR_LOW = 80;
/** The same draw distance on the higher tiers (meters). */
export const QUEUE_NEAR = 130;
/** The dearest queued person's triangles (budget.test.ts checks the files). */
export const QUEUE_PERSON_TRIS = CROWD_TRIS.near;
/** A queued person's look, one of the baked crowd looks. */
export type QueueLook = CrowdLook;
/** The bouncers are always these two. */
const BOUNCERS: readonly QueueLook[] = ["male-d", "male-e"];

/** One standing place: world position (m), facing (radians, 0 faces +z, south) and the look. */
export type QueueSpot = { x: number; z: number; yaw: number; look: QueueLook };

// Per queue building: a front row of 3, a back row of 4 (staggered, farther
// out) and a bouncer at each end of the door. Jitter comes from `hash`, so
// the layout is the same every run.
// `out` is meters out from the front wall; the rows stand 1.5 and 3.6 m out and
// the bouncers 1.1 m out, 1.2 m in from each end of the wall.
function queueSpots(): QueueSpot[] {
  const spots: QueueSpot[] = [];
  for (const b of BUILDINGS) {
    if (!b.queue) continue;
    const f = frontOf(b);
    // forward is +z at yaw 0: face the wall, against the way out of the front
    const toDoor = f.out1 > 0 ? Math.PI : 0;
    const add = (x: number, out: number, look: QueueLook, seed: number) =>
      spots.push({
        x,
        z: f.faceZ + f.out1 * out,
        yaw: toDoor + (hash(x, seed, 11) - 0.5) * 0.5,
        look,
      });
    const pick = (x: number, seed: number) =>
      QUEUE_LOOKS[Math.floor(hash(x, seed, 3) * QUEUE_LOOKS.length)] ??
      QUEUE_LOOKS[0];
    for (let i = 0; i < 3; i++)
      add(f.x0 + 4 + i * 5, 1.5, pick(f.x0 + i, 1), i);
    for (let i = 0; i < 4; i++)
      add(f.x0 + 6.5 + i * 5, 3.6, pick(f.x0 + i, 2), 7 + i);
    [f.x0 + 1.2, f.x1 - 1.2].forEach((x, i) =>
      add(x, 1.1, BOUNCERS[i] ?? "male-d", 20 + i),
    );
  }
  return spots;
}

/** Every queue spot in the city, computed once at load. */
export const QUEUE_SPOTS: readonly QueueSpot[] = queueSpots();
