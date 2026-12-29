// Commit a donated discovery and its one-time reward in the same save update.
import { useCallback, useEffect, useRef, type RefObject } from "react";
import { donateItem } from "../../../../game/hobbies/museumDonations.ts";
import { payHobbyMilestones } from "../../../../game/progression/activities.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { playSoundFile } from "../../../../audio/soundFiles.ts";
import { donationDesk } from "./donationDesk.ts";

export function useMuseumDonations(
  save: SaveV1,
  latest: RefObject<SaveV1>,
  setSave: (updater: (save: SaveV1) => SaveV1) => void,
) {
  const pending = useRef<string | null>(null);
  const donate = useCallback(
    (id: string) => {
      if (pending.current || donateItem(latest.current, id) === latest.current)
        return;
      pending.current = id;
      setSave((current) => {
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
