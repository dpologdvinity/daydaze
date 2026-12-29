// Save-side half of city finds (collectibles), used by App. Registers the
// `collect` callback on `cityFindDesk`, commits each pickup once to the save
// (paying hobby milestones) and, when the save changes, shows the notice and
// plays the pickup sounds.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { collectFind, findById } from "../../../game/city/events/finds.ts";
import { payHobbyMilestones } from "../../../game/progression/activities.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import type { SaveV1 } from "../../../game/save.ts";
import { cityFindDesk } from "./cityFindDesk.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";

/**
 * Wires city finds to the save. `latest` is a ref to the newest save so the
 * stable `collect` callback can reject duplicates without re-subscribing;
 * `pending` holds the id between the save request and the saved result so a
 * double tap commits once.
 */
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
