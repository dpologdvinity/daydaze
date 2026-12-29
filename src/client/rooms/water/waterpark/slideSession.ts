// The speed slide race session: the pure engine (speedSlide.ts) on a clock.
// The ride plays in the world (SlideRace.tsx); the panel (SlidePanel.tsx)
// times it. A module-level store; all times are `performance.now()`
// milliseconds. The tuck grading borrows the tennis minigame's swing grades.

import {
  bendAt,
  finishTenths,
  rivalTenths,
  runOver,
  tuck,
  type Run,
} from "../../../../game/minigames/speedSlide.ts";
import { gradeSwing, type Swing } from "../../../../game/minigames/tennis.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** A speed slide race: tuck as you hit each bend, then the times. */
export type Phase = "off" | "sliding" | "over";

/** The idle state and the shape of a race: the phase, the tucks so far, the
 * seed that sets the rival's time, the timestamps, and the last tuck's grade. */
const OFF: {
  phase: Phase;
  run: Run;
  seed: number;
  /** performance.now() of the push-off, or of the finish once it's over. */
  since: number;
  /** performance.now() of the push-off, kept after the finish. */
  pushedOff: number;
  last: Swing | null;
} = {
  phase: "off",
  run: [],
  seed: 0,
  since: 0,
  pushedOff: 0,
  last: null,
};

/** The live store; `use()` in React, `get()` in frame loops. */
export const slide = createStore(OFF);

/** Pushes off now: a fresh race against a rival with a random seed. */
export function start(now: number) {
  slide.set({
    ...OFF,
    phase: "sliding",
    seed: Math.floor(Math.random() * 1e9),
    since: now,
    pushedOff: now,
  });
}

/** Ends the race at once (no award). */
export const leave = () => slide.set(OFF);

/** performance.now() the next bend arrives. */
export const nextBend = () => {
  const s = slide.get();
  return s.since + bendAt(s.run.length) * 1000;
};

/** Records one tuck's grade; after the last bend ends the race and pays the
 * finish time (in tenths of a second) once. */
function take(now: number, swing: Swing) {
  const s = slide.get();
  const run = tuck(s.run, swing);
  slide.set({ run, last: swing });
  if (runOver(run)) {
    slide.set({ phase: "over", since: now });
    award("speed-slide", finishTenths(run));
  }
}

/** A tuck press: graded by how far it is from the next bend's moment. */
export function press(now: number) {
  if (slide.get().phase === "sliding")
    take(now, gradeSwing((now - nextBend()) / 1000));
}

/** A bend you didn't tuck for scrubs your speed: 0.4 s after it arrives
 * the bend is graded "late". */
export function tick(now: number) {
  if (slide.get().phase === "sliding" && now - nextBend() > 400)
    take(now, "late");
}

/** The rival's finish time in tenths of a second for this race's seed. */
export const rivalNow = () => rivalTenths(slide.get().seed);
