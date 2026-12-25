// The responding unit needs a clear spawn and a walkable approach to an arrest.
import { clampToArea, type WalkArea } from "../area.ts";
import type { Vec2 } from "../walk.ts";
import { hasPoliceSight } from "./wanted.ts";

export const OFFICER_STOP_DISTANCE = 2.4;

function approachClear(
  from: Vec2,
  target: Vec2,
  clear: (at: Vec2) => boolean,
): boolean {
  const dx = target[0] - from[0];
  const dz = target[1] - from[1];
  const distance = Math.hypot(dx, dz);
  const reach = distance - OFFICER_STOP_DISTANCE;
  const samples = Math.ceil(reach / 0.15);
  for (let i = 0; i <= samples; i++) {
    const t = (i * reach) / samples / distance;
    if (!clear([from[0] + dx * t, from[1] + dz * t])) return false;
  }
  return true;
}

/** Cruisers retain their sight-line dispatch; foot patrols need body clearance
 * along their approach so a nearby prop cannot stop them short of the arrest. */
export function findPursuitSpawn(
  area: WalkArea,
  target: Vec2,
  heading: number,
  clear?: (at: Vec2) => boolean,
): Vec2 | null {
  for (const distance of [17, 12, 8]) {
    for (let i = 0; i < 8; i++) {
      const angle = heading + (i * Math.PI) / 4;
      const at = clampToArea(area, [
        target[0] - Math.sin(angle) * distance,
        target[1] - Math.cos(angle) * distance,
      ]);
      if (
        Math.hypot(at[0] - target[0], at[1] - target[1]) >= 7 &&
        hasPoliceSight(at, target, area.blockers) &&
        (!clear || approachClear(at, target, clear))
      )
        return at;
    }
  }
  return null;
}
