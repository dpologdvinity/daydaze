// Photon Zone's target-range session, part of `activities/lasertag`: the pure
// drill (`src/game/minigames/targetRange.ts`) on a clock, plus where the
// player is aiming on the north wall and the last shot, so the range scene
// (`Range.tsx`) can draw the beam and the lit target and `RangePanel.tsx` can
// show the score. All times are `performance.now()` milliseconds passed in by
// the caller. Wall coordinates are room meters: x across the arena, y up.

import { ARENA } from "../../../../game/minigames/laserTag.ts";
import {
  drillOver,
  type Drill,
  DRILL_SECONDS,
  fireAt,
  newDrill,
  RAIL_Y,
  type Gun,
  type Target,
} from "../../../../game/minigames/targetRange.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** `off`: idle. `playing`: a drill is running. `over`: finished (score shown). */
export type Phase = "off" | "playing" | "over";

interface State {
  phase: Phase;
  drill: Drill;
  /** performance.now() when the drill began (reset to the end time once `over`). */
  since: number;
  /** Where the beam will hit: [x, y] on the north wall, clamped by `aimAt`. */
  aim: [number, number];
  /**
   * The last shot: where it hit, when (ms), what target it lit, and `n`, the
   * number of shots taken this drill (1-based), which the scene watches to
   * play each shot once. Null before the first shot.
   */
  shot: {
    at: [number, number];
    when: number;
    lit: Target | null;
    n: number;
  } | null;
}

/** The idle state, also the reset value for `start` and `leave`. */
const OFF: State = {
  phase: "off",
  drill: newDrill("pistol", 1),
  since: 0,
  aim: [0, RAIL_Y[1]],
  shot: null,
};

/** The session store. */
export const range = createStore(OFF);

/** Seconds into the drill at `now` (ms). */
export const drillTime = (now: number) => (now - range.get().since) / 1000;

/** Begin a pistol or rifle drill at `now` with a random target layout. */
export function start(gun: Gun, now: number) {
  range.set({
    ...OFF,
    phase: "playing",
    drill: newDrill(gun, Math.floor(Math.random() * 1e9)),
    since: now,
  });
}

/** Drop the drill and return to idle (no score is paid). */
export const leave = () => range.set(OFF);

/**
 * Aims at a point on the wall, kept on it: x within half a meter of the side
 * walls, y between 0.4 and 3.2 m (a bit past the three rails at 1.6-2.8 m).
 * Ignored unless a drill is playing.
 */
export function aimAt(x: number, y: number) {
  if (range.get().phase !== "playing") return;
  range.set({
    aim: [
      Math.min(ARENA.x1 - 0.5, Math.max(ARENA.x0 + 0.5, x)),
      Math.min(3.2, Math.max(0.4, y)),
    ],
  });
}

/** Move the aim by (dx, dy) meters (arrow keys and the pad). */
export function nudge(dx: number, dy: number) {
  const [x, y] = range.get().aim;
  aimAt(x + dx, y + dy);
}

/**
 * Fire at the current aim at `now`: the pure drill decides which target (if
 * any) lights, and the shot is recorded. Then `tick` ends the drill if that
 * was the last shot. Ignored unless playing.
 */
export function fire(now: number) {
  const s = range.get();
  if (s.phase !== "playing") return;
  const at: [number, number] = [s.aim[0], s.aim[1]];
  const { drill, lit } = fireAt(s.drill, at[0], at[1], drillTime(now));
  range.set({ drill, shot: { at, when: now, lit, n: (s.shot?.n ?? 0) + 1 } });
  tick(now);
}

/**
 * End the drill when it is out of shots or time (called every frame by the
 * panel and after each shot): the phase becomes `over` and the score is
 * handed to the prize desk (as `range-pistol` or `range-rifle`) once.
 */
export function tick(now: number) {
  const s = range.get();
  if (s.phase !== "playing" || !drillOver(s.drill, drillTime(now))) return;
  range.set({ phase: "over", since: now });
  award(`range-${s.drill.gun}`, s.drill.score);
}

/**
 * Whole seconds left in the drill, rounded up, never below 0. Meaningful only
 * while playing (once `over`, `since` has been reset to the end time).
 */
export const secondsLeft = (now: number) =>
  Math.max(0, Math.ceil(DRILL_SECONDS - drillTime(now)));
