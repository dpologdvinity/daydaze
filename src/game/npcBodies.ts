// Person-shaped collision volumes shared by the 2D room walk and the city's
// 3D capsule solver. They retain their identity as their owners move.
import { BODY_RADIUS } from "./areaTypes.ts";
import type { SolidVolume } from "./solids.ts";
import type { Vec2 } from "./walk.ts";

export type NpcBody = SolidVolume & {
  shape: { kind: "cylinder"; cx: number; cz: number; r: number };
  baseY: number;
  topY: number;
};

export function createNpcBody(
  id: string,
  x: number,
  y: number,
  z: number,
  radius = BODY_RADIUS,
  height = 1.8,
): NpcBody {
  return {
    id,
    shape: { kind: "cylinder", cx: x, cz: z, r: radius },
    baseY: y,
    topY: y + height,
    role: "person",
    climbable: false,
  };
}

/** A person standing or sitting at a given floor point occupies that space. */
export function npcOccupies(
  people: readonly NpcBody[],
  at: Vec2,
  y: number,
): boolean {
  return people.some(
    ({ shape, baseY, topY }) =>
      y < topY &&
      y + 1.7 > baseY &&
      Math.hypot(at[0] - shape.cx, at[1] - shape.cz) < shape.r + BODY_RADIUS,
  );
}

/** Swept body clearance, including large corrections. An occupant already
 * overlapping another person may step away, but never farther into them. */
export function blocksNpcStep(
  people: readonly NpcBody[],
  from: Vec2,
  to: Vec2,
  y: number,
  ignore?: NpcBody,
  radius = BODY_RADIUS,
): boolean {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const travelSq = dx * dx + dz * dz;
  if (travelSq === 0) return false;
  for (const person of people) {
    if (person === ignore || y >= person.topY || y + 1.7 <= person.baseY)
      continue;
    const { cx, cz, r } = person.shape;
    const gap = r + radius;
    const ox = from[0] - cx;
    const oz = from[1] - cz;
    // Starting in contact: allow motion only away from the other person.
    if (ox * ox + oz * oz < gap * gap && ox * dx + oz * dz >= 0) continue;
    const t = Math.min(1, Math.max(0, -(ox * dx + oz * dz) / travelSq));
    if ((ox + t * dx) ** 2 + (oz + t * dz) ** 2 < gap * gap - 1e-8) return true;
  }
  return false;
}
