// The bowling lane's session store: the game state, with its rolls and pins,
// shared by the 3D lane and the score panel.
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
  /** Hook setting: -1 curls left, 0 straight, 1 curls right. */
  hook: -1 | 0 | 1;
  /** Aim angle locked in at the second press, radians; 0 until then. */
  angle: number;
  /** When the current sweep (aim or power) started, performance.now() ms. */
  sweepAt: number;
  /** Period of the current meter, held constant for the full sweep. */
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

/** The aim's sweep, radians, at `now`: a slow swing either side. */
export function aimAt(now: number, since: number): number {
  return (
    Math.sin(((now - since) / lane.sweepPeriod) * Math.PI) * THROW_LIMITS.angle
  );
}

/** The power's swing, 0..1, at `now`. */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / lane.sweepPeriod) * Math.PI) * 0.5;
}

/** Curl strength applied to the ball per hook step (-1, 0 or 1). */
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

/** The scene calls this when a roll has played out: score it, rack up. */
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
