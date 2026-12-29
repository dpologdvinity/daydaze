// Named city spots for the ?spot=<building-id> flag and the screenshot tour:
// where to stand to show off one building. A building with a door gets a spot
// just outside the door's trigger, out from the building; a doorless one gets
// a spot on the sidewalk of its nearest road. Either way she stands with her
// back to the building: the "full" camera stands in front of her and looks
// back (CameraRig's CLOSE), so the building fills the frame behind her.
import type { Spawn } from "../rooms.ts";
import { pointInPolygon, yawTowards, type Vec2 } from "../core/walk.ts";
import { isBlocked } from "../area.ts";
import {
  BUILDINGS,
  CITY_AREA,
  CITY_SURFACES,
  PROPS,
  ROAD_EDGES,
  ROAD_NODES,
} from "./layout.ts";
import { FURNITURE, PARKED_CARS, type ParkedSpot } from "./street/dressing.ts";
import { onSidewalk } from "./sidewalk.ts";
import { regulationPoles } from "./street/regulationPoles.ts";
import { streetPolePoints } from "./street/streetPoles.ts";
import { BODY_LENGTH } from "../driving/bodies.ts";

/** Meters past the door's trigger radius, so no enter prompt shows. Small:
 * the full camera stands 4.1 m further out, and a sidewalk is only 4 m wide. */
const DOOR_GAP = 0.25;
/** Meters the full camera may stand over the kerb, in the road: about one
 * parking lane (the kerb cars themselves are kept clear separately). */
export const CAMERA_OVER_KERB = 2.25;
/** Meters from the road's edge onto the sidewalk. */
const KERB_GAP = 1.5;

const nodes = new Map(ROAD_NODES.map((n) => [n.id, n.position]));

/** Poles, trees, lamps and street furniture a spot must keep clear of. */
const THINGS: readonly Vec2[] = [
  ...FURNITURE.map((f): Vec2 => [f.x, f.z]),
  ...PROPS.map((p): Vec2 => [p.position[0], p.position[1]]),
  ...regulationPoles().map((p): Vec2 => [p.x, p.z]),
  ...streetPolePoints(),
];

/** Whether `p` is on a road (the kerb lane included), not a pavement. */
const onRoad = (p: Vec2): boolean =>
  CITY_SURFACES.some((s) => s.kind === "road" && pointInPolygon(s.polygon, p));

/** Half a parked car's width in meters (the bodies are about 1.8 m wide). */
const CAR_HALF_WIDTH = 0.95;
/** Meters a spot, or its camera, keeps from a parked car's body: closer and
 * the (low-detail or fender-filled) car swallows the frame. */
export const SPOT_CAR_GAP = 1.0;

/** Meters from `p` to the nearest point of a parked car's body (0 inside it).
 * The body points down (cos yaw, -sin yaw), as Traffic's `yaw + PI/2` turn does. */
export function parkedClearance(car: ParkedSpot, p: Vec2): number {
  const dx = p[0] - car.x;
  const dz = p[1] - car.z;
  const along = dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw);
  const across = dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw);
  return Math.hypot(
    Math.max(Math.abs(along) - BODY_LENGTH[car.body] / 2, 0),
    Math.max(Math.abs(across) - CAR_HALF_WIDTH, 0),
  );
}

/** Meters a door spot's player and camera line keep from a prop or furniture
 * (a pole is thin, but the doll and the lens need room). */
export const SPOT_PROP_GAP = 1.0;
/** The least a spot accepts when no place keeps SPOT_PROP_GAP: with kerb cars
 * 2.7 m apart, the only camera spot in a gap can sit beside a bench. */
export const SPOT_PROP_MIN = 0.5;

/** Where the full-look camera stands relative to the player (CameraRig's CLOSE). */
export const cameraFor = (pos: Vec2, yaw: number): Vec2 => [
  pos[0] + 0.6 * Math.cos(yaw) + 4.1 * Math.sin(yaw),
  pos[1] - 0.6 * Math.sin(yaw) + 4.1 * Math.cos(yaw),
];

/** A spot's view: where the camera looks (the door, or the player), and how
 * close the player may come to it. */
type Look = { target: Vec2; keepOut: number };

/** Meters from `p` to the segment a-b. */
function segmentGap(p: Vec2, a: Vec2, b: Vec2): number {
  return Math.hypot(...sub(p, closestOn(p, a, b)));
}

const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];

/**
 * Whether a spot and its camera are clear: of kerb cars and the road always;
 * of props and furniture too when `gap` is set (a second pass may give those
 * up). The player stands on a sidewalk off the road, the camera at most
 * CAMERA_OVER_KERB into it, and nothing stands within `gap` of the player or
 * the camera's line to the door.
 */
function isClear(pos: Vec2, yaw: number, gap: number, look: Look): boolean {
  if (isBlocked(CITY_AREA, pos) || onRoad(pos) || !onSidewalk(pos[0], pos[1]))
    return false;
  if (Math.hypot(...sub(pos, look.target)) < look.keepOut) return false;
  const cam = cameraFor(pos, yaw);
  if (isBlocked(CITY_AREA, cam)) return false;
  // camera over the kerb: the view line CAMERA_OVER_KERB nearer the player is on the pavement
  const back: Vec2 = [
    cam[0] - CAMERA_OVER_KERB * Math.sin(yaw),
    cam[1] - CAMERA_OVER_KERB * Math.cos(yaw),
  ];
  if (onRoad(cam) && onRoad(back)) return false;
  // the view ray on past the player, to the wall behind her (the door's
  // distance, 3 m at least): nothing farther shows
  const reach = Math.max(Math.hypot(...sub(pos, look.target)), 3) + 0.5;
  const toPlayer = Math.hypot(...sub(pos, cam)) || 1;
  const behind: Vec2 = [
    pos[0] + ((pos[0] - cam[0]) / toPlayer) * reach,
    pos[1] + ((pos[1] - cam[1]) / toPlayer) * reach,
  ];
  for (const t of gap > 0 ? THINGS : []) {
    if (Math.hypot(...sub(t, pos)) < gap) return false;
    // the line to the door and the line to the player (a sideways slide moves them apart)
    if (segmentGap(t, cam, look.target) < gap) return false;
    // a pole between her and the wall still crosses her on screen
    if (segmentGap(t, cam, behind) < gap) return false;
  }
  // cars along the whole player-to-camera line, not just its ends
  for (const car of PARKED_CARS)
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      const p: Vec2 = [
        pos[0] + (cam[0] - pos[0]) * k,
        pos[1] + (cam[1] - pos[1]) * k,
      ];
      if (parkedClearance(car, p) < SPOT_CAR_GAP) return false;
    }
  return true;
}

/** Candidate offsets in 0.5 m steps (meters along the sidewalk, -7.5 to 7.5,
 * then meters in the facing direction, toward the street, -2 to 2), the
 * smallest move first: kerb cars stand 2.7 m apart, so a spot may need a
 * half-meter slide to put its camera in a gap. */
const NUDGES: readonly (readonly [number, number])[] = Array.from(
  { length: 31 * 9 },
  (_, i): readonly [number, number] => [
    (Math.floor(i / 9) - 15) * 0.5,
    ((i % 9) - 4) * 0.5,
  ],
)
  .filter(([s, f]) => s !== 0 || f !== 0)
  .sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

/** The nearest clear spot to `base`: the base itself, else the smallest slide
 * along the sidewalk or toward the street. `yawAt` is the facing at a position
 * (a door spot faces square out of its facade wherever it slides to). */
function clearSpot(base: Vec2, yawAt: (p: Vec2) => number, look: Look): Vec2 {
  // clear of everything first; failing that, at least of the road and cars
  for (const gap of [SPOT_PROP_GAP, SPOT_PROP_MIN, 0]) {
    if (isClear(base, yawAt(base), gap, look)) return base;
    const yaw = yawAt(base);
    const right: Vec2 = [Math.cos(yaw), -Math.sin(yaw)];
    const fwd: Vec2 = [Math.sin(yaw), Math.cos(yaw)];
    for (const [s, f] of NUDGES) {
      const pos: Vec2 = [
        base[0] + right[0] * s + fwd[0] * f,
        base[1] + right[1] * s + fwd[1] * f,
      ];
      if (isClear(pos, yawAt(pos), gap, look)) return pos;
    }
  }
  return base;
}

/** The closest point on segment a-b to p. */
function closestOn(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const t =
    len2 === 0
      ? 0
      : Math.min(
          1,
          Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2),
        );
  return [a[0] + t * dx, a[1] + t * dz];
}

/** `from` moved `meters` toward (or, negative, away from) `to`. */
function step(from: Vec2, to: Vec2, meters: number): Vec2 {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
  // no direction (a door on the centroid): step along -z, so "away" is +z
  if (d === 0) return [from[0], from[1] - meters];
  return [
    from[0] + ((to[0] - from[0]) / d) * meters,
    from[1] + ((to[1] - from[1]) / d) * meters,
  ];
}

/** Facing from `from` away from `to`. */
const awayFrom = (from: Vec2, to: Vec2) =>
  yawTowards(from, [2 * from[0] - to[0], 2 * from[1] - to[1]]);

/** The unit vector out of the footprint edge nearest `door`, so a door off the
 * building's center still looks straight out (`center` picks the outward side). */
function facadeNormal(
  footprint: readonly Vec2[],
  door: Vec2,
  center: Vec2,
): Vec2 {
  let a: Vec2 = door;
  let z: Vec2 = center;
  let nearest = Infinity;
  for (let i = 0; i < footprint.length; i++) {
    const p = footprint[i];
    const q = footprint[(i + 1) % footprint.length];
    if (!p || !q) continue;
    const d = segmentGap(door, p, q);
    if (d < nearest) [a, z, nearest] = [p, q, d];
  }
  const len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1;
  const n: Vec2 = [(z[1] - a[1]) / len, -(z[0] - a[0]) / len];
  const mid: Vec2 = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
  // flip it if it points toward the center
  const inward = n[0] * (center[0] - mid[0]) + n[1] * (center[1] - mid[1]);
  return inward > 0 ? [-n[0], -n[1]] : n;
}

/** Where to stand to show a building, or null for an unknown id. */
export function spotFor(id: string): Spawn | null {
  const b = BUILDINGS.find((x) => x.id === id);
  if (!b) return null;
  const n = b.footprint.length;
  const center: Vec2 = [
    b.footprint.reduce((s, p) => s + p[0], 0) / n,
    b.footprint.reduce((s, p) => s + p[1], 0) / n,
  ];
  if (b.door) {
    const door = b.door.position;
    const out = facadeNormal(b.footprint, door, center);
    const yaw = yawTowards([0, 0], out);
    const base: Vec2 = [
      door[0] + out[0] * (b.door.radius + DOOR_GAP),
      door[1] + out[1] * (b.door.radius + DOOR_GAP),
    ];
    const position = clearSpot(base, () => yaw, {
      target: door,
      keepOut: b.door.radius,
    });
    return { position, yaw };
  }
  // the nearest road centerline, then back onto its sidewalk
  let best: { at: Vec2; width: number; d: number } | null = null;
  for (const e of ROAD_EDGES) {
    const a = nodes.get(e.from);
    const z = nodes.get(e.to);
    if (!a || !z) continue;
    const at = closestOn(center, a, z);
    const d = Math.hypot(at[0] - center[0], at[1] - center[1]);
    if (!best || d < best.d) best = { at, width: e.width, d };
  }
  // no roads at all: stand 20 m south (+z) of the building
  const base: Vec2 = best
    ? step(best.at, center, best.width / 2 + KERB_GAP)
    : [center[0], center[1] + 20];
  const position = clearSpot(base, (p) => awayFrom(p, center), {
    target: base,
    keepOut: 0,
  });
  return { position, yaw: awayFrom(position, center) };
}
