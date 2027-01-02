// Commits physical urban legend inspections through the existing secret
// journal and hobby milestone ledger. Duplicate callbacks are harmless.
import { useCallback, useEffect, type RefObject } from "react";
import {
  inspectLegend,
  setQuietLegends,
  type LegendId,
  type LegendTime,
} from "../../../game/hobbies/urbanLegends.ts";
import { withLegends } from "../../../game/hobbies/secretChains.ts";
import { payHobbyMilestones } from "../../../game/progression/hobbyRewards.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import { account } from "../../net/account.ts";
import { urbanLegendDesk } from "./urbanLegendDesk.ts";

export function useUrbanLegends(
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
  traveling: RefObject<boolean>,
) {
  const inspect = useCallback(
    (id: LegendId, position: Vec2, time: LegendTime) => {
      const before = latest.current.secretChains?.legends;
      if (
        traveling.current ||
        inspectLegend(before, id, position, time) === before
      )
        return false;
      const { signupPending } = account.get();
      setSave((current) => {
        const next = withLegends(
          current,
          inspectLegend(current.secretChains?.legends, id, position, time),
        );
        return next === current
          ? current
          : payHobbyMilestones(next, signupPending);
      });
      void playSoundFile(
        before?.steps[id] ? "find-discovery" : "craft-paper",
        0.5,
      );
      return true;
    },
    [latest, setSave, traveling],
  );
  useEffect(() => {
    urbanLegendDesk.set({ inspect });
    return () => urbanLegendDesk.set({ inspect: null });
  }, [inspect]);
  return useCallback(
    (quiet: boolean) => {
      setSave((current) =>
        withLegends(
          current,
          setQuietLegends(current.secretChains?.legends, quiet),
        ),
      );
    },
    [setSave],
  );
}
