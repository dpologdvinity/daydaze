// A show belongs to the player and adoption that entered it. Its prize and
// saved training commit together; only a committed show reaches the score API.
import { useEffect, useRef, type RefObject } from "react";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import { recordPetShow } from "../../../game/petTraining.ts";
import {
  applyPrize,
  scorePrize,
  type ScoredPrize,
} from "../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { account } from "../../net/account.ts";
import { reportScore, type Adopt } from "../../net/progress.ts";
import { postPrize, prizeDesk } from "../../ui/prizeDesk.ts";
import { petDesk, type ShowEntry } from "./petDesk.ts";

const matches = (save: SaveV1, entry: ShowEntry) =>
  save.name === entry.name &&
  account.get().me?.id === entry.accountId &&
  save.pet?.kind === entry.kind &&
  save.pet.adoptedAt === entry.adoptedAt;

export function usePetShowCompletion(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (change: (save: SaveV1) => SaveV1) => void,
  adoptProgress: Adopt,
): void {
  const pending = useRef<{ entry: ShowEntry; prize: ScoredPrize } | null>(null);
  useEffect(() => {
    petDesk.set({
      complete: (entry) => {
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
        setSave((current) => {
          if (!matches(current, entry) || !current.pet) return current;
          const training = recordPetShow(current.pet.training, entry.show);
          return training === current.pet.training
            ? current
            : applyPrize(
                { ...current, pet: { ...current.pet, training } },
                "pet-show",
                prize,
              );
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
    postPrize(prize, daily, xp);
    void playSoundFile("pet-applause", 0.55);
    void reportScore(
      "pet-show",
      completed.entry.show.score,
      prizeDesk.get().at,
      adoptProgress,
      completed.entry.show.id,
    );
  }, [save, adoptProgress]);
}
