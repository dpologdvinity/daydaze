// The driving range: a bucket of ten balls hit at target greens out on the
// range. A swing is a power and a strike: the strike's error (early or
// late) bends the ball left or right and costs distance. Pure and
// deterministic.
//
// Range space: x across, z out from the tee (+z downrange). Meters.

export type Vec3 = readonly [x: number, y: number, z: number];
export type Vec2 = readonly [x: number, z: number];

/** Balls in a bucket. */
export const BALLS = 10;
/** The farthest a full, pure swing carries before the bounce (meters; the
 * 10 m added in `hit` makes a floor on any swing). */
export const MAX_CARRY = 230;

/** The target greens: where they sit (range space, meters), a score
 * multiplier and the color they are painted. Farther greens pay more. */
export const TARGETS: readonly { at: Vec2; points: number; color: string }[] = [
  { at: [-12, 60], points: 1, color: "#ff4fb3" },
  { at: [10, 100], points: 2, color: "#ffd84f" },
  { at: [-6, 150], points: 3, color: "#4fe3ff" },
  { at: [14, 200], points: 4, color: "#7dff6b" },
];
/** Scoring rings round a green's center: a rest within `r` meters scores
 * `points` times the green's multiplier (the best ring hit wins). */
export const RINGS = [
  { r: 5, points: 100 },
  { r: 11, points: 50 },
  { r: 18, points: 20 },
] as const;

/** What the player did: how hard and how well timed. */
export type Swing = {
  /** 0..1 how far back the backswing went. */
  power: number;
  /** The strike's timing, -1 (early) .. 1 (late); 0 is pure. */
  strike: number;
};

/** The outcome of one swing. */
export type Shot = {
  /** Where it came to rest. */
  rest: Vec2;
  /** Its flight, for playback, 30 frames a second. */
  frames: readonly Vec3[];
  /** Points scored: the best ring times the green's multiplier, or 0. */
  points: number;
  /** Which target (an index into TARGETS) it scored on, if any. */
  target: number | null;
};

/** Non-finite input (NaN, Infinity) counts as 0, so bad input cannot break `hit`. */
const finite = (v: number) => (Number.isFinite(v) ? v : 0);

/** Plays one swing: clamps the input, computes carry, bend and roll, builds the
 * flight (arc then ground roll) and scores where the ball rests. */
export function hit(input: Swing): Shot {
  const power = Math.max(0, Math.min(1, finite(input.power)));
  const strike = Math.max(-1, Math.min(1, finite(input.strike)));
  // a mishit loses carry and bends: early pulls left, late pushes right
  const carry = MAX_CARRY * power * (1 - Math.abs(strike) * 0.35) + 10;
  const bend = strike * carry * 0.22;
  const height = 8 + carry * 0.12;
  const rollout = carry * 0.08;
  const frames: Vec3[] = [];
  const steps = Math.max(30, Math.round(carry / 3));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // the curve bends late in the flight, as a slice or hook does
    frames.push([bend * t * t, Math.sin(t * Math.PI) * height, carry * t]);
  }
  const rest: Vec2 = [bend * (1 + (rollout / carry) * 2), carry + rollout];
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    frames.push([bend + (rest[0] - bend) * t, 0, carry + rollout * t]);
  }
  let points = 0;
  let target: number | null = null;
  TARGETS.forEach((tg, i) => {
    const d = Math.hypot(rest[0] - tg.at[0], rest[1] - tg.at[1]);
    for (const ring of RINGS)
      if (d <= ring.r && ring.points * tg.points > points) {
        points = ring.points * tg.points;
        target = i;
      }
  });
  return { rest, frames, points, target };
}

/** A bucket of balls: the shots hit so far. */
export type Bucket = { shots: readonly Shot[] };
/** A full bucket with nothing hit yet. */
export const NEW_BUCKET: Bucket = { shots: [] };

/** Total points across the bucket's shots. */
export function bucketScore(b: Bucket): number {
  return b.shots.reduce((sum, s) => sum + s.points, 0);
}

/** Whether all BALLS have been hit (the bucket is out of balls). */
export function bucketEmpty(b: Bucket): boolean {
  return b.shots.length >= BALLS;
}

/** The bucket with `s` added, unchanged once it is out of balls. */
export function addShot(b: Bucket, s: Shot): Bucket {
  return bucketEmpty(b) ? b : { shots: [...b.shots, s] };
}
