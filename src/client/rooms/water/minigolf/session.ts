// The mini golf round's session store: the current hole, strokes and totals
// over `src/game/minigames/minigolf.ts`, shared by the course scene
// (`../MiniGolf.tsx`) and its overlay (`./GolfPanel.tsx`). Plain module state
// with a listener set (read in React through `useCourse`); times are
// `performance.now()` milliseconds and the aim is radians clockwise from -z.
import { useSyncExternalStore } from "react";
import {
  HOLES,
  holeIndex,
  NEW_ROUND,
  nextHole,
  putt,
  roundOver,
  scorePutt,
  totals,
  type PuttResult,
  type Round,
} from "../../../../game/minigames/minigolf.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { minigameAssist } from "../../../effects/minigameAssist.ts";
import { sweepDuration } from "../../../../game/effects/minigameModifiers.ts";

/**
 * A round on the course, shared by the scene (which draws the ball and
 * plays each putt back) and the overlay's panel (which takes the aim and
 * power and shows the card).
 *
 * A stroke: turn the aim, press Putt to start the power swinging, press
 * again to hit at the power shown.
 */
export type Phase = "off" | "aim" | "power" | "rolling" | "holed" | "over";

/** The whole session: where in a stroke we are, the round so far (strokes and
 * where the ball lies), the aim, the stroke's timing and the putt being
 * replayed (null unless rolling). */
export type Course = {
  phase: Phase;
  round: Round;
  aim: number;
  /** When the power swing started, or the putt was struck: performance.now(). */
  since: number;
  /** Period of the current power meter, held constant for this stroke. */
  sweepPeriod: number;
  putt: PuttResult | null;
};

/** The idle state; `sweepPeriod` is the half-swing time of the power meter
 * (ms, 1000 / 1.1) before any minigame-assist stretch. */
const OFF: Course = {
  phase: "off",
  round: NEW_ROUND,
  aim: 0,
  since: 0,
  sweepPeriod: 1000 / 1.1,
  putt: null,
};

// The live state, replaced (never mutated) on each `set` so React can compare.
let course: Course = OFF;
const listeners = new Set<() => void>();

/** Merges `next` into the state and notifies every listener. */
function set(next: Partial<Course>) {
  course = { ...course, ...next };
  for (const l of listeners) l();
}

/** The current state, for frame loops. */
export function getCourse(): Course {
  return course;
}

/** The current state as a React hook (re-renders on every change). */
export function useCourse(): Course {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getCourse,
    getCourse,
  );
}

/** The power swing, 0..1, at `now`: starts at 0 when `since` and takes
 * `sweepPeriod` ms to reach 1 (then swings back). */
export function powerAt(now: number, since: number): number {
  return 0.5 - Math.cos(((now - since) / course.sweepPeriod) * Math.PI) * 0.5;
}

/** Aim straight at the cup from where the ball lies: a fair first guess. */
function aimAtCup(round: Round): number {
  const hole = HOLES[holeIndex(round)];
  const [bx, bz] = round.ball;
  return Math.atan2(hole.cup[0] - bx, -(hole.cup[1] - bz));
}

/** Starts a fresh round on hole 1, aimed at the cup. */
export function startRound() {
  set({ ...OFF, phase: "aim", aim: aimAtCup(NEW_ROUND) });
}

/** Leaves the course (no award) and returns to the idle state. */
export function leaveCourse() {
  set(OFF);
}

/** Turns the aim by `radians`. */
export function turn(radians: number) {
  if (course.phase === "aim") set({ aim: course.aim + radians });
}

/** The one button: start the power swing, then strike; between holes, go
 * on to the next; after the last, play again. */
export function press(now: number) {
  if (course.phase === "aim")
    set({
      phase: "power",
      since: now,
      sweepPeriod: sweepDuration(1000 / 1.1, minigameAssist()),
    });
  else if (course.phase === "power") {
    const hole = HOLES[holeIndex(course.round)];
    const result = putt(hole, course.round.ball, {
      aim: course.aim,
      power: powerAt(now, course.since),
    });
    set({ phase: "rolling", putt: result, since: now });
  } else if (course.phase === "holed") {
    const round = nextHole(course.round);
    set({ phase: "aim", round, aim: aimAtCup(round), putt: null });
  } else if (course.phase === "over") startRound();
}

/** The scene calls this when a putt has played out: scores it, moves to the
 * next stroke, the "holed" call-out or the end of the round (paying the
 * round's strokes over par once, when it ends). */
export function settle() {
  if (course.phase !== "rolling" || !course.putt) return;
  const round = scorePutt(course.round, course.putt);
  if (roundOver(round)) award("mini-golf", totals(round).toPar);
  set({
    round,
    putt: null,
    phase: roundOver(round) ? "over" : round.done ? "holed" : "aim",
    aim: round.done ? course.aim : aimAtCup(round),
  });
}
