// Which walk-in interiors the city mounts (#666), by what the camera can see.
// The shells, floors and furnished proxies always stream with their cell
// (walkIns.ts, WalkInShells.tsx); this decides only the detailed room
// contents behind them, which cost draw calls and triangles. In order:
//   1. the room she is inside, and the doorway she stands in, pinned even
//      with the camera turned away;
//   2. storefronts whose glass the camera faces from the street side,
//      nearest first, within the tier's cap (the frame budget, proved in
//      budget.test.ts).
// A room that drops out of eligibility is kept for GRACE_SECONDS (and out
// to STREAM_RELEASE meters), so a swinging camera or a step on the edge of
// the range never mounts and unmounts it in a loop. Pure: the client feeds
// it the camera and calls it a few times a second.
import type { RoomId } from "../roomTypes.ts";
import { WALK_INS, walkInVenueAt, type WalkIn } from "./walkIns.ts";

/** A new room mounts when an opening in view is this near the camera (m). */
export const STREAM_MOUNT = 24;
/** A mounted room is kept until its openings are this far (m). */
export const STREAM_RELEASE = 32;
/** A room that is no longer wanted stays mounted this long (seconds). */
export const GRACE_SECONDS = 2;
/** Standing this near the door's center counts as the doorway (m). */
export const DOORWAY = 2.5;
/** Extra angle on the camera's cone so a room mounts just before it shows. */
const VIEW_PAD = 0.15;
/** The camera may sit this far behind the facade plane and still look in. */
const FACADE_SLACK = 0.5;
/** Within this of an opening the camera's near plane can cut it (m). */
const CLOSE = 1.5;

/** The camera, as the client samples it: world position, unit forward and
 * the half of its diagonal field of view in radians. */
export type StreamView = {
  x: number;
  y: number;
  z: number;
  fx: number;
  fy: number;
  fz: number;
  halfFov: number;
};

/** One walk-in's precomputed test data. */
type Entry = {
  walkIn: WalkIn;
  /** Flat x, y, z samples across every opening: both ends and the middle,
   * at its sill and its lintel. */
  samples: Float64Array;
  /** Footprint bounds, for "the camera is inside the shell". */
  min: readonly [number, number];
  max: readonly [number, number];
  /** Seconds when it was last wanted and selected; -Infinity if never. */
  lastWanted: number;
  mounted: boolean;
};

/** Pinned rank: 0 the room she is in, 1 the doorway, 2 a room in view. */
type Wanted = { entry: Entry; rank: number; distance: number };

function entryFor(walkIn: WalkIn): Entry {
  const points: number[] = [];
  for (const { a, b, bottom, top } of walkIn.openings)
    for (const [x, z] of [a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], b])
      points.push(x, bottom, z, x, top, z);
  const xs = walkIn.footprint.map((p) => p[0]);
  const zs = walkIn.footprint.map((p) => p[1]);
  return {
    walkIn,
    samples: Float64Array.from(points),
    min: [Math.min(...xs), Math.min(...zs)],
    max: [Math.max(...xs), Math.max(...zs)],
    lastWanted: -Infinity,
    mounted: false,
  };
}

/**
 * The nearest horizontal distance (m) from the camera to an opening's sample
 * that lies inside its view cone, or Infinity when none does or the camera
 * is behind the facade (the building would be in the way).
 */
function seenDistance(e: Entry, v: StreamView): number {
  const { center, normal } = e.walkIn.aperture;
  const outward = (v.x - center[0]) * normal[0] + (v.z - center[1]) * normal[1];
  if (outward < -FACADE_SLACK) return Infinity;
  const limit = Math.cos(Math.min(v.halfFov + VIEW_PAD, Math.PI));
  let best = Infinity;
  const s = e.samples;
  for (let i = 0; i < s.length; i += 3) {
    const dx = s[i] - v.x,
      dy = s[i + 1] - v.y,
      dz = s[i + 2] - v.z;
    const flat = Math.hypot(dx, dz);
    const length = Math.hypot(flat, dy);
    const close = flat < CLOSE;
    if (!close && length > 0) {
      const cos = (dx * v.fx + dy * v.fy + dz * v.fz) / length;
      if (cos < limit) continue;
    }
    if (flat < best) best = flat;
  }
  return best;
}

/**
 * The mount decision as a small state machine over the walk-in registry.
 * One per client. `update` is meant for a few calls a second, not every
 * frame: it makes a couple of small arrays each time.
 */
export class InteriorStreamer {
  private readonly entries: Entry[];
  private readonly wanted: Wanted[] = [];
  private mounted: readonly RoomId[] = [];

  constructor(walkIns: readonly WalkIn[] = WALK_INS) {
    this.entries = walkIns.map(entryFor);
  }

  /**
   * The venues to mount with the camera at `view` and her at `player`, at
   * `now` seconds, holding at most `max` rooms. `reach` is how near an
   * opening must be for a new room to mount (STREAM_MOUNT). The same array
   * comes back while the set is unchanged, in registry order.
   */
  update(
    view: StreamView,
    player: readonly [number, number],
    now: number,
    max: number,
    reach: number,
  ): readonly RoomId[] {
    const inside = walkInVenueAt(player[0], player[1]);
    const wanted = this.wanted;
    wanted.length = 0;
    for (const e of this.entries) {
      const { center } = e.walkIn.aperture;
      const toDoor = Math.hypot(player[0] - center[0], player[1] - center[1]);
      const cameraIn =
        view.x > e.min[0] &&
        view.x < e.max[0] &&
        view.z > e.min[1] &&
        view.z < e.max[1];
      let rank = -1;
      let distance = toDoor;
      if (e.walkIn.venue === inside) rank = 0;
      else if (toDoor < DOORWAY || cameraIn) rank = 1;
      else {
        // a mounted room is held out to the release radius, a new one needs
        // the mount radius
        const radius = e.mounted
          ? reach + (STREAM_RELEASE - STREAM_MOUNT)
          : reach;
        distance = seenDistance(e, view);
        if (distance < radius) rank = 2;
      }
      if (rank >= 0) wanted.push({ entry: e, rank, distance });
      else if (e.mounted && now - e.lastWanted <= GRACE_SECONDS)
        // in its grace period: after everything that is wanted right now
        wanted.push({ entry: e, rank: 3, distance: toDoor });
    }
    wanted.sort((a, b) => a.rank - b.rank || a.distance - b.distance);
    const pick = max > 0 ? wanted.slice(0, max) : [];
    for (const e of this.entries) e.mounted = false;
    for (const { entry, rank } of pick) {
      entry.mounted = true;
      if (rank < 3) entry.lastWanted = now;
    }
    const next = this.entries
      .filter((e) => e.mounted)
      .map((e) => e.walkIn.venue);
    if (
      next.length === this.mounted.length &&
      next.every((venue, i) => venue === this.mounted[i])
    )
      return this.mounted;
    this.mounted = next;
    return next;
  }
}
