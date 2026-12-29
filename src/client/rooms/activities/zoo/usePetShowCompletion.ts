// A show belongs to the player and adoption that entered it. Its prize and
// saved training commit together; the account upload settles the same receipt.
// Installed once by the App: it fills `petDesk.complete`, which
// `./PetShowPanel.tsx` calls with a finished show, then posts the prize and
// plays the applause once the saved show appears in `save`.
import { useEffect, useRef, type RefObject } from "react";
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import { historyFull } from "../../../../game/progression/hobbyHistory.ts";
import { recordPetShow } from "../../../../game/hobbies/petTraining.ts";
import {
  applyPrize,
  scorePrize,
  type ScoredPrize,
} from "../../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { account, accountHobby } from "../../../net/account.ts";
import { postPrize } from "../../../ui/state/prizeDesk.ts";
import { petDesk, type ShowEntry } from "./petDesk.ts";

/** True while the save still belongs to the player and adoption that entered
 * the show (same display name, account, pet kind and adoption time). */
const matches = (save: SaveV1, entry: ShowEntry) =>
  save.name === entry.name &&
  account.get().me?.id === entry.accountId &&
  save.pet?.kind === entry.kind &&
  save.pet.adoptedAt === entry.adoptedAt;

/**
 * `save` is the rendered save, `latest` a ref to the newest one (so the
 * handler sees uncommitted updates) and `setSave` applies an updater. Guest
 * saves are paid immediately (`applyPrize`); account saves record the show as
 * `accountPending` and let the server settle the prize.
 */
export function usePetShowCompletion(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (change: (save: SaveV1) => SaveV1) => void,
): void {
  // A completed show waiting to show up in the rendered save, so its prize
  // toast and sound fire exactly once.
  const pending = useRef<{ entry: ShowEntry; prize: ScoredPrize } | null>(null);
  useEffect(() => {
    petDesk.set({
      complete: (entry) => {
        // Pre-check against the newest save before queueing anything.
        const before = latest.current;
        if (
          !matches(before, entry) ||
          !before.pet ||
          recordPetShow(before.pet.training, entry.show) === before.pet.training
        )
          return;
        const prize = scorePrize(
          before,
          "pet-show",
          entry.show.score,
          Date.now(),
        );
        if (!prize) return;
        pending.current = { entry, prize };
        // The updater re-validates against `current`: the save may have
        // changed (renamed, new pet, history full) since the pre-check.
        setSave((current) => {
          const reject = () => {
            queueMicrotask(() => {
              if (pending.current?.entry.show.id === entry.show.id)
                pending.current = null;
            });
            return current;
          };
          if (
            !matches(current, entry) ||
            !current.pet ||
            historyFull(current.pet.training.showHistory, accountHobby(current))
          )
            return reject();
          const show = accountHobby(current)
            ? { ...entry.show, accountPending: true as const }
            : entry.show;
          const training = recordPetShow(current.pet.training, show);
          if (training === current.pet.training) return reject();
          const next = { ...current, pet: { ...current.pet, training } };
          return accountHobby(current)
            ? next
            : applyPrize(next, "pet-show", prize);
        });
      },
    });
    return () => petDesk.set({ complete: null });
  }, [latest, setSave]);
  useEffect(() => {
    const completed = pending.current;
    if (
      !completed ||
      !matches(save, completed.entry) ||
      save.pet?.training.lastShow?.id !== completed.entry.show.id
    )
      return;
    pending.current = null;
    const { prize, daily, xp } = completed.prize;
    postPrize(
      prize,
      daily,
      xp,
      accountHobby(save) ? completed.entry.show.id : null,
    );
    void playSoundFile("pet-applause", 0.55);
  }, [save]);
}
