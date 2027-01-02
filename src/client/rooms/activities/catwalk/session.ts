// The Runway Walk session: a timed cue routine built on `routineSession`, with
// the fashion show's fit check on top: this week's theme is read when the walk
// starts, and when the music ends the crowd's verdict and the fit score are
// worked out and sent to the prize desk next to the judges' score.
import { PROGRAM, PROGRAM_SECONDS } from "../../../../game/events/catwalk.ts";
import { nightsAt } from "../../../../game/events/events.ts";
import {
  fitScore,
  nightMultiplier,
  npcVerdict,
  themeMatch,
  type FashionTheme,
  type Verdict,
} from "../../../../game/events/fashionShow.ts";
import { wearOf } from "../../../../game/avatar/wardrobe.ts";
import { nightClock, themeNow } from "../../../city/events/eventClocks.ts";
import {
  awaitVerdict,
  cancelVerdictWait,
  startRemoteWalk,
  stopRemoteWalk,
} from "../../../net/fashionVote.ts";
import { onlineSession } from "../../../net/session.ts";
import { award } from "../../../ui/state/prizeDesk.ts";
import { ownLook } from "../../../ui/state/ownLook.ts";
import { createRoutineSession } from "../../shared/routineSession.ts";
import { createStore } from "../../shared/store.ts";

/**
 * What a finished walk scored beyond the judges' timing: the judges' score,
 * the crowd's verdict, the 0 to 1 theme match, the fit-check score and whether
 * Runway night doubled the prize.
 */
export type WalkResult = {
  judges: number;
  verdict: Verdict;
  match: number;
  fit: number;
  runwayNight: boolean;
};

/** The theme, outfit match and Runway night flag fixed when the walk started,
 * whether the client is waiting for the online crowd verdict, and the result
 * once it lands; all cleared when the player steps off. */
export const walk = createStore<{
  theme: FashionTheme | null;
  match: number;
  runwayNight: boolean;
  counting: boolean;
  result: WalkResult | null;
}>({
  theme: null,
  match: 0,
  runwayNight: false,
  counting: false,
  result: null,
});

// Monotonic walk counter so a stale verdict resolution after leaving or
// restarting never overwrites a newer walk or awards a duplicate prize.
let runId = 0;

/**
 * Runway Walk: press as each cue's ring closes. The judges' score is
 * awarded as "runway" by the shared routine; `onStart` fixes the theme and
 * outfit match for this walk (and opens the online walk when connected), and
 * `onOver` adds the "fit-check" award using the server verdict when voters
 * were present, or the NPC crowd otherwise.
 */
export const runway = createRoutineSession(PROGRAM, PROGRAM_SECONDS, "runway", {
  onStart() {
    runId++;
    cancelVerdictWait();
    const theme = themeNow();
    const look = ownLook.get().look;
    walk.set({
      theme,
      match: look ? themeMatch(wearOf(look), theme) : 0,
      runwayNight: nightsAt("catwalk", nightClock()).length > 0,
      counting: false,
      result: null,
    });
    startRemoteWalk();
  },
  onOver(judges, startAt) {
    const myRun = runId;
    const { match, runwayNight } = walk.get();
    // the walk's start time seeds the crowd, so a replay of it votes alike
    const fallback = () => npcVerdict(match, judges, startAt);
    const finish = (verdict: Verdict) => {
      if (runId !== myRun) return;
      const fit = fitScore(verdict, match, judges);
      walk.set({
        counting: false,
        result: { judges, verdict, match, fit, runwayNight },
      });
      award("fit-check", fit, nightMultiplier(runwayNight));
    };
    if (!onlineSession()) {
      finish(fallback());
      return;
    }
    walk.set({ counting: true, result: null });
    stopRemoteWalk();
    void awaitVerdict().then((verdict) =>
      finish(verdict && verdict.voters > 0 ? verdict : fallback()),
    );
  },
  onLeave: () => {
    runId++;
    cancelVerdictWait();
    stopRemoteWalk();
    walk.set({
      theme: null,
      match: 0,
      runwayNight: false,
      counting: false,
      result: null,
    });
  },
});
