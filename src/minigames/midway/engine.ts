/**
 * The midway: four carnival booths at the Amusement Park. Whack-a-mole is
 * reactions, the shooting gallery is aim against moving targets (corks, never
 * blood), ring toss is timing two swinging meters, and the water-gun race is
 * holding a stream on a drifting bullseye. Pure TypeScript, so
 * every rule is testable in Node; the view (`Midway.tsx`) only reads state and
 * reports taps. The gallery and water-gun-race helpers are also reused by
 * `src/game/minigames/targetRange.ts` and `waterGuns.ts`. Times are in seconds
 * from a booth's start unless a name says `Ms`.
 */
import { PRIZE_TABLES, rescale } from "../../game/economy/prizes.ts";
import type { PayGrade } from "../../game/economy/wallet.ts";

/** The four booths; also the suffix of the prize desk's `midway-<id>` games. */
export type BoothId = "whack" | "gallery" | "rings" | "squirt";
/** Difficulty; every booth tunes itself by level. */
export type Level = "easy" | "medium" | "hard";

/** Booths in menu order, with the labels and one-line blurbs the menu shows. */
export const BOOTHS: readonly { id: BoothId; label: string; blurb: string }[] =
  [
    {
      id: "whack",
      label: "Whack-a-mole",
      blurb: "Bop the moles before they duck. Gold ones pay extra.",
    },
    {
      id: "gallery",
      label: "Shooting gallery",
      blurb: "Pop the ducks and stars with the cork gun. Corks run out.",
    },
    {
      id: "rings",
      label: "Ring toss",
      blurb: "Stop the aim and the power meters to land a ring on a bottle.",
    },
    {
      id: "squirt",
      label: "Water-gun race",
      blurb: "Keep your stream on the bullseye to race your horse to the top.",
    },
  ];

/** Levels in menu order, with their labels. */
export const LEVELS: readonly { id: Level; label: string }[] = [
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

/** A seeded 0..1 generator (mulberry32), so a round replays exactly. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ whack-a-mole

/** Length of a whack-a-mole round, seconds. */
export const WHACK_SECONDS = 30;
/** Holes on the 3 by 3 board, numbered 0-8 row by row. */
export const HOLES = 9;

/** One scheduled mole. `hit` is mutated by `whack` and so is per-round state. */
export type Mole = {
  hole: number;
  /** Seconds into the round when it pops up and ducks back down. */
  up: number;
  down: number;
  golden: boolean;
  hit: boolean;
};

/** Per level: `gap` is the mean seconds between pop-ups and `stay` the mean
 * seconds a mole stays up, both before the pace-up factor in `moleSchedule`. */
const WHACK_TUNING: Record<Level, { gap: number; stay: number }> = {
  easy: { gap: 0.9, stay: 1.4 },
  medium: { gap: 0.65, stay: 1.0 },
  hard: { gap: 0.45, stay: 0.7 },
};

/** Moles for a whole round; never two in one hole at once (a hole rests 0.2 s
 * after a mole ducks). Pop-ups come faster and moles stay shorter as the round
 * goes on (down to 65% of the start's timing). 8% are golden. A mole's `down`
 * may fall slightly past `WHACK_SECONDS`. */
export function moleSchedule(level: Level, seed: number): Mole[] {
  const rand = seeded(seed);
  const { gap, stay } = WHACK_TUNING[level];
  const busyUntil: number[] = Array<number>(HOLES).fill(0);
  const moles: Mole[] = [];
  for (let t = 0.6; t < WHACK_SECONDS - 0.5;) {
    // the pace picks up through the round
    const speed = 1 - 0.35 * (t / WHACK_SECONDS);
    const free = busyUntil
      .map((until, hole) => (until <= t ? hole : -1))
      .filter((h) => h >= 0);
    if (free.length) {
      const hole = free[Math.floor(rand() * free.length)];
      const down = t + stay * speed * (0.8 + rand() * 0.4);
      busyUntil[hole] = down + 0.2;
      moles.push({ hole, up: t, down, golden: rand() < 0.08, hit: false });
    }
    t += gap * speed * (0.6 + rand() * 0.8);
  }
  return moles;
}

/** What a tap did. */
export type WhackOutcome = "hit" | "golden" | "miss";

/** A tap on a hole at time t: the mole up there now, or a miss. */
export function whack(moles: Mole[], hole: number, t: number): WhackOutcome {
  const mole = moles.find(
    (m) => m.hole === hole && !m.hit && m.up <= t && t <= m.down,
  );
  if (!mole) return "miss";
  mole.hit = true;
  return mole.golden ? "golden" : "hit";
}

/** Points per outcome; a miss costs 3 (the view never lets the score go below 0). */
export const WHACK_POINTS: Record<WhackOutcome, number> = {
  hit: 10,
  golden: 30,
  miss: -3,
};

// --------------------------------------------------------- shooting gallery

/** Length of a gallery round, seconds (it also ends when the corks run out). */
export const GALLERY_SECONDS = 40;
/** Horizontal lanes of targets. */
export const LANES = 3;

/** What a target looks like and pays (see `TARGET_POINTS`). */
export type TargetKind = "duck" | "star" | "can";

/** One gallery target; `hit` is mutated by `shoot`. */
export type Target = {
  /** Unique within a gallery (its index). */
  id: number;
  /** Lane index 0 to LANES - 1, top to bottom. */
  lane: number;
  kind: TargetKind;
  /** Where it was at t = 0, as a fraction of the lane width. */
  x0: number;
  /** Lane widths per second; the sign is the direction. */
  speed: number;
  hit: boolean;
};

/** Points per target kind: stars are rare and worth the most. */
export const TARGET_POINTS: Record<TargetKind, number> = {
  duck: 10,
  can: 15,
  star: 40,
};

/** Half-width of a target's hit box, in lane widths. */
export const TARGET_RADIUS: Record<Level, number> = {
  easy: 0.06,
  medium: 0.045,
  hard: 0.035,
};

/** Shots allowed per round, by level. */
export const CORKS: Record<Level, number> = { easy: 24, medium: 18, hard: 14 };

/** Base target speed, lane widths per second; lanes 1 and 2 run 25% and 50%
 * faster, and lane 1 runs the other way. */
const LANE_SPEED: Record<Level, number> = {
  easy: 0.12,
  medium: 0.18,
  hard: 0.26,
};

/** A full gallery: five targets per lane (15), lanes alternating direction.
 * Kinds are 12% star, 28% can, 60% duck. */
export function galleryTargets(level: Level, seed: number): Target[] {
  const rand = seeded(seed);
  const targets: Target[] = [];
  for (let lane = 0; lane < LANES; lane++) {
    const dir = lane % 2 ? -1 : 1;
    const speed = dir * LANE_SPEED[level] * (1 + lane * 0.25);
    for (let k = 0; k < 5; k++) {
      const r = rand();
      targets.push({
        id: targets.length,
        lane,
        kind: r < 0.12 ? "star" : r < 0.4 ? "can" : "duck",
        x0: (k + rand() * 0.4) / 5,
        speed,
        hit: false,
      });
    }
  }
  return targets;
}

/** Where a target is at time t, 0..1 across its lane (it wraps around). */
export function targetX(target: Target, t: number): number {
  const x = (target.x0 + target.speed * t) % 1;
  return x < 0 ? x + 1 : x;
}

/** A cork fired at (x, lane) at time t: the nearest unpopped target within
 * `TARGET_RADIUS` (lane widths, wrapping), or null. Marks it `hit`. When that
 * clears the last target, the whole gallery restocks (all `hit` reset), so the
 * returned target is `hit: false` again by the time the caller sees it. */
export function shoot(
  targets: Target[],
  level: Level,
  lane: number,
  x: number,
  t: number,
): Target | null {
  let best: Target | null = null;
  let bestD = TARGET_RADIUS[level];
  for (const target of targets) {
    if (target.hit || target.lane !== lane) continue;
    const tx = targetX(target, t);
    // the lane wraps, so a target at 0.99 is next to one at 0.01
    const d = Math.min(Math.abs(tx - x), 1 - Math.abs(tx - x));
    if (d <= bestD) {
      best = target;
      bestD = d;
    }
  }
  if (best) best.hit = true;
  // a cleared gallery restocks, so a sharp shooter never runs dry of targets
  if (targets.every((tg) => tg.hit)) for (const tg of targets) tg.hit = false;
  return best;
}

// ---------------------------------------------------------------- ring toss

/** Rings per game. */
export const RINGS = 10;
/** Bottles in a 3 by 3 crate: columns across, rows from front to back. */
export const BOTTLE_COLUMNS = 3;
export const BOTTLE_ROWS = 3;

/** Seconds per full swing of each meter, by level (shorter is harder). */
const METER_PERIOD: Record<Level, { aim: number; power: number }> = {
  easy: { aim: 2.6, power: 2.2 },
  medium: { aim: 1.9, power: 1.6 },
  hard: { aim: 1.3, power: 1.1 },
};

/** How close to a bottle's neck counts as a ringer, in crate cells. */
/** Distance, in crate cells, from a cell's center within which a ring catches. */
const RINGER: Record<Level, number> = { easy: 0.3, medium: 0.22, hard: 0.16 };

/** The swinging meters at time t, each 0..1 (ping-pong, eased at the ends). */
export function meters(
  level: Level,
  t: number,
): { aim: number; power: number } {
  const p = METER_PERIOD[level];
  const swing = (period: number, phase: number) =>
    (1 - Math.cos((2 * Math.PI * t) / period + phase)) / 2;
  return { aim: swing(p.aim, 0), power: swing(p.power, 1.3) };
}

/** The outcome of one throw. */
export type Toss = {
  /** Where the ring lands, in crate cells (column, row from the front). */
  at: [number, number];
  /** The bottle it rings, [column, row], or null for a miss. */
  ringer: [number, number] | null;
  /** 0 for a miss, else 10, 20 or 30 by row (back row pays most). */
  points: number;
};

/** Throws with the aim and power (each 0..1, from `meters`) at the moment of
 * release. Power 1 or aim 1 lands just off the crate and misses. */
export function toss(level: Level, aim: number, power: number): Toss {
  const at: [number, number] = [aim * BOTTLE_COLUMNS, power * BOTTLE_ROWS];
  const col = Math.floor(at[0]);
  const row = Math.floor(at[1]);
  if (col < 0 || col >= BOTTLE_COLUMNS || row < 0 || row >= BOTTLE_ROWS)
    return { at, ringer: null, points: 0 };
  // a ringer needs to drop near the bottle's neck, the center of its cell
  const d = Math.hypot(at[0] - (col + 0.5), at[1] - (row + 0.5));
  if (d > RINGER[level]) return { at, ringer: null, points: 0 };
  // the back row is the hardest reach and pays the most
  return { at, ringer: [col, row], points: 10 * (row + 1) };
}

// --------------------------------------------------------- water-gun race

/** The race is over when a horse reaches the top, or after this long. */
export const SQUIRT_SECONDS = 30;
/** Progress a second with the stream on the bullseye: about 9 s to win. */
export const FILL_RATE = 0.11;
/** The board is twice as wide as tall; radii are in board widths. */
export const BOARD_ASPECT = 2;
/** The bullseye's radius in board widths, by level. */
export const SQUIRT_RADIUS: Record<Level, number> = {
  easy: 0.07,
  medium: 0.055,
  hard: 0.045,
};
/** How fast the bullseye wanders (angular rate, radians per second). */
const DRIFT: Record<Level, number> = { easy: 0.6, medium: 0.9, hard: 1.25 };
/** The three rivals' pace, as a share of a perfect stream. */
const RIVAL_PACE: Record<Level, number> = {
  easy: 0.55,
  medium: 0.7,
  hard: 0.82,
};
/** Rival horses in the race. */
export const RIVALS = 3;

/** Where the bullseye is at `t` (0..1 across and down the board): a
 * Lissajous-style drift whose phase comes from the seed (`seed % 1000`). */
export function squirtTarget(
  level: Level,
  seed: number,
  t: number,
): { x: number; y: number } {
  const w = DRIFT[level];
  const p = (seed % 1000) / 159;
  return {
    x: 0.5 + 0.36 * Math.sin(t * w + p) * Math.cos(t * w * 0.37),
    y: 0.5 + 0.3 * Math.sin(t * w * 1.3 + p * 2),
  };
}

/** Whether the aim (board fractions; y is stretched by `BOARD_ASPECT`) is
 * inside the bullseye. */
export function onTarget(
  level: Level,
  aim: { x: number; y: number },
  target: { x: number; y: number },
): boolean {
  const dy = (aim.y - target.y) / BOARD_ASPECT;
  return Math.hypot(aim.x - target.x, dy) <= SQUIRT_RADIUS[level];
}

/** How far rival `i` has run at `t`, 0..1: a steady pace with a wobble. */
export function rivalAt(level: Level, seed: number, i: number, t: number) {
  const pace = RIVAL_PACE[level] * (0.85 + 0.1 * i) * FILL_RATE;
  const wobble = 0.02 * Math.sin(t * (1.3 + i) + seed + i);
  return Math.max(0, Math.min(1, pace * t + wobble));
}

/** Points: how far you ran (0-100, capped at 1.0) and 50 more for winning. */
export const squirtScore = (progress: number, won: boolean) =>
  Math.round(Math.min(1, progress) * 100) + (won ? 50 : 0);

// ------------------------------------------------------------------ grading

/** Scores needed for S, A and B (in that order); anything less grades C. Bars
 * differ per booth and level because the scales do. */
const BARS: Record<BoothId, Record<Level, [number, number, number]>> = {
  whack: {
    easy: [220, 160, 90],
    medium: [300, 220, 130],
    hard: [380, 280, 170],
  },
  gallery: {
    easy: [220, 150, 80],
    medium: [200, 140, 75],
    hard: [180, 120, 60],
  },
  squirt: {
    easy: [140, 95, 60],
    medium: [140, 90, 55],
    hard: [130, 85, 50],
  },
  rings: {
    easy: [150, 100, 50],
    medium: [130, 80, 40],
    hard: [110, 60, 30],
  },
};

/** Pay grade for a booth's final score at a level. */
export function grade(booth: BoothId, level: Level, score: number): PayGrade {
  const [s, a, b] = BARS[booth][level];
  return score >= s ? "S" : score >= a ? "A" : score >= b ? "B" : "C";
}

/**
 * The score the prize desk grades, which reads the medium bars for every
 * level: this level's score rescaled so it earns the grade `grade` gave it.
 */
export function deskScore(booth: BoothId, level: Level, score: number): number {
  return rescale(
    score,
    BARS[booth][level],
    PRIZE_TABLES[`midway-${booth}`].grades,
  );
}
