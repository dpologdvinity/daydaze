// The Runway Walk session: a timed cue routine built on `routineSession`, with
// the fashion show's fit check on top: this week's theme is read when the walk
// starts, and when the music ends the crowd's verdict and the fit score are
// worked out and sent to the prize desk next to the judges' score.
import { PROGRAM, PROGRAM_SECONDS } from "../../../../game/events/catwalk.ts";
import {
  fitScore,
  npcVerdict,
  themeMatch,
  type FashionTheme,
  type Verdict,
} from "../../../../game/events/fashionShow.ts";
import { wearOf } from "../../../../game/avatar/wardrobe.ts";
import { themeNow } from "../../../city/events/eventClocks.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { ownLook } from "../../../ui/state/ownLook.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";
import { createStore } from "../../shared/store.ts";

/** What a finished walk scored beyond the judges' timing. */
export type WalkResult = {
  judges: number;
  verdict: Verdict;
  match: number;
  fit: number;
};

/** The theme and outfit match fixed when the walk started, and the result
 * once the music ends; all cleared when the player steps off. */
export const walk = createStore<{
  theme: FashionTheme | null;
  match: number;
  result: WalkResult | null;
}>({ theme: null, match: 0, result: null });

/** Runway Walk: press as each cue's ring closes. */
export const runway = createRoutineSession(PROGRAM, PROGRAM_SECONDS, "runway", {
  onStart() {
    const theme = themeNow();
    const look = ownLook.get().look;
    walk.set({
      theme,
      match: look ? themeMatch(wearOf(look), theme) : 0,
      result: null,
    });
  },
  onOver(judges, startAt) {
    const { match } = walk.get();
    // the walk's start time seeds the crowd, so a replay of it votes alike
    const verdict = npcVerdict(match, judges, startAt);
    const fit = fitScore(verdict, match, judges);
    walk.set({ result: { judges, verdict, match, fit } });
    award("fit-check", fit);
  },
  onLeave: () => walk.set({ theme: null, match: 0, result: null }),
});
