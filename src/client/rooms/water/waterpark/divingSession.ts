// The cliff-dive session: the pure engine (cliffDive.ts) on a clock. The
// dive itself plays in the world (DiveScene.tsx); the panel picks tricks
// and keeps score. A module-level store read by the panel and the scene.
// Times are `performance.now()` milliseconds.

import {
  dive,
  entryAt,
  gameOver,
  newDives,
  total,
  type Dives,
  type TrickId,
} from "../../../../game/minigames/cliffDive.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { createStore } from "../../shared/store.ts";

/** A set of cliff dives: pick the trick, stop the entry meter, splash. */
export type Phase = "off" | "climb" | "pick" | "entry" | "splash" | "over";
/** The dive's beat after the press, in seconds: the flight (DiveScene's FLY,
 * 1.35 s), the splash, and the judge's card. */
const SPLASH = 2.9;
/** The longest the climb waits for the diver to reach the board, s (a paused
 * 3D view never walks her there). */
const CLIMB_WAIT = 6;

/** The idle state, and the shape of a session: the phase, the dives so far,
 * the chosen trick and when the phase began. */
const OFF: {
  phase: Phase;
  dives: Dives;
  trick: TrickId;
  /** performance.now() the phase began. */
  since: number;
} = {
  phase: "off",
  dives: newDives(),
  trick: "pencil",
  since: 0,
};

/** The live store; `use()` in React, `get()` in frame loops. */
export const diving = createStore(OFF);

/** Off to the tower: she climbs, then picks her first trick. */
export const start = () =>
  diving.set({ ...OFF, phase: "climb", since: performance.now() });

/** The dive scene: she's out on the board. */
export function onBoard() {
  if (diving.get().phase === "climb") diving.set({ phase: "pick" });
}
/** Ends the set at once (no award). */
export const leave = () => diving.set(OFF);

/** Chooses the trick (only on the pick phase) and starts the entry meter. */
export function pick(trick: TrickId, now: number) {
  if (diving.get().phase === "pick")
    diving.set({ phase: "entry", trick, since: now });
}

/** The entry meter's value 0..1 at `now` for the chosen trick (0.5 is the
 * middle, the best entry). */
export const entryNow = (now: number) => {
  const s = diving.get();
  return entryAt(s.trick, (now - s.since) / 1000);
};

/** Stops the meter: scores the dive at the current entry. Only in the entry
 * phase. */
export function press(now: number) {
  const s = diving.get();
  if (s.phase !== "entry") return;
  diving.set({
    phase: "splash",
    dives: dive(s.dives, s.trick, entryNow(now)),
    since: now,
  });
}

/** Moves on from the splash once it's had a moment (to the next pick, or to
 * "over" after the last dive, paying the total once); also gives up waiting
 * for the diver to reach the board after `CLIMB_WAIT`. */
export function tick(now: number) {
  const s = diving.get();
  if (s.phase === "climb" && now - s.since >= CLIMB_WAIT * 1000) {
    diving.set({ phase: "pick" });
    return;
  }
  if (s.phase !== "splash" || now - s.since < SPLASH * 1000) return;
  if (gameOver(s.dives)) {
    diving.set({ phase: "over", since: now });
    award("cliff-dive", total(s.dives));
  } else diving.set({ phase: "pick", since: now });
}
