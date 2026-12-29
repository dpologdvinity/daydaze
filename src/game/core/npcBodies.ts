// Person-shaped collision volumes shared by the 2D room walk and the city's
// 3D capsule solver. They retain their identity as their owners move.
import { BODY_RADIUS } from "./areaTypes.ts";
import type { SolidVolume } from "./solids.ts";
import type { Vec2 } from "./walk.ts";

/** A person as a vertical cylinder from `baseY` to `topY` (meters). `shape`
 * is mutable on purpose: owners move the body in place, via `NpcBodyGrid.move`
 * when it is in a grid. */
export type NpcBody = SolidVolume & {
  shape: { kind: "cylinder"; cx: number; cz: number; r: number };
  baseY: number;
  topY: number;
};

/** A standing-person body at floor point (`x`, `z`), feet at height `y`;
 * `radius` and `height` are meters (defaults: player radius, 1.8 m). */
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

/**
 * A person standing or sitting at a given floor point occupies that space.
 * A walker with feet at `y` counts as 1.7 m tall for the vertical overlap test
 * (the same figure `blocksNpcStep` uses), so someone on a different floor or
 * ledge does not block her.
 */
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

/** Side of a broad-phase grid cell, meters. */
const CELL = 8;
/** Packs integer cell coordinates into one Map key (distinct while |ix| < 1e6). */
const cellKey = (x: number, z: number) => x * 1_000_003 + z;

/** Reusable broad phase for city pedestrians. Moving a body updates its cell
 * immediately, so later walkers see positions accepted earlier in the step. */
export class NpcBodyGrid {
  private readonly cells = new Map<number, NpcBody[]>();

  /** Empties every cell but keeps the arrays, so a per-frame rebuild does not allocate. */
  clear(): void {
    for (const bodies of this.cells.values()) bodies.length = 0;
  }

  /** Files `body` under the cell holding its current position. */
  add(body: NpcBody): void {
    const key = cellKey(
      Math.floor(body.shape.cx / CELL),
      Math.floor(body.shape.cz / CELL),
    );
    const bodies = this.cells.get(key);
    if (bodies) bodies.push(body);
    else this.cells.set(key, [body]);
  }

  /** Moves `body` to (`x`, `z`), rehoming it when it crosses into a new cell. */
  move(body: NpcBody, x: number, z: number): void {
    const before = cellKey(
      Math.floor(body.shape.cx / CELL),
      Math.floor(body.shape.cz / CELL),
    );
    const after = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
    body.shape.cx = x;
    body.shape.cz = z;
    if (before === after) return;
    const bodies = this.cells.get(before);
    if (bodies) {
      const index = bodies.indexOf(body);
      if (index >= 0) bodies.splice(index, 1);
    }
    this.add(body);
  }

  /** Fills `out` (cleared first) with every body in the cells overlapping the
   * square of half-width `radius` around (`x`, `z`): a superset, not an exact range test. */
  nearby(x: number, z: number, radius: number, out: NpcBody[]): void {
    out.length = 0;
    for (
      let ix = Math.floor((x - radius) / CELL);
      ix <= Math.floor((x + radius) / CELL);
      ix++
    ) {
      for (
        let iz = Math.floor((z - radius) / CELL);
        iz <= Math.floor((z + radius) / CELL);
        iz++
      ) {
        const bodies = this.cells.get(cellKey(ix, iz));
        if (bodies) for (const body of bodies) out.push(body);
      }
    }
  }
}
