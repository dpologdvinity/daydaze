// Speedway race rules: a grid of the player and bots, a countdown, fixed-tick
// driving against the track walls, lap counting and live standings. Pure and
// immutable; every step returns a new Race. The player is always car 0 with id
// "player". Used by session.ts, which steps it at TICK_HZ.

import type { Vec2 } from "../core/walk.ts";
import {
  stepCar,
  type CarInput,
  type CarSpec,
  type CarState,
} from "../driving/car.ts";
import { TICK_HZ } from "../driving/fixedStep.ts";
import { botInput, type BotSkill } from "./bots.ts";
import { calcDraft, applyDraftBonus } from "./drafting.ts";
import { initialLap, updateLap, type LapState } from "./laps.ts";
import {
  createPitState,
  stepPitState,
  applyTireGrip,
  type PitState,
} from "./pit.ts";
import { trackWalls, type Track } from "./track.ts";

/**
 * Where a race is: "grid" is frozen (stepRace returns it unchanged; createRace
 * itself starts in "countdown"), "countdown" runs COUNTDOWN_MS with cars
 * parked, then "racing" until the player finishes, which makes it "finished".
 */
export type RacePhase = "grid" | "countdown" | "racing" | "finished";

/**
 * One car in a race. `skill` is set only for bots; `finishedMs` is the race
 * clock time the car finished its last lap, or null while still racing.
 */
export type RaceCar = {
  id: string;
  spec: CarSpec;
  state: CarState;
  lap: LapState;
  isPlayer: boolean;
  skill?: BotSkill;
  finishedMs: number | null;
  /** Drafting intensity 0..1 behind a car ahead, from the last tick. */
  draft?: number;
  /** Pit stop and tire wear state (kept even on tracks without a pit box). */
  pit?: PitState;
};

/**
 * A whole race: the track, the lap count to finish, the phase, the countdown
 * left in ms (0 once racing) and every car (player first).
 */
export type Race = {
  track: Track;
  laps: number;
  phase: RacePhase;
  countdownMs: number;
  cars: readonly RaceCar[];
};

/** Length of the start countdown, in ms. */
export const COUNTDOWN_MS = 3000;
/** Milliseconds of race clock per fixed tick. */
const TICK_MS = 1000 / TICK_HZ;
/** No input: what a finished car does while it coasts to a stop. */
const IDLE: CarInput = { throttle: 0, brake: 0, steer: 0 };

// Wall polygons per track, built once (tracks are immutable, so the key holds).
/** Cached barrier polygons for `track`; see trackWalls in track.ts. */
const wallCache = new WeakMap<Track, readonly (readonly Vec2[])[]>();
function wallsOf(track: Track): readonly (readonly Vec2[])[] {
  let walls = wallCache.get(track);
  if (!walls) {
    walls = trackWalls(track);
    wallCache.set(track, walls);
  }
  return walls;
}

/**
 * Lines up the player and up to `bots` bots on the track's grid slots (extra
 * bots past the grid are dropped) and starts the countdown. Bots use `botSpec`,
 * which defaults to the player's spec so the race is even on hardware. `nowMs`
 * seeds the lap clocks.
 */
export function createRace(
  track: Track,
  laps: number,
  playerSpec: CarSpec,
  bots: number,
  skill: BotSkill,
  nowMs: number,
  botSpec: CarSpec = playerSpec,
): Race {
  const count = Math.min(track.grid.length, bots + 1);
  const cars: RaceCar[] = [];
  for (let i = 0; i < count; i++) {
    const slot = track.grid[i];
    cars.push({
      id: i === 0 ? "player" : `bot-${i}`,
      spec: i === 0 ? playerSpec : botSpec,
      state: { position: slot.position, yaw: slot.yaw, speed: 0 },
      lap: initialLap(nowMs),
      isPlayer: i === 0,
      ...(i !== 0 && { skill }),
      finishedMs: null,
      draft: 0,
      pit: createPitState(),
    });
  }
  return { track, laps, phase: "countdown", countdownMs: COUNTDOWN_MS, cars };
}

/**
 * Advances the race by one fixed tick (TICK_MS of race time). "autopilot" lets
 * a medium bot drive the player's car (attract mode and tests). `nowMs` is the
 * caller's race clock for lap and finish times. During the countdown only the
 * timer runs; once the player finishes the phase becomes "finished" but the
 * other cars keep driving and finished cars coast with no input.
 */
export function stepRace(
  race: Race,
  playerInput: CarInput | "autopilot",
  nowMs: number,
): Race {
  if (race.phase === "grid") return race;
  if (race.phase === "countdown") {
    const countdownMs = race.countdownMs - TICK_MS;
    return countdownMs > 0
      ? { ...race, countdownMs }
      : { ...race, countdownMs: 0, phase: "racing" };
  }
  const walls = wallsOf(race.track);
  const allStates = race.cars.map((c) => c.state);
  const pitBox = race.track.pitBox;

  const cars = race.cars.map((car): RaceCar => {
    // Finished cars coast to a stop.
    const input =
      car.finishedMs !== null
        ? IDLE
        : car.isPlayer
          ? playerInput === "autopilot"
            ? botInput(race.track, car.spec, car.state, "medium")
            : playerInput
          : botInput(race.track, car.spec, car.state, car.skill ?? "medium");

    // Draft and tire grip both use the state from the start of this tick.
    const draft = calcDraft(car.state, allStates);
    const pitPrev = car.pit ?? createPitState();
    const effectiveSpec = applyDraftBonus(
      {
        ...car.spec,
        grip: applyTireGrip(car.spec.grip, pitPrev.tireWear),
      },
      draft,
    );

    const state = stepCar(effectiveSpec, car.state, input, walls);
    const lap = updateLap(
      race.track,
      car.lap,
      car.state.position,
      state.position,
      nowMs,
    );
    const pit = pitBox
      ? stepPitState(pitPrev, state, pitBox, TICK_MS)
      : pitPrev;
    // A car finishes on the tick its completed-lap count reaches `race.laps`.
    const finishedMs =
      car.finishedMs ?? (lap.lapTimesMs.length >= race.laps ? nowMs : null);
    return { ...car, state, lap, finishedMs, draft, pit };
  });
  const playerDone = cars.some((c) => c.isPlayer && c.finishedMs !== null);
  return { ...race, cars, phase: playerDone ? "finished" : "racing" };
}

/**
 * Sort key for a running car: [lap, checkpoints passed, -distance to the next
 * checkpoint (meters, from its midpoint)]; compared left to right, larger is
 * further ahead.
 */
function progress(race: Race, car: RaceCar): [number, number, number] {
  const n = race.track.checkpoints.length;
  // nextCheckpoint 0 means every checkpoint of this lap is done.
  const passed =
    car.lap.lap === 0
      ? 0
      : car.lap.nextCheckpoint === 0
        ? n
        : car.lap.nextCheckpoint;
  const cp = race.track.checkpoints[car.lap.nextCheckpoint];
  const mid: Vec2 = [(cp.a[0] + cp.b[0]) / 2, (cp.a[1] + cp.b[1]) / 2];
  const distance = Math.hypot(
    mid[0] - car.state.position[0],
    mid[1] - car.state.position[1],
  );
  return [car.lap.lap, passed, -distance];
}

/**
 * Car ids, leader first: finishers by finish time, then the rest by lap,
 * checkpoint and distance. Before any car has crossed the start line the grid
 * order stands.
 */
export function standings(race: Race): readonly string[] {
  // Nobody has crossed the line yet, so the grid order decides.
  if (race.cars.every((c) => c.lap.lap === 0))
    return race.cars.map((c) => c.id);
  return [...race.cars]
    .sort((x, y) => {
      if (x.finishedMs !== null || y.finishedMs !== null) {
        if (x.finishedMs === null) return 1;
        if (y.finishedMs === null) return -1;
        return x.finishedMs - y.finishedMs;
      }
      const px = progress(race, x);
      const py = progress(race, y);
      for (let k = 0; k < 3; k++) if (px[k] !== py[k]) return py[k] - px[k];
      return 0;
    })
    .map((c) => c.id);
}
