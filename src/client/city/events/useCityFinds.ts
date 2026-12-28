// Commit a pickup once, with its guest reward and fresh recorded feedback.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { collectFind, findById } from "../../../game/city/events/finds.ts";
import { payHobbyMilestones } from "../../../game/progression/activities.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { cityFindDesk } from "./cityFindDesk.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";

export function useCityFinds(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
  notice: (text: string) => void,
): void {
  const pending = useRef<string | null>(null);
  const collect = useCallback(
    (id: string, position: Vec2) => {
      if (pending.current || latest.current.finds.includes(id)) return;
      if (
        collectFind(latest.current.finds, id, position) === latest.current.finds
      )
        return;
      pending.current = id;
      setSave((current) => {
        const finds = collectFind(current.finds, id, position);
        return finds === current.finds
          ? current
          : payHobbyMilestones({ ...current, finds });
      });
    },
    [latest, setSave],
  );
  useEffect(
    () => cityFindDesk.set({ found: save.finds, collect }),
    [save.finds, collect],
  );
  useEffect(() => {
    const id = pending.current;
    if (!id || !save.finds.includes(id)) return;
    pending.current = null;
    const item = findById(id);
    if (item) {
      notice(`Found ${item.title}`);
      void playSoundFile("find-pickup", 0.65);
      void playSoundFile("find-discovery", 0.45);
    }
  }, [save.finds, notice]);
}
