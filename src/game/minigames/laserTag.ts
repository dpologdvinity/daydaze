// Laser tag at Photon Zone: a 60-second round in a black-lit arena of neon
// cover. Four rival players duck behind cover and pop out to take shots;
// tap one while she's out in the open, with a clear line, to tag her (+100).
// Each time one pops out with a clear line to you she fires back, and some
// shots land (-50, and your blaster is out for a moment). Pure and
// deterministic: the seed fixes every rival's timing and every shot.
import type { Vec2 } from "../core/walk.ts";

/** Round length, seconds; points for tagging a rival; points lost when hit. */
export const ROUND_SECONDS = 60;
export const TAG_POINTS = 100;
export const HIT_POINTS = 50;
/** Seconds a tagged rival stays down, your blaster's recharge, and the
 * stun after you're hit. */
export const DOWN_SECONDS = 3;
export const RECHARGE = 0.4;
export const STUN = 1;

/** The arena's floor bounds, room meters. */
export const ARENA = { x0: -10, x1: 10, z0: -8, z1: 8 } as const;
/** Where she appears on entering, and the exit trigger just past it. */
export const SPAWN: Vec2 = [0, 6.6];
export const EXIT: Vec2 = [0, 7.6];
/** The Photon Zone's door in the city (city meters): the door and the landing
 * she returns to. */
export const PHOTON_DOOR = {
  position: [146, -266.4] as const,
  landing: [146, -263] as const,
};

/** An axis-aligned rectangle on the floor (x0 < x1, z0 < z1). */
export type Box = { x0: number; z0: number; x1: number; z1: number };

/** Neon pillars and low walls: cover for you and for them. */
export const COVER: readonly Box[] = [
  { x0: -6.4, z0: -4.4, x1: -4.6, z1: -2.6 },
  { x0: 4.6, z0: -4.4, x1: 6.4, z1: -2.6 },
  { x0: -1.4, z0: -1.4, x1: 1.4, z1: -0.2 },
  { x0: -7.4, z0: 1.4, x1: -5, z1: 2.4 },
  { x0: 5, z0: 1.4, x1: 7.4, z1: 2.4 },
  { x0: -3.4, z0: -6.6, x1: -1, z1: -6 },
  { x0: 1, z0: -6.6, x1: 3.4, z1: -6 },
  { x0: -3.6, z0: 3.4, x1: -2.4, z1: 4.6 },
  { x0: 2.4, z0: 3.4, x1: 3.6, z1: 4.6 },
];

/** Each rival's hiding spot behind cover and where she pops out to shoot. */
export const RIVALS: readonly { hide: Vec2; peek: Vec2 }[] = [
  { hide: [-5.5, -5], peek: [-3.8, -3.5] },
  { hide: [5.5, -5], peek: [3.8, -3.5] },
  { hide: [-2.2, -7.4], peek: [-0.2, -5.2] },
  { hide: [-6.2, 0.6], peek: [-4.4, 1.1] },
];

// A deterministic number in [0, 1) from `n` (a sine hash); not unpredictable.
function rand(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** How often each rival pops out, and for how long. */
const EXPOSED = 1.3;
// Seconds between rival `i`'s pop-outs (2.6 to 4 s, fixed by the seed).
function period(seed: number, i: number) {
  return 2.6 + rand(seed + i * 7.1) * 1.4;
}
// Seconds before rival `i`'s first pop-out (0 to 2 s).
function offset(seed: number, i: number) {
  return rand(seed + i * 3.3) * 2;
}

/** Which of rival `i`'s pop-outs `t` falls in (or -1 before the first),
 * and whether she's out in the open then. */
export function popOut(seed: number, i: number, t: number) {
  const p = period(seed, i);
  const local = t - offset(seed, i);
  if (local < 0) return { window: -1, out: false };
  const window = Math.floor(local / p);
  return { window, out: local - window * p < EXPOSED };
}

/** A field to play on: its cover and its rivals' spots. Laser tag's is
 * below; paintball.ts brings another. */
export type Field = {
  cover: readonly Box[];
  rivals: readonly { hide: Vec2; peek: Vec2 }[];
};

/** Laser tag's field. */
export const LASER_FIELD: Field = { cover: COVER, rivals: RIVALS };

/** Whether the straight line from `a` to `b` clears every piece of cover. */
export function clearLine(
  a: Vec2,
  b: Vec2,
  cover: readonly Box[] = COVER,
): boolean {
  for (const c of cover) {
    // slab test of the segment against the box
    let lo = 0;
    let hi = 1;
    for (const [p, d, min, max] of [
      [a[0], b[0] - a[0], c.x0, c.x1],
      [a[1], b[1] - a[1], c.z0, c.z1],
    ] as const) {
      if (Math.abs(d) < 1e-9) {
        if (p < min || p > max) {
          lo = 2;
          break;
        }
        continue;
      }
      const t1 = (min - p) / d;
      const t2 = (max - p) / d;
      lo = Math.max(lo, Math.min(t1, t2));
      hi = Math.min(hi, Math.max(t1, t2));
    }
    if (lo <= hi) return false;
  }
  return true;
}

/** A round in progress, immutable (stepRound and shoot return new ones). */
export type Round = {
  field: Field;
  /** Fixes every rival's timing and every shot. */
  seed: number;
  /** Seconds elapsed. */
  t: number;
  /** Rivals she has tagged. */
  tags: number;
  /** Times a rival has hit her. */
  hits: number;
  /** When each rival is back up after a tag. */
  downUntil: number[];
  /** Each rival's last pop-out that already fired at you. */
  fired: number[];
  /** When her blaster is ready again. */
  nextShot: number;
  /** When she can fire again after being hit. */
  stunUntil: number;
};

/** A fresh round on `field`: nobody down, nothing fired. */
export function newRound(seed: number, field: Field = LASER_FIELD): Round {
  return {
    field,
    seed,
    t: 0,
    tags: 0,
    hits: 0,
    downUntil: field.rivals.map(() => 0),
    fired: field.rivals.map(() => -1),
    nextShot: 0,
    stunUntil: 0,
  };
}

/** Whether the round's time is up. */
export const roundOver = (r: Round) => r.t >= ROUND_SECONDS;

/** Where rival `i` stands now, and whether she's out and up. */
export function rivalAt(r: Round, i: number): { at: Vec2; open: boolean } {
  const spot = r.field.rivals[i];
  if (!spot) return { at: [0, 0], open: false };
  const { out } = popOut(r.seed, i, r.t);
  const up = r.t >= (r.downUntil[i] ?? 0);
  const open = out && up;
  return { at: open ? spot.peek : spot.hide, open };
}

/** Advances the round by `dt` seconds with you at `you`: each rival that's
 * out with a clear line fires once per pop-out, and about three in ten land. */
export function stepRound(r: Round, dt: number, you: Vec2): Round {
  if (roundOver(r)) return r;
  const t = Math.min(ROUND_SECONDS, r.t + Math.max(0, dt));
  let next: Round = { ...r, t };
  r.field.rivals.forEach((_, i) => {
    const { window, out } = popOut(r.seed, i, t);
    if (!out || window <= (next.fired[i] ?? -1)) return;
    const { at, open } = rivalAt(next, i);
    if (!open || !clearLine(at, you, r.field.cover)) return;
    const fired = [...next.fired];
    fired[i] = window;
    const lands = rand(r.seed + i * 13.7 + window * 1.9) < 0.3;
    next = lands
      ? { ...next, fired, hits: next.hits + 1, stunUntil: t + STUN }
      : { ...next, fired };
  });
  return next;
}

/** What a shot did: tagged a rival, hit empty air (the rival is hidden),
 * was blocked by cover, or the blaster was not ready. */
export type Shot = "tag" | "miss" | "blocked" | "recharging";

/** You fire at rival `i` from `you`. */
export function shoot(
  r: Round,
  i: number,
  you: Vec2,
): { round: Round; shot: Shot } {
  if (roundOver(r) || r.t < r.nextShot || r.t < r.stunUntil)
    return { round: r, shot: "recharging" };
  const fired = { ...r, nextShot: r.t + RECHARGE };
  const { at, open } = rivalAt(r, i);
  if (!open) return { round: fired, shot: "miss" };
  if (!clearLine(you, at, r.field.cover))
    return { round: fired, shot: "blocked" };
  const downUntil = [...r.downUntil];
  downUntil[i] = r.t + DOWN_SECONDS;
  return { round: { ...fired, tags: r.tags + 1, downUntil }, shot: "tag" };
}

/** Points: 100 a tag less 50 a hit, never below 0. */
export function roundScore(r: Round): number {
  return Math.max(0, r.tags * TAG_POINTS - r.hits * HIT_POINTS);
}
