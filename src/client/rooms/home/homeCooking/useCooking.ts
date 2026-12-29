// Commit the pantry and the local prize together. Only the tab that started
// the completed recipe hands out the meal and reports its score to the account.
// Used once by `App.tsx`; `CookingPanel.tsx` calls the returned function when a
// run's last step is answered.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  finishRecipe,
  recipeMealReady,
  RECIPES,
  type CookingRun,
} from "../../../../game/hobbies/cooking.ts";
import {
  applyPrize,
  scorePrize,
  type ScoredPrize,
} from "../../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { accountHobby } from "../../../net/account.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { holdItem } from "../../../food/store.ts";
import { postPrize } from "../../../ui/state/prizeDesk.ts";

/** A completed run waiting for the save to show it: the prize to post (null
 * when none is due) and whether it has been posted yet. */
type Pending = {
  run: CookingRun;
  prize: ScoredPrize | null;
  posted: boolean;
};

/**
 * Returns `complete(run)`, which commits a finished run to the save (spending
 * the pantry) and applies the local prize in the same change. Once the save
 * shows the run's receipt it posts the prize (keyed to the receipt when the
 * hobby history is account-bound, so the server can settle it) and, when the
 * meal is ready, puts the dish in the player's hands. The practice dish pays
 * only the first time. A full history (offline) blocks the commit. `latest`
 * is a ref to the freshest save and `setSave` applies a change to it.
 */
export function useCooking(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (change: (save: SaveV1) => SaveV1) => void,
): (run: CookingRun) => void {
  const pending = useRef<Pending | null>(null);
  const complete = useCallback(
    (run: CookingRun) => {
      const before = latest.current;
      if (finishRecipe(before, run) === before) return;
      const prize =
        run.recipe !== "practice" || !before.cooking.records.practice
          ? scorePrize(before, "home-cooking", run.score, Date.now())
          : null;
      pending.current = { run, prize, posted: false };
      setSave((current) => {
        if (historyFull(current.cooking.history, accountHobby(current)))
          return current;
        const next = finishRecipe(
          current,
          accountHobby(current) ? { ...run, accountPending: true } : run,
        );
        return next !== current && prize && !accountHobby(current)
          ? applyPrize(next, "home-cooking", prize)
          : next;
      });
    },
    [latest, setSave],
  );
  useEffect(() => {
    const completion = pending.current;
    if (!completion) return;
    const receipt = save.cooking.history?.find(
      (entry) => entry.id === completion.run.id,
    );
    if (!receipt) {
      if (completion.posted) pending.current = null;
      return;
    }
    const ready = recipeMealReady(save.cooking, receipt.id);
    if (completion.prize && !completion.posted) {
      const { prize, daily, xp } = completion.prize;
      postPrize(prize, daily, xp, ready ? null : receipt.id);
    }
    completion.posted = true;
    if (!ready) return;
    pending.current = null;
    holdItem({
      id: `home-cooking-${completion.run.recipe}`,
      name: RECIPES[completion.run.recipe].title,
      price: 0,
      kind: "food",
    });
  }, [save.cooking]);
  return complete;
}
