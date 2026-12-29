// Which walk-in interiors the city mounts (#666), by what the camera can see.
// The shells, floors and furnished proxies always stream with their cell
// (walkIns.ts, WalkInShells.tsx); this decides only the detailed room
// contents behind them, which cost draw calls and triangles. In order:
//   1. the room she is inside, and the doorway she stands in, pinned even
//      with the camera turned away;
//   2. storefronts whose glass the camera faces from the street side,
//      nearest first, within the tier's cap (the frame budget; interiorBudget.test.ts
//      prices the capped set at the standing points).
//   3. a mounted room that just dropped out of 1 and 2 (the grace rank below).
// A room that drops out of eligibility is kept for GRACE_SECONDS (and out
// to STREAM_RELEASE meters), and a mounted room wins a near tie for a slot,
// so a swinging camera or a step on the edge of the range never mounts and
// unmounts it in a loop. Pure: the client feeds it the camera and calls it a
// few times a second; it allocates only when the mounted set changes.
import type { RoomId } from "../../core/roomTypes.ts";
import { WALK_INS, walkInVenueAt, type WalkIn } from "./walkIns.ts";

/** A new room mounts when an opening in view is this near the camera (m). */
export const STREAM_MOUNT = 24;
/** A mounted room is kept until its openings are this far (m). */
export const STREAM_RELEASE = 32;
/** A room that is no longer wanted stays mounted this long (seconds). */
export const GRACE_SECONDS = 2;
/** Standing this near the door's center counts as the doorway (m). */
export const DOORWAY = 2.5;
/** How many rooms a tier may mount at once. */
export const ROOM_CAP = { low: 1, high: 2 } as const;
/** A mounted room outranks a room this much nearer for the same slot (m). */
export const HOLD_BONUS = 3;
/** Extra angle on the camera's cone so a room mounts just before it shows. */
const VIEW_PAD = 0.15;
/** The camera may sit this far behind the facade plane and still look in. */
const FACADE_SLACK = 0.5;
/** Within this of an opening the camera's near plane can cut it (m). */
const CLOSE = 1.5;
/** An opening is sampled at least this often along its span (m), so a wide
 * window seen up close from the side still has a sample in the cone. */
const SAMPLE_SPACING = 1;
/** The camera counts as inside a shell below its roof plus this (m). */
const ROOF_SLACK = 1;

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

/** One walk-in's precomputed test data and the streamer's per-pick scratch. */
type Entry = {
  walkIn: WalkIn;
  /** Flat x, y, z samples across every opening, every SAMPLE_SPACING along
   * its span, at its sill, middle and lintel. */
  samples: Float64Array;
  /** Footprint bounds and roof height, for "the camera is inside the shell". */
  min: readonly [number, number];
  max: readonly [number, number];
  roof: number;
  /** Seconds when it was last wanted and selected; -Infinity if never. */
  lastWanted: number;
  mounted: boolean;
  /** This pick: 0 she is in it, 1 her doorway, 2 in view, 3 in its grace
   * period, -1 not wanted. */
  rank: number;
  /** This pick's sort key within a rank: nearer first. */
  key: number;
};

/** Builds a walk-in's streaming entry: samples along every opening (sill,
 * middle and lintel), the footprint's bounds, and the roof plane above which
 * the camera is no longer inside the shell. */
function entryFor(walkIn: WalkIn): Entry {
  const points: number[] = [];
  for (const { a, b, bottom, top } of walkIn.openings) {
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / SAMPLE_SPACING),
    );
    for (let i = 0; i <= steps; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / steps;
      const z = a[1] + ((b[1] - a[1]) * i) / steps;
      points.push(x, bottom, z, x, (bottom + top) / 2, z, x, top, z);
    }
  }
  const xs = walkIn.footprint.map((p) => p[0]);
  const zs = walkIn.footprint.map((p) => p[1]);
  return {
    walkIn,
    samples: Float64Array.from(points),
    min: [Math.min(...xs), Math.min(...zs)],
    max: [Math.max(...xs), Math.max(...zs)],
    roof: walkIn.floor.origin[1] + walkIn.shell.height + ROOF_SLACK,
    lastWanted: -Infinity,
    mounted: false,
    rank: -1,
    key: 0,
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
    if (flat >= best) continue;
    const length = Math.hypot(flat, dy);
    // within CLOSE (in 3D, so a camera high overhead does not count) the near
    // plane can cut the glass whatever way she looks
    if (length >= CLOSE) {
      const cos = (dx * v.fx + dy * v.fy + dz * v.fz) / length;
      if (cos < limit) continue;
    }
    best = flat;
  }
  return best;
}

/**
 * Sets `e.rank` and `e.key` for this pick: 0 she is in it, 1 her doorway or
 * the camera inside its shell, 2 in view within reach (a mounted room is held
 * out to the release radius and wins a near tie; `street` false keeps it out
 * of this rank, so only its proxy shows from the street), 3 in its grace
 * period, -1 not wanted.
 */
function rank(
  e: Entry,
  view: StreamView,
  player: readonly [number, number],
  inside: RoomId | null,
  now: number,
  reach: number,
  street: boolean,
): void {
  const { center } = e.walkIn.aperture;
  const toDoor = Math.hypot(player[0] - center[0], player[1] - center[1]);
  const cameraIn =
    view.x > e.min[0] &&
    view.x < e.max[0] &&
    view.z > e.min[1] &&
    view.z < e.max[1] &&
    view.y < e.roof;
  e.rank = -1;
  e.key = toDoor;
  if (e.walkIn.venue === inside) {
    e.rank = 0;
    return;
  }
  if (toDoor < DOORWAY || cameraIn) {
    e.rank = 1;
    return;
  }
  // a new room needs the mount radius, a mounted one holds 8 m further (the
  // release radius: 32 m on the low tier, whose reach is STREAM_MOUNT)
  const radius = e.mounted ? reach + (STREAM_RELEASE - STREAM_MOUNT) : reach;
  const distance = seenDistance(e, view);
  if (street && distance < radius) {
    e.rank = 2;
    e.key = distance - (e.mounted ? HOLD_BONUS : 0);
  } else if (e.mounted && now - e.lastWanted <= GRACE_SECONDS) e.rank = 3;
}

/**
 * The mount decision as a small state machine over the walk-in registry.
 * One per client. `update` is meant for a few calls a second.
 */
export class InteriorStreamer {
  private readonly street: ((venue: RoomId) => boolean) | null;
  private readonly entries: Entry[];
  /** The wanted entries of this pick, sorted in place (no per-pick arrays). */
  private readonly order: Entry[];
  private readonly next: RoomId[] = [];
  private mounted: readonly RoomId[] = [];

  /**
   * `street` says whether a room may mount for a view from the street (the
   * room she is in and her doorway always may); null lets every room.
   */
  constructor(
    walkIns: readonly WalkIn[] = WALK_INS,
    street: ((venue: RoomId) => boolean) | null = null,
  ) {
    this.street = street;
    this.entries = walkIns.map(entryFor);
    this.order = new Array<Entry>(this.entries.length);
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
    const order = this.order;
    let count = 0;
    for (const e of this.entries) {
      rank(
        e,
        view,
        player,
        inside,
        now,
        reach,
        this.street === null || this.street(e.walkIn.venue),
      );
      if (e.rank < 0) continue;
      // insertion sort by (rank, key): at most a dozen entries
      let i = count++;
      while (
        i > 0 &&
        (order[i - 1].rank > e.rank ||
          (order[i - 1].rank === e.rank && order[i - 1].key > e.key))
      ) {
        order[i] = order[i - 1];
        i--;
      }
      order[i] = e;
    }
    const take = Math.min(Math.max(max, 0), count);
    for (const e of this.entries) e.mounted = false;
    for (let i = 0; i < take; i++) {
      const e = order[i];
      e.mounted = true;
      if (e.rank < 3) e.lastWanted = now;
    }
    const next = this.next;
    next.length = 0;
    for (const e of this.entries) if (e.mounted) next.push(e.walkIn.venue);
    let same = next.length === this.mounted.length;
    for (let i = 0; same && i < next.length; i++)
      same = next[i] === this.mounted[i];
    if (same) return this.mounted;
    this.mounted = next.slice();
    return this.mounted;
  }
}
