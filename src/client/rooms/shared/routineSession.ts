// The client session for a judged routine on a clock (the gym's floor routine,
// the rink's ice show), shared by the rooms that run one. The pure scoring is
// `src/game/minigames/gymnastics.ts`; each room calls `tick` every frame and
// `press` from its button or key (see `usePressKeys` in `useNow.ts`).
import {
  closeOut,
  judgesScore,
  newRoutine,
  press as pressRoutine,
  type Element,
  type Mark,
  type Routine,
} from "../../../game/minigames/gymnastics.ts";
import type { PrizeGame } from "../../../game/economy/prizes.ts";
import { award } from "../../ui/state/prizeDesk.ts";
import { createStore } from "./store.ts";

/** A routine's phases: waiting to start, on the clock, judged. */
export type Phase = "off" | "routine" | "over";

/** Optional extras a room hangs on a routine, called after the state changed (the Runway Walk's fit check). */
export type RoutineHooks = {
  /** A routine begins (also "Go again"); `now` is its clock's zero. */
  onStart?: (now: number) => void;
  /** An element receives a mark from a player press or a missed cue timeout. */
  onMark?: (mark: Mark, element: number, source: "press" | "timeout") => void;
  /** The music ended: the judges' score, and when the routine started. */
  onOver?: (judges: number, startAt: number) => void;
  /** The player stepped off. */
  onLeave?: () => void;
};

/**
 * A judged routine on a clock (the gym's floor routine, the rink's ice
 * show): press as each element's ring closes; when the music ends the
 * judges' score goes to the prize desk as `game`. `program` is the routine's
 * elements, `seconds` its length. `start`, `press` and `tick` take a
 * `performance.now()` time in milliseconds; `tick` ends the routine once
 * `seconds` have passed and marks elements whose cue was missed. A press after
 * the routine is over starts it again ("Go again").
 */
export function createRoutineSession(
  program: readonly Element[],
  seconds: number,
  game: PrizeGame,
  hooks: RoutineHooks = {},
) {
  const OFF: { phase: Phase; routine: Routine; startAt: number } = {
    phase: "off",
    routine: newRoutine(program),
    startAt: 0,
  };
  const store = createStore(OFF);
  const routineTime = (now: number) => {
    const s = store.get();
    return s.phase === "routine" ? (now - s.startAt) / 1000 : 0;
  };
  const start = (now: number) => {
    store.set({ ...OFF, phase: "routine", startAt: now });
    hooks.onStart?.(now);
  };
  const leave = () => {
    store.set(OFF);
    hooks.onLeave?.();
  };
  const press = (now: number) => {
    const s = store.get();
    if (s.phase === "over") return start(now);
    if (s.phase !== "routine") return;
    const routine = pressRoutine(s.routine, routineTime(now), program);
    if (routine !== s.routine) {
      store.set({ routine });
      const i = routine.marks.findIndex(
        (m, idx) => m !== null && s.routine.marks[idx] === null,
      );
      if (i >= 0) {
        const mark = routine.marks[i];
        if (mark) hooks.onMark?.(mark, i, "press");
      }
    }
  };
  const tick = (now: number) => {
    const s = store.get();
    if (s.phase !== "routine") return;
    const t = routineTime(now);
    const routine = closeOut(s.routine, t, program);
    // Find the first newly timed-out mark without allocating a temp array per tick.
    let firstMissed = -1;
    for (let i = 0; i < routine.marks.length; i++) {
      if (
        routine.marks[i] !== s.routine.marks[i] &&
        routine.marks[i] === "miss"
      ) {
        firstMissed = i;
        break;
      }
    }
    const over = t >= seconds;
    const judges = over ? judgesScore(routine, program) : 0;
    if (over) {
      award(game, judges);
      store.set({ routine, phase: "over" });
    } else if (firstMissed >= 0) {
      store.set({ routine });
    }
    if (firstMissed >= 0 && hooks.onMark) {
      for (let i = firstMissed; i < routine.marks.length; i++) {
        if (
          routine.marks[i] !== s.routine.marks[i] &&
          routine.marks[i] === "miss"
        ) {
          hooks.onMark("miss", i, "timeout");
        }
      }
    }
    if (over) hooks.onOver?.(judges, s.startAt);
  };
  return { store, program, routineTime, start, leave, press, tick };
}

export type RoutineSession = ReturnType<typeof createRoutineSession>;
