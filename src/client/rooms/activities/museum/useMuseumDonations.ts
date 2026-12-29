// Commit a donated discovery and its one-time reward in the same save update,
// and publish the save plus `donate` to the museum scene via `donationDesk`.
// Used once by the App; the museum panels never write the save themselves.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { donateItem } from "../../../../game/hobbies/museumDonations.ts";
import { payHobbyMilestones } from "../../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import { donationDesk } from "./donationDesk.ts";

/**
 * Binds donations to the App's save. `latest` is a ref to the newest save so
 * the guard sees changes not yet rendered; `setSave` applies an updater.
 * `donate` ignores ineligible or already donated ids and any call while an
 * earlier donation is still waiting to land in the save (`pending`). The
 * "museum-donation" sound plays once the donated id appears in `save`.
 */
export function useMuseumDonations(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
) {
  // The id of a donation committed but not yet seen in the rendered save.
  const pending = useRef<string | null>(null);
  const donate = useCallback(
    (id: string) => {
      if (pending.current || donateItem(latest.current, id) === latest.current)
        return;
      pending.current = id;
      setSave((current) => {
        // Re-check against `current`: it may differ from `latest` when updates
        // are batched. The one-time milestone reward is paid in this update.
        const donated = donateItem(current, id);
        if (donated === current) {
          queueMicrotask(() => {
            if (pending.current === id) pending.current = null;
          });
          return current;
        }
        return payHobbyMilestones(donated);
      });
    },
    [latest, setSave],
  );
  useEffect(() => donationDesk.set({ save, donate }), [save, donate]);
  useEffect(() => {
    if (!pending.current || !save.donations.includes(pending.current)) return;
    pending.current = null;
    void playSoundFile("museum-donation", 0.7);
  }, [save.donations]);
}
