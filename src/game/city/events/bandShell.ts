// The park's band shell (Uptown's Park and Gardens): a white half-dome on the
// south-west lawn with a park band that plays on a schedule by day, the
// audience on picnic blankets and folding chairs in front, and the seats you
// can take on the blankets. Pure: the day's schedule on the player's clock,
// where everyone stands and sits, and how loud the music is from where you
// are. BandShell.tsx draws it and src/audio/parkBand.ts voices the tunes.
import {
  DEFAULT_LOOK,
  HAIR_COLORS,
  OUTFIT_COLORS,
  SKINS,
  type Look,
} from "../../avatar/look.ts";
import type { Vec2 } from "../../core/walk.ts";
import { tuneById, type Tune } from "./bandTunes.ts";
import { hash, pick } from "../hash.ts";
import { STAGE_BLANKETS } from "../street/blankets.ts";
import { AUDIENCE, BAND_SHELL, GROUND } from "../park/park.ts";
import { vec2 } from "../../core/typed.ts";

export { BLANKET_SEATS, STAGE_BLANKETS } from "../street/blankets.ts";

/** Sets start every half hour from 10:00 until 17:30, on the player's clock.
 * These are seconds since midnight (16 sets a day). */
export const FIRST_SET = 10 * 3600;
export const LAST_SET = 17.5 * 3600;
export const SET_EVERY = 1800;
/** Quiet between tunes in a set, seconds. */
export const TUNE_GAP = 6;
/** The band takes the stage this long before a set starts. */
export const TAKE_STAGE = 150;

/** Three programs of four tunes (songbook ids), rotated through the day: set
 * number n (0 = the 10:00 set) plays program n mod 3. */
const PROGRAM_IDS: readonly (readonly string[])[] = [
  ["oh-susanna", "clementine", "saints", "ball-game"],
  ["the-entertainer", "daisy-bell", "my-bonnie", "ode-to-joy"],
  ["round-the-mountain", "greensleeves", "la-cucaracha", "michael-row"],
];
/** The programs as arranged tunes (a typo in an id throws at load). */
export const PROGRAMS: readonly (readonly Tune[])[] = PROGRAM_IDS.map((ids) =>
  ids.map(tuneById),
);

/** Seconds a program takes, tunes and the gaps between them (none after the last). */
export const programSeconds = (tunes: readonly Tune[]): number =>
  tunes.reduce((t, tune) => t + tune.seconds + TUNE_GAP, 0) - TUNE_GAP;

/** What the band is doing at an instant: playing a tune, or not (idle, with
 * `onStage` saying whether the musicians are already out). All times are
 * seconds of the day. */
export type BandNow =
  | {
      playing: true;
      /** When this set began, seconds of the day. */
      setStart: number;
      tune: Tune;
      /** The tune's place in the program, 0-based. */
      index: number;
      /** Seconds since this tune began. */
      into: number;
      /** When the next set after this one begins, or null after the last. */
      nextAt: number | null;
    }
  | {
      playing: false;
      /** When the next set begins; tomorrow's first (FIRST_SET + 86400, past
       * the end of the day) once today's last set is done. */
      nextAt: number;
      /** Whether the band is on the stage already, tuning up for the next set. */
      onStage: boolean;
    };

/** Which program the set starting at `start` plays: the slot number's turn. */
const programFor = (start: number): readonly Tune[] =>
  PROGRAMS[Math.round((start - FIRST_SET) / SET_EVERY) % PROGRAMS.length] ?? [];

/** The set starts of a day, seconds. */
const STARTS: readonly number[] = Array.from(
  { length: (LAST_SET - FIRST_SET) / SET_EVERY + 1 },
  (_, i) => FIRST_SET + i * SET_EVERY,
);

/** The band at `sec` seconds into the day (0..86400). */
export function bandAt(sec: number): BandNow {
  for (const [slot, start] of STARTS.entries()) {
    const nextAt = STARTS[slot + 1] ?? null;
    let at = sec - start; // seconds into this set
    if (at < 0 || at >= programSeconds(programFor(start))) continue;
    // walk the tunes, subtracting each tune and its gap until `at` falls in one
    for (const [index, tune] of programFor(start).entries()) {
      if (at < tune.seconds)
        return {
          playing: true,
          setStart: start,
          tune,
          index,
          into: at,
          nextAt,
        };
      at -= tune.seconds + TUNE_GAP;
      // in the quiet between two tunes: no music, the band stays put
      if (at < 0)
        return {
          playing: false,
          nextAt: nextAt ?? FIRST_SET + 86400,
          onStage: true,
        };
    }
  }
  // between sets: the next one today, or tomorrow's first
  const nextAt = STARTS.find((s) => s > sec) ?? FIRST_SET + 86400;
  return { playing: false, nextAt, onStage: nextAt - sec <= TAKE_STAGE };
}

/** `sec` as a 12-hour clock time: "2:30 PM" (past midnight wraps to the day). */
export function clockLabel(sec: number): string {
  const minutes = Math.floor((((sec % 86400) + 86400) % 86400) / 60);
  const h = Math.floor(minutes / 60);
  const mm = String(minutes % 60).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${mm} ${h < 12 ? "AM" : "PM"}`;
}

/** Whether the band is on the stage (playing, or tuning up for the next set). */
export function bandOnStage(now: BandNow): boolean {
  return now.playing || now.onStage;
}

/** The hint under the band's name: what is playing, or when the next set is. */
export function bandHint(now: BandNow): string {
  if (now.playing)
    return `Now playing: ${now.tune.song.title}${now.nextAt === null ? "" : ` (next set at ${clockLabel(now.nextAt)})`}`;
  return `Next set at ${clockLabel(now.nextAt)}`;
}

// ---- where everyone is -------------------------------------------------------

/** The stage floor's height above the lawn, in meters. */
export const STAGE_Y = 0.35;
/** One band member: what they play, where they stand on the stage (world
 * [x, z] meters; y is BAND_Y + STAGE_Y), their yaw in radians, and their look. */
export type Musician = {
  instrument: "trumpet" | "sax" | "drum" | "baton";
  at: Vec2;
  yaw: number;
  look: Look;
};

/** Hair styles and outfits the band and audience are drawn from. */
const HAIR = [
  "bob",
  "ponytail",
  "buns",
  "waves",
  "braids",
  "coils",
  "crop",
] as const;
const OUTFITS = [
  "jeans",
  "blouse",
  "flares",
  "shorts",
  "denim-shirt",
  "white-tee",
] as const;

/** A deterministic look for `seed`: the same person every session. */
export function lookOf(seed: number): Look {
  return {
    ...DEFAULT_LOOK,
    skin: pick(SKINS, hash(seed, 1)).id,
    hairStyle: pick(HAIR, hash(seed, 2)),
    hairColor: pick(HAIR_COLORS, hash(seed, 3)).id,
    outfit: pick(OUTFITS, hash(seed, 4)),
    outfitColor: pick(OUTFIT_COLORS, hash(seed, 5)).id,
  };
}

/** World z of the stage's front edge: the shell's north side (smaller z), the side the audience is on. */
const FRONT = BAND_SHELL.z - 0.4;
/** The five on the stage: the bandleader at the front, two trumpets and a
 * sax behind, the drum at the back (larger z is farther from the audience).
 * Their yaw is 0, which by the (sin yaw, cos yaw) convention faces +z (south),
 * so check it against the shell's open side if the band looks turned around. */
export const BAND: readonly Musician[] = [
  {
    instrument: "baton",
    at: [BAND_SHELL.x, FRONT - 0.2],
    yaw: 0,
    look: lookOf(701),
  },
  {
    instrument: "trumpet",
    at: [BAND_SHELL.x - 2.1, FRONT + 0.6],
    yaw: 0,
    look: lookOf(702),
  },
  {
    instrument: "sax",
    at: [BAND_SHELL.x + 2.1, FRONT + 0.6],
    yaw: 0,
    look: lookOf(703),
  },
  {
    instrument: "trumpet",
    at: [BAND_SHELL.x - 1.1, FRONT + 1.3],
    yaw: 0,
    look: lookOf(704),
  },
  {
    instrument: "drum",
    at: [BAND_SHELL.x + 1.1, FRONT + 1.3],
    yaw: 0,
    look: lookOf(705),
  },
];

/** Folding chairs in two rows (six, then five) along the audience's stage-side
 * (south) edge, each nudged a little off straight. */
export const CHAIRS: readonly { at: Vec2; yaw: number }[] = [
  AUDIENCE.z0 + 10.2,
  AUDIENCE.z0 + 9.2,
].flatMap((z, row) =>
  Array.from({ length: 6 - row }, (_, i) => ({
    at: vec2(BAND_SHELL.x - 5.4 + row * 1.1 + i * 2.2, z),
    // meant to face the stage, which is south (+z) of the audience; yaw PI
    // is -z by the (sin yaw, cos yaw) convention, so verify this in the scene
    yaw: Math.PI + (hash(row, i) - 0.5) * 0.12,
  })),
);

/** One audience member (world [x, z] meters, yaw in radians). */
export type CrowdMember = {
  at: Vec2;
  yaw: number;
  /** Seated on a blanket or a chair, or standing and swaying at the edge. */
  pose: "sit" | "sway";
  /** Height of the seat's cushion above the lawn (0 standing), for the doll's feet. */
  seat: number;
  look: Look;
};

/** Two on every blanket, a few on chairs (two of every three) and three swaying
 * at the audience's far (north) edge. */
export const CROWD: readonly CrowdMember[] = [
  ...STAGE_BLANKETS.flatMap(([x, z], b) =>
    [-0.45, 0.45].map((dx, i): CrowdMember => ({
      at: [x + dx, z],
      yaw: Math.PI + (hash(b, i, 9) - 0.5) * 0.5,
      pose: "sit",
      seat: 0.25,
      look: lookOf(720 + b * 2 + i),
    })),
  ),
  ...CHAIRS.filter((_, i) => i % 3 !== 1).map((c, i): CrowdMember => ({
    at: c.at,
    yaw: c.yaw,
    pose: "sit",
    seat: 0.45,
    look: lookOf(760 + i),
  })),
  ...[-4.2, 0.4, 4.6].map((dx, i): CrowdMember => ({
    at: [BAND_SHELL.x + dx, AUDIENCE.z0 + 3.2 + i * 0.4],
    yaw: Math.PI,
    pose: "sway",
    seat: 0,
    look: lookOf(790 + i),
  })),
];

/** How many of the audience are drawn beside the band, per tier (the band is
 * always whole). Each is a doll, so the low tier keeps it small. */
export const AUDIENCE_DRAWN = { low: 0, high: 12 } as const;

/** Ground level of the lawn. */
export const BAND_Y = GROUND;

/** The music is heard up to this far from the shell (m), at full volume
 * within FULL; between the two it fades. */
export const HEARD = 60;
export const FULL = 12;

/** The music's loudness 0..1 at distance `d` (m) from the shell: full up
 * close, fading quadratically to nothing at HEARD (NaN counts as silent). */
export function bandGain(d: number): number {
  if (!(d < HEARD)) return 0;
  if (d <= FULL) return 1;
  const u = (HEARD - d) / (HEARD - FULL);
  return u * u;
}

/** Distance (m) from (x, z) to the shell's middle. */
export const shellDistance = (x: number, z: number): number =>
  Math.hypot(x - BAND_SHELL.x, z - BAND_SHELL.z);

/** Whether the shell's props are close enough to draw (within 80 m). */
export const shellNear = (x: number, z: number): boolean =>
  shellDistance(x, z) < 80;
