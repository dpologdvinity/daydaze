// Save-side half of metal detecting, owned by App. Registers `claim` and
// `recover` on `metalDetectingDesk`, commits recoveries once with milestone XP,
// and surfaces player notices plus optional procedural discovery audio.
import { useCallback, useEffect, type RefObject } from "react";
import { dayOf } from "../../../game/economy/challenges.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import {
  activeSitesForDay,
  claimDetector,
  emptyMetalDetecting,
  recoverTreasure,
  type Treasure,
} from "../../../game/hobbies/metalDetecting.ts";
import { payHobbyMilestones } from "../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { playTreasureFound } from "../../../audio/metalDetectorAudio.ts";
import { metalDetectingDesk } from "./metalDetectingDesk.ts";

/**
 * Connects `save.metalDetecting` to `metalDetectingDesk`. Uses `latest` so
 * duplicate rapid taps cannot double-commit or replay a site cooldown.
 */
export function useMetalDetecting(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
  notice: (text: string) => void,
): void {
  const claim = useCallback(() => {
    const current = latest.current.metalDetecting ?? emptyMetalDetecting();
    if (current.detectorOwned) return;
    setSave((s) => {
      const prev = s.metalDetecting ?? emptyMetalDetecting();
      const next = claimDetector(prev);
      return next === prev ? s : { ...s, metalDetecting: next };
    });
    notice("Claimed Beachcomber Detector! Check Beachside or Uptown Park.");
  }, [latest, setSave, notice]);

  const recover = useCallback(
    (siteId: string, position: Vec2): Treasure | null => {
      const now = Date.now();
      const condition = metalDetectingDesk.get().condition;
      const active = activeSitesForDay(dayOf(now), condition);
      const current = latest.current.metalDetecting ?? emptyMetalDetecting();
      const preview = recoverTreasure(current, siteId, position, active, now);
      if (!preview.treasure) return null;
      const found = preview.treasure;
      const isNew = preview.isNew;
      setSave((s) => {
        const prev = s.metalDetecting ?? emptyMetalDetecting();
        const committed = recoverTreasure(prev, siteId, position, active, now);
        if (!committed.treasure) return s;
        return payHobbyMilestones({ ...s, metalDetecting: committed.state });
      });
      notice(
        isNew
          ? `Unearthed ${found.title}! Ready for the Museum.`
          : `Dug up another ${found.title}.`,
      );
      if (!latest.current.settings.muted) {
        playTreasureFound(isNew);
      }
      return found;
    },
    [latest, setSave, notice],
  );

  useEffect(() => {
    metalDetectingDesk.set({
      state: save.metalDetecting ?? emptyMetalDetecting(),
      muted: save.settings.muted,
      claim,
      recover,
    });
  }, [save.metalDetecting, save.settings.muted, claim, recover]);
}
