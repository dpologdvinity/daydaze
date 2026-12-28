// The client session for a judged routine on a clock (the gym's floor routine,
// the rink's ice show), shared by the rooms that run one.
import {
  closeOut,
  judgesScore,
  newRoutine,
  press as pressRoutine,
  type Element,
  type Routine,
} from "../../../game/minigames/gymnastics.ts";
import type { PrizeGame } from "../../../game/economy/prizes.ts";
import { award } from "../../ui/state/prizeDesk.ts";
import { createStore } from "./store.ts";

/** A routine's phases: waiting to start, on the clock, judged. */
export type Phase = "off" | "routine" | "over";

/** Optional extras a room hangs on a routine (the Runway Walk's fit check). */
export type RoutineHooks = {
  /** A routine begins (also "Go again"); `now` is its clock's zero. */
  onStart?: (now: number) => void;
  /** The music ended: the judges' score, and when the routine started. */
  onOver?: (judges: number, startAt: number) => void;
  /** The player stepped off. */
  onLeave?: () => void;
};

/**
 * A judged routine on a clock (the gym's floor routine, the rink's ice
 * show): press as each element's ring closes; when the music ends the
 * judges' score goes to the prize desk as `game`.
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
    if (routine !== s.routine) store.set({ routine });
  };
  const tick = (now: number) => {
    const s = store.get();
    if (s.phase !== "routine") return;
    const t = routineTime(now);
    const routine = closeOut(s.routine, t, program);
    if (t >= seconds) {
      const judges = judgesScore(routine, program);
      award(game, judges);
      store.set({ routine, phase: "over" });
      hooks.onOver?.(judges, s.startAt);
    } else if (routine.marks.some((m, i) => m !== s.routine.marks[i]))
      store.set({ routine });
  };
  return { store, program, routineTime, start, leave, press, tick };
}

export type RoutineSession = ReturnType<typeof createRoutineSession>;
