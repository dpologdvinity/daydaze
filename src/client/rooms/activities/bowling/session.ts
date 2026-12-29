// The bowling lane's session store: the game state, with its rolls and pins,
// shared by the 3D lane (Bowling.tsx) and the score panel (BowlingPanel.tsx).
// A hand-rolled external store (module-level `lane`, subscribed through
// `useSyncExternalStore`) rather than `shared/store.ts`; there is one lane, so
// one module-level state. Lane space (x across, z from the foul line toward
// the pins) maps to the room as x + lane x, FOUL_Z - lane z, so the pins are
// north and "left" is -x.
import { useSyncExternalStore } from "react";
import {
  bowl,
  freshRack,
  frameTotals,
  NEW_GAME,
  PIN_SPOTS,
  position,
  roll,
  THROW_LIMITS,
  type Game,
  type Roll,
} from "../../../../game/minigames/bowling.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { minigameAssist } from "../../../effects/minigameAssist.ts";
import { sweepDuration } from "../../../../game/effects/minigameModifiers.ts";

/**
 * One player's game on the lane, shared by the alley's 3D scene (which
 * draws it and plays each roll back) and the overlay's panel (which takes
 * the input and shows the score).
 *
 * A turn: slide along the foul line (place), press to start the aim
 * sweeping, press to lock it and start the power swinging, press to bowl.
 */
export type Phase = "off" | "place" | "aim" | "power" | "rolling" | "over";

export type Lane = {
  phase: Phase;
  /** The ten-frame scoring state from game/minigames/bowling.ts. */
  game: Game;
  /** Per pin spot (PIN_SPOTS order): true while that pin is still up. */
  standing: readonly boolean[];
  /** Sideways slide along the foul line, meters; clamped to THROW_LIMITS. */
  offset: number;
  /** Hook setting: -1 curls left (toward -x as you face the pins), 0 straight, 1 curls right. */
  hook: -1 | 0 | 1;
  /** Aim angle locked in at the second press, radians; 0 until then. */
  angle: number;
  /** When the current sweep (aim or power) started, performance.now() ms. */
  sweepAt: number;
  /** Milliseconds one pass of the current meter takes (center to far end for aim, 0 to 1 for power), held constant for the full sweep. */
  sweepPeriod: number;
  /** The ball in flight (from the pure physics), or null between rolls. */
  roll: Roll | null;
  /** The last ball's pin count, for the panel's call ("Strike!"). */
  last: { pins: number; strike: boolean; spare: boolean } | null;
};

/** A full rack: every pin standing. */
const RACK = PIN_SPOTS.map(() => true);
/** The idle lane: no game running. Also the template for a new game. */
const OFF: Lane = {
  phase: "off",
  game: NEW_GAME,
  standing: RACK,
  offset: 0,
  hook: 0,
  angle: 0,
  sweepAt: 0,
  sweepPeriod: 1000 / 0.9,
  roll: null,
  last: null,
};

// Module-level store state (read by React through useSyncExternalStore).
let lane: Lane = OFF;
const listeners = new Set<() => void>();

/** Merge a patch into the lane (new object, so snapshots stay immutable). */
function set(next: Partial<Lane>) {
  lane = { ...lane, ...next };
  for (const l of listeners) l();
}

/** The current lane snapshot. */
export function getLane(): Lane {
  return lane;
}

/** Subscribe to roll and phase changes outside the render loop. */
export function subscribeLane(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** React hook: re-renders when the lane changes. */
export function useLane(): Lane {
  return useSyncExternalStore(subscribeLane, getLane, getLane);
}

/** The aim's sweep, radians, at `now` (ms) since `since`: a slow swing either side of straight, starting centered, reading the current sweep period. */
export function aimAt(now: number, since: number): number {
  return (
    Math.sin(((now - since) / lane.sweepPeriod) * Math.PI) * THROW_LIMITS.angle
  );
}

/** The power's swing, 0..1, at `now` (ms) since `since`: starts at 0 and reaches 1 after one sweep period. */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / lane.sweepPeriod) * Math.PI) * 0.5;
}

/** Sideways pull in m/s² for a full hook (THROW_LIMITS.hook is 1.4); the setting -1, 0 or 1 scales it. */
const HOOK = 0.45;

/** Begin a fresh game at the foul line. */
export function startGame() {
  set({ ...OFF, phase: "place" });
}

/** Walk away: reset to the idle lane. */
export function leaveLane() {
  set(OFF);
}

/** Slide along the foul line by 5 cm, only while placing. */
export function nudge(dir: -1 | 1) {
  if (lane.phase !== "place") return;
  const offset = lane.offset + dir * 0.05;
  set({
    offset: Math.max(
      -THROW_LIMITS.offset,
      Math.min(THROW_LIMITS.offset, offset),
    ),
  });
}

/** Choose the hook; allowed until the aim is locked. */
export function setHook(hook: -1 | 0 | 1) {
  if (lane.phase === "place" || lane.phase === "aim") set({ hook });
}

/** The one button: start the aim, lock it, then bowl at the power shown. */
export function press(now: number) {
  if (lane.phase === "place")
    set({
      phase: "aim",
      sweepAt: now,
      sweepPeriod: sweepDuration(1000 / 0.9, minigameAssist()),
    });
  else if (lane.phase === "aim")
    set({
      phase: "power",
      angle: aimAt(now, lane.sweepAt),
      sweepAt: now,
      sweepPeriod: sweepDuration(1000 / 1.8, minigameAssist()),
    });
  else if (lane.phase === "power") {
    const [lo, hi] = THROW_LIMITS.speed;
    const speed = lo + (hi - lo) * powerAt(now, lane.sweepAt);
    const result = roll(lane.standing, {
      offset: lane.offset,
      angle: lane.angle,
      speed,
      // "Hook left" curls towards -x, the left as you face the pins
      hook: lane.hook * HOOK,
    });
    set({ phase: "rolling", roll: result, sweepAt: now });
  } else if (lane.phase === "over") startGame();
}

/**
 * The scene calls this when a roll has played out: scores the knocked pins,
 * resets the rack when the game says a fresh frame starts (else keeps the
 * pins still up), records the call for the panel and, when the tenth frame
 * ends, awards the final total to the prize desk once.
 */
export function settle() {
  if (lane.phase !== "rolling" || !lane.roll) return;
  const pins = lane.roll.knocked.length;
  const before = lane.game;
  const fresh = freshRack(before);
  const game = bowl(before, pins);
  const standing = freshRack(game)
    ? RACK
    : lane.standing.map((up, i) => up && !lane.roll?.knocked.includes(i));
  if (position(game).over)
    award(
      "bowling",
      frameTotals(game)
        .filter((t) => t !== null)
        .at(-1) ?? 0,
    );
  set({
    phase: position(game).over ? "over" : "place",
    game,
    standing,
    roll: null,
    angle: 0,
    last: {
      pins,
      strike: fresh && pins === 10,
      spare:
        !fresh && pins > 0 && pins === lane.standing.filter(Boolean).length,
    },
  });
}
