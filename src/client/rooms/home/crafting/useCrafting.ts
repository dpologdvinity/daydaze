// Commit assembly, materials and the local prize together. A completed local
// run reports its score once through the existing account prize path.
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import { accountHobby } from "../../../net/account.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { CRAFT_RECIPES } from "../../../../game/hobbies/crafting.ts";
import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  finishCraft,
  type CraftRun,
} from "../../../../game/hobbies/crafting.ts";
import {
  applyPrize,
  scorePrize,
  type ScoredPrize,
} from "../../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { postPrize } from "../../../ui/state/prizeDesk.ts";
import { craftDesk } from "./craftDesk.ts";

/** A run that was committed and is waiting for the save to show it, with the
 * prize to post once it does. */
type Pending = { run: CraftRun; prize: ScoredPrize | null };

/**
 * Publishes `save` and a `commit` to `craftDesk`. `commit(run)` finishes the
 * run into the save (spending materials), and, once that shows in the saved
 * `crafts.last`, plays the ceramic sound and posts the prize. A prize is
 * scored for every recipe, except that the paper star pays only for the
 * first one. With an account-bound hobby history the prize goes through the
 * account path (keyed by the run id) rather than being applied locally; a full
 * history (offline) blocks the commit. `latest` is a ref to the freshest save
 * and `setSave` applies a change to it.
 */
export function useCrafting(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (change: (save: SaveV1) => SaveV1) => void,
): void {
  const accountBound = accountHobby(save);
  const pending = useRef<Pending | null>(null);
  const commit = useCallback(
    (run: CraftRun) => {
      const before = latest.current;
      const now = Date.now();
      const next = finishCraft(before, run, now);
      if (next === before || !next.crafts.last) return;
      const prize =
        run.recipe !== "paper-star" || !before.crafts.records["paper-star"]
          ? scorePrize(before, "crafting", next.crafts.last.score, now)
          : null;
      pending.current = { run, prize };
      setSave((current) => {
        if (historyFull(current.crafts.history, accountHobby(current)))
          return current;
        const finished = finishCraft(
          current,
          accountHobby(current) ? { ...run, accountPending: true } : run,
          now,
        );
        return finished !== current && prize && !accountHobby(current)
          ? applyPrize(finished, "crafting", prize)
          : finished;
      });
    },
    [latest, setSave],
  );
  useEffect(() => craftDesk.set({ save, commit }), [save, commit]);
  useEffect(() => {
    const completion = pending.current;
    if (!completion || save.crafts.last?.id !== completion.run.id) return;
    pending.current = null;
    if (CRAFT_RECIPES[completion.run.recipe].pot !== null)
      void playSoundFile("craft-ceramic", 0.7);
    if (completion.prize) {
      const { prize, daily, xp } = completion.prize;
      postPrize(prize, daily, xp, accountBound ? completion.run.id : null);
    }
  }, [save.crafts.last, accountBound]);
}
