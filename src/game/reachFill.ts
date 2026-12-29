// Flood fill over a room's walkable floor on a 0.2 m grid, using the walker's
// own radius-aware `isBlocked`, so a body-width walker must fit through every
// gap. Venue tests use it to prove a route from the spawn stays open.
import { type WalkArea, clampToArea, isBlocked } from "./area.ts";
import type { Vec2 } from "./core/walk.ts";

/** Grid spacing (m) of the flood fill. */
const STEP = 0.2;

/** A predicate that says whether a walker starting at `from` can reach `to`
 * (snapped to the 0.2 m grid) without leaving the floor or entering a blocker. */
export function reachableFrom(
  area: WalkArea,
  from: Vec2,
): (to: Vec2) => boolean {
  const key = (i: number, j: number) => `${i},${j}`;
  const open = (i: number, j: number) => {
    const at: Vec2 = [i * STEP, j * STEP];
    const [x, z] = clampToArea(area, at);
    return Math.hypot(x - at[0], z - at[1]) < 1e-6 && !isBlocked(area, at);
  };
  const start: [number, number] = [
    Math.round(from[0] / STEP),
    Math.round(from[1] / STEP),
  ];
  // a start that is blocked or off the floor reaches nothing, not its neighbors
  if (!open(...start)) return () => false;
  const seen = new Set<string>([key(...start)]);
  const queue: [number, number][] = [start];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [i, j] = next;
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const k = key(i + di, j + dj);
      if (seen.has(k) || !open(i + di, j + dj)) continue;
      seen.add(k);
      queue.push([i + di, j + dj]);
    }
  }
  return (to) =>
    seen.has(key(Math.round(to[0] / STEP), Math.round(to[1] / STEP)));
}
