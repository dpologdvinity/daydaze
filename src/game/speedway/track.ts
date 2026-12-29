// Speedway track geometry: the race tracks and the Marina's jet-ski course,
// each built from a closed centerline into checkpoints, a starting grid and
// barrier walls. Coordinates are meters on the x/z ground plane (+x east, +z
// south, -z north), with yaw 0 facing +z. Everything is in the track's own
// frame; the room places a track at its layout.ts origin. Used by race.ts,
// bots.ts, laps.ts and the client's road meshes.

import type { Vec2 } from "../core/walk.ts";
import type { PitBox } from "./pit.ts";

/**
 * A closed-loop course and everything derived from it. `width` is the drivable
 * road width in meters; `grid` holds six start slots behind the line in grid
 * order (slot 0 is the player's): two columns, the second staggered 3.5 m
 * closer to the line, so slot 1 is the physical pole.
 */
export type Track = {
  id: string;
  name: string;
  /** Closed loop, driven in index order. Index 0 sits on the start and finish line. */
  centerline: readonly Vec2[];
  width: number;
  /** Gates across the road, in driving order; 0 is the start and finish line. */
  checkpoints: readonly { a: Vec2; b: Vec2 }[];
  /** Unit driving direction across each checkpoint (same indexing). */
  checkpointForward: readonly Vec2[];
  /** Start slots: world [x, z] and the yaw facing the driving direction. */
  grid: readonly { position: Vec2; yaw: number }[];
  /** Bank angle on turns in radians, if banked (positive; Neon Oval only, see bankHeight). */
  banking?: number;
  /** Primary pit stop box coordinates and service radius. */
  pitBox?: PitBox;
};

/** Depth of the solid barrier slab outside each road edge, meters. */
const BARRIER_THICKNESS = 3;
/** Checkpoints per lap, spaced evenly by centerline index. */
const CHECKPOINTS = 8;

/** `steps` points on a circle arc from angle `from` to `to` (excludes the start point). */
function arc(
  cx: number,
  cz: number,
  r: number,
  from: number,
  to: number,
  steps: number,
): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 1; i <= steps; i++) {
    const a = from + ((to - from) * i) / steps;
    out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]);
  }
  return out;
}

/** Points from `a` to `b` about `spacing` meters apart (excludes `a`). */
function line(a: Vec2, b: Vec2, spacing: number): Vec2[] {
  const n = Math.max(
    1,
    Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing),
  );
  const out: Vec2[] = [];
  for (let i = 1; i <= n; i++)
    out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
  return out;
}

/**
 * A rounded rectangle loop of half extents `halfX` by `halfZ` and corner radius
 * `r`, starting mid north edge (z = -halfZ) heading +x (east), so it runs
 * clockwise seen from above with north up. Points are about 8 m apart.
 */
function roundedLoop(halfX: number, halfZ: number, r: number): Vec2[] {
  const sx = halfX - r;
  const sz = halfZ - r;
  const pts: Vec2[] = [[0, -halfZ]];
  pts.push(...line([0, -halfZ], [sx, -halfZ], 8));
  pts.push(...arc(sx, -sz, r, -Math.PI / 2, 0, 8));
  if (sz > 0) pts.push(...line([halfX, -sz], [halfX, sz], 8));
  pts.push(...arc(sx, sz, r, 0, Math.PI / 2, 8));
  pts.push(...line([sx, halfZ], [-sx, halfZ], 8));
  pts.push(...arc(-sx, sz, r, Math.PI / 2, Math.PI, 8));
  if (sz > 0) pts.push(...line([-halfX, sz], [-halfX, -sz], 8));
  pts.push(...arc(-sx, -sz, r, Math.PI, (3 * Math.PI) / 2, 8));
  pts.push(...line([-sx, -halfZ], [0, -halfZ], 8));
  pts.pop(); // the last point repeats the first
  return pts;
}

/** Smooth 0..1..0 bump over [start, end] with ramps of `ramp` meters. */
function bump(x: number, start: number, end: number, ramp: number): number {
  const smooth = (t: number) => t * t * (3 - 2 * t);
  if (x <= start || x >= end) return 0;
  if (x < start + ramp) return smooth((x - start) / ramp);
  if (x > end - ramp) return smooth((end - x) / ramp);
  return 1;
}

/** Unit direction of travel at point `i`, from its two loop neighbors. */
function tangentAt(pts: readonly Vec2[], i: number): Vec2 {
  const n = pts.length;
  const a = pts[(i - 1 + n) % n];
  const b = pts[(i + 1) % n];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
}

/**
 * Perpendicular to the driving direction: (-tz, tx). With +x east and +z south
 * this points to the driver's right (heading east it is +z, south), though the
 * callers below call it `left`/`nm`; only the sign convention matters.
 */
function normalAt(pts: readonly Vec2[], i: number): Vec2 {
  const [tx, tz] = tangentAt(pts, i);
  return [-tz, tx];
}

/**
 * Turns a closed centerline into a Track: eight checkpoint gates across the
 * road (half-width plus 0.5 m so a wide car cannot slip past), and a six-slot
 * grid in two columns a quarter road width either side of the centerline.
 * Rows are 7 m apart behind the start line; the second column sits 3.5 m
 * nearer the line than the first.
 */
function build(
  id: string,
  name: string,
  centerline: Vec2[],
  width: number,
): Track {
  const n = centerline.length;
  const checkpoints: { a: Vec2; b: Vec2 }[] = [];
  const checkpointForward: Vec2[] = [];
  const half = width / 2 + 0.5;
  for (let k = 0; k < CHECKPOINTS; k++) {
    const i = Math.round((k * n) / CHECKPOINTS) % n;
    const p = centerline[i];
    const nm = normalAt(centerline, i);
    checkpoints.push({
      a: [p[0] + nm[0] * half, p[1] + nm[1] * half],
      b: [p[0] - nm[0] * half, p[1] - nm[1] * half],
    });
    checkpointForward.push(tangentAt(centerline, i));
  }
  // Two columns, three rows behind the start line, facing the driving direction.
  const start = centerline[0];
  const fwd = tangentAt(centerline, 0);
  // Despite the name this is the driver's right (see normalAt); `side` 1 is the
  // first column, -1 the staggered one.
  const left = normalAt(centerline, 0);
  const yaw = Math.atan2(fwd[0], fwd[1]);
  const grid: { position: Vec2; yaw: number }[] = [];
  for (let row = 1; row <= 3; row++) {
    for (const side of [1, -1]) {
      const back = row * 7 - (side === 1 ? 0 : 3.5);
      grid.push({
        position: [
          start[0] - fwd[0] * back + left[0] * side * (width / 4),
          start[1] - fwd[1] * back + left[1] * side * (width / 4),
        ],
        yaw,
      });
    }
  }
  return { id, name, centerline, width, checkpoints, checkpointForward, grid };
}

// The Neon Oval before the pit box and banking are added.
const neonOvalBase = build(
  "neon-oval",
  "Neon Oval",
  roundedLoop(100, 40, 40),
  14,
);
/**
 * Pit road runs along the infield edge of the front straight, in the track's
 * own frame (like the centerline: the room places it at the track's origin).
 * The front straight's centerline is at z = -40 and the tarmac reaches 7 m
 * either side (width 14), so the lane (4.8 m toward the infield, +z) sits on
 * the inner part of the road itself: a car can roll in off the racing line,
 * and no barrier stands between it and its box. The garages and crew stand
 * behind the inner wall.
 */
export const PIT_LANE_Z = -35.2;
/** The centers of the six pit boxes along the lane (x, meters; the lane is at PIT_LANE_Z). */
export const PIT_BOX_X: readonly number[] = [-25, -15, -5, 5, 15, 25];

const neonOval: Track = {
  ...neonOvalBase,
  banking: 0.22,
  // the player's box is the one just past the start line (x = 0), index 3
  pitBox: { position: [PIT_BOX_X[3], PIT_LANE_Z], radius: 3.5 },
};

const boardwalkLoop = build(
  "boardwalk-loop",
  "Boardwalk Loop",
  // A chicane jogs the back straight 9 m inwards.
  roundedLoop(110, 60, 30).map(([x, z]): Vec2 =>
    z > 59 ? [x, z - 9 * bump(x, -45, 45, 25)] : [x, z],
  ),
  12,
);

/** The Speedway's tracks, in the order the menu lists them (Harbor Run is separate). */
export const TRACKS: readonly Track[] = [neonOval, boardwalkLoop];

/** The Marina's jet-ski course out past the yachts, marked by buoys; 10 m wide, unbanked. */
export const HARBOR_RUN = build(
  "harbor-run",
  "Harbor Run",
  roundedLoop(45, 18, 14),
  10,
);

/**
 * How far banking lifts the road above the ground at a track-local point, in
 * meters: 0 on the straights and the turn's inside edge, rising to the outside
 * edge. The geometry is the Neon Oval's (turns centered on x = ±60, 40 m out,
 * easing in between |x| = 50 and 75); the road mesh and every car and camera
 * on it read this one function, so none sinks into the asphalt. Takes scalars
 * so the per-frame car placement allocates nothing. `banking` must be positive
 * and only the Neon Oval has the geometry for it; other tracks stay flat.
 */
export function bankHeight(track: Track, x: number, z: number): number {
  const bank = track.banking ?? 0;
  if (bank <= 0) return 0;
  const corner = Math.min(1, Math.max(0, (Math.abs(x) - 50) / 25));
  if (corner <= 0) return 0;
  const turnCenter = x > 0 ? 60 : -60;
  const rad = Math.hypot(x - turnCenter, z);
  const outerShare = Math.min(
    1,
    Math.max(0, (rad - (40 - track.width / 2)) / track.width),
  );
  return outerShare * Math.sin(bank) * track.width * corner;
}

/**
 * Gradient (dh/dx, dh/dz) of `bankHeight` at (x, z), written into `out`
 * (allocation-free). Returns false, leaving `out` untouched, where the road is
 * flat (unbanked track, a straight, or inside the turn's inner edge); callers
 * then treat the slope as zero.
 */
function bankGradient(
  track: Track,
  x: number,
  z: number,
  out: { gx: number; gz: number },
): boolean {
  const bank = track.banking ?? 0;
  const ax = Math.abs(x);
  const corner = Math.min(1, Math.max(0, (ax - 50) / 25));
  if (bank <= 0 || corner <= 0) return false;
  const dx = x - (x > 0 ? 60 : -60);
  const rad = Math.hypot(dx, z);
  const rawOuterShare = (rad - (40 - track.width / 2)) / track.width;
  if (rawOuterShare <= 0) return false;
  const outerShare = Math.min(1, rawOuterShare);
  const sinBank = Math.sin(bank);
  // d(corner)/dx is nonzero only on the 50 < |x| < 75 ramp.
  const dCornerDx = ax > 50 && ax < 75 ? Math.sign(x) / 25 : 0;
  const dOuterDx = rawOuterShare < 1 ? dx / rad : 0;
  const dOuterDz = rawOuterShare < 1 ? z / rad : 0;
  out.gx = sinBank * (corner * dOuterDx + outerShare * track.width * dCornerDx);
  out.gz = sinBank * corner * dOuterDz;
  return true;
}

// Shared output for bankGradient; keeps bankRoll and bankPitch allocation-free.
const gradScratch = { gx: 0, gz: 0 };

/**
 * How far a car at a track-local point facing `yaw` (the car's forward is
 * `(sin yaw, cos yaw)`) must roll about its forward axis to lie on the banked
 * road, in radians. Positive lifts its left side (the +x side at yaw 0), which
 * is a positive rotation about the forward axis. Uses the full `bankHeight`
 * gradient, including the easing ramp (50 < |x| < 75). 0 on flat road.
 */
export function bankRoll(
  track: Track,
  x: number,
  z: number,
  yaw: number,
): number {
  if (!bankGradient(track, x, z, gradScratch)) return 0;
  // component of gradient along the car's left axis (cos yaw, -sin yaw)
  return Math.atan(
    gradScratch.gx * Math.cos(yaw) - gradScratch.gz * Math.sin(yaw),
  );
}

/**
 * How far a car at a track-local point facing `yaw` pitches along the banked
 * road, in radians; positive means climbing (nose up). 0 on flat road.
 */
export function bankPitch(
  track: Track,
  x: number,
  z: number,
  yaw: number,
): number {
  if (!bankGradient(track, x, z, gradScratch)) return 0;
  // component of gradient along the car's forward axis (sin yaw, cos yaw)
  return Math.atan(
    gradScratch.gx * Math.sin(yaw) + gradScratch.gz * Math.cos(yaw),
  );
}

/**
 * Solid barrier quads along both edges of the road: one quad per centerline
 * segment per side, from the road edge out to BARRIER_THICKNESS beyond it. The
 * result is what the car physics collides with (cached per track in race.ts).
 */
export function trackWalls(track: Track): readonly (readonly Vec2[])[] {
  const pts = track.centerline;
  const n = pts.length;
  const inner = track.width / 2;
  const outer = inner + BARRIER_THICKNESS;
  const offset = (i: number, side: number, d: number): Vec2 => {
    const nm = normalAt(pts, i);
    return [pts[i][0] + nm[0] * side * d, pts[i][1] + nm[1] * side * d];
  };
  const walls: Vec2[][] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    for (const side of [1, -1]) {
      walls.push([
        offset(i, side, inner),
        offset(j, side, inner),
        offset(j, side, outer),
        offset(i, side, outer),
      ]);
    }
  }
  return walls;
}
