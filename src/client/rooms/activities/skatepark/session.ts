// The skatepark's client session: the half-pipe run phases over the pure
// run rules in `src/game/`, read by the panel and scene.
import {
  NEW_RUN,
  type Run,
  press as pressRun,
  RUN_SECONDS,
} from "../../../../game/minigames/skate.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";
import { crowd } from "../../shared/Stands.tsx";

/** A half-pipe run: drop in, then press as you come up each wall to throw
 * a trick off the lip. */
export type Phase = "off" | "riding" | "over";

/** The idle state: also what a bail resets to. */
const OFF: { phase: Phase; run: Run; startAt: number } = {
  phase: "off",
  run: NEW_RUN,
  startAt: 0, // performance.now() ms when she dropped in (0 while off)
};

/** The session store: the phase, the run so far and when it began. */
export const skate = createStore(OFF);

/** Seconds into the run at `now`. */
export function runTime(now: number): number {
  const s = skate.get();
  return s.phase === "riding" ? (now - s.startAt) / 1000 : 0;
}

/** Starts a fresh run at `now` (also "Drop in again"). */
export function dropIn(now: number) {
  skate.set({ ...OFF, phase: "riding", startAt: now });
}

/** Steps off the board: drops the run without a prize. */
export function bail() {
  skate.set(OFF);
}

/**
 * The one button: throws a trick at `now`, graded against the lip by the pure
 * rules (a press the rules ignore leaves the state alone); a good or perfect
 * trick makes the crowd cheer. After the run it drops in again.
 */
export function trick(now: number) {
  const s = skate.get();
  if (s.phase === "over") return dropIn(now);
  if (s.phase !== "riding") return;
  const run = pressRun(s.run, runTime(now));
  if (run === s.run) return;
  if (run.last && run.last.grade !== "bail")
    crowd.cheer = run.last.grade === "perfect" ? 1 : 0.5;
  skate.set({ run });
}

/** The scene calls this each frame: when the clock runs the run out, awards the score to the prize desk once and ends the run. */
export function tick(now: number) {
  const s = skate.get();
  if (s.phase === "riding" && runTime(now) >= RUN_SECONDS) {
    award("skate", s.run.score);
    skate.set({ phase: "over" });
  }
}
