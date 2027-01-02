// App-owned detector save updates. Re-read the world foot position at recovery
// and announce only a committed receipt, so stale HUD positions and rapid taps
// cannot pay or announce an extra discovery.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { dayOf } from "../../../game/economy/challenges.ts";
import {
  activeSitesForDay,
  claimDetector,
  detectorCondition,
  emptyMetalDetecting,
  recoverCompletedDig,
  type DigSession,
  type Treasure,
} from "../../../game/hobbies/metalDetecting.ts";
import { payHobbyMilestones } from "../../../game/progression/activities.ts";
import { sameSaveIdentity, type SaveV1 } from "../../../game/save.ts";
import { playTreasureFound } from "../../../audio/metalDetectorAudio.ts";
import { account } from "../../net/account.ts";
import { cityHour, readWeather } from "../weather/daylight.ts";
import { metalDetectingDesk } from "./metalDetectingDesk.ts";

/** Read the same city clock and weather as the rendered city. */
function currentDetectorCondition() {
  const weather = readWeather();
  return detectorCondition(cityHour(), weather.rain, weather.kind === "snow");
}

type Pending = {
  save: SaveV1;
  site: string;
  now: number;
  found: Treasure;
  isNew: boolean;
};

/** Connect the saved state and real scene position to the detector HUD. */
export function useMetalDetecting(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
  notice: (text: string) => void,
): void {
  const pending = useRef<Pending | null>(null);
  const claim = useCallback(() => {
    const current = latest.current;
    if (current.metalDetecting?.detectorOwned) return;
    setSave((s) => {
      if (!sameSaveIdentity(current, s)) return s;
      const prev = s.metalDetecting ?? emptyMetalDetecting();
      const next = claimDetector(prev);
      return next === prev ? s : { ...s, metalDetecting: next };
    });
  }, [latest, setSave]);

  const recover = useCallback(
    (dig: DigSession): Treasure | null => {
      const desk = metalDetectingDesk.get();
      if (pending.current || !desk.open) return null;
      const now = Date.now();
      const position = desk.readPosition?.() ?? null;
      const active = activeSitesForDay(dayOf(now), currentDetectorCondition());
      const current = latest.current;
      const state = current.metalDetecting ?? emptyMetalDetecting();
      const preview = recoverCompletedDig(state, dig, position, active, now);
      if (!preview.treasure) return null;
      const receipt = {
        save: current,
        site: dig.siteId,
        now,
        found: preview.treasure,
        isNew: preview.isNew,
      };
      pending.current = receipt;
      const { signupPending } = account.get();
      setSave((s) => {
        if (!sameSaveIdentity(current, s)) {
          queueMicrotask(() => {
            if (pending.current === receipt) pending.current = null;
          });
          return s;
        }
        const prev = s.metalDetecting ?? emptyMetalDetecting();
        const committed = recoverCompletedDig(prev, dig, position, active, now);
        if (!committed.treasure) {
          queueMicrotask(() => {
            if (pending.current === receipt) pending.current = null;
          });
          return s;
        }
        return payHobbyMilestones(
          { ...s, metalDetecting: committed.state },
          signupPending,
        );
      });
      return preview.treasure;
    },
    [latest, setSave],
  );

  useEffect(() => {
    metalDetectingDesk.set({
      state: save.metalDetecting ?? emptyMetalDetecting(),
      muted: save.settings.muted,
      claim,
      recover,
    });
  }, [save.metalDetecting, save.settings.muted, claim, recover]);

  useEffect(() => {
    const update = () => {
      const condition = currentDetectorCondition();
      if (condition !== metalDetectingDesk.get().condition)
        metalDetectingDesk.set({ condition });
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const receipt = pending.current;
    if (!receipt) return;
    if (!sameSaveIdentity(receipt.save, save)) {
      pending.current = null;
      return;
    }
    if (save.metalDetecting?.siteCooldowns[receipt.site] !== receipt.now)
      return;
    pending.current = null;
    notice(
      receipt.isNew
        ? `Unearthed ${receipt.found.title}! Ready for the Museum.`
        : `Dug up another ${receipt.found.title}.`,
    );
    if (!save.settings.muted) playTreasureFound(receipt.isNew);
  }, [save, notice]);
}
