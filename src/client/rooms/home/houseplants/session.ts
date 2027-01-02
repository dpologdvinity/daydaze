// In-memory bridge syncing the player's houseplant collection between App.tsx
// (the save owner) and the apartment's 3D IndoorGreenhouse display and panel.
// Matches the `gardenDesk` / `floristDesk` store pattern.

import type { HouseplantSave } from "../../../../game/hobbies/houseplants.ts";
import { useEffect, useState } from "react";
import { createStore } from "../../shared/store.ts";

export const houseplantDesk = createStore<{
  houseplants: HouseplantSave | null;
}>({
  houseplants: null,
});

/** Refresh stage readouts while watching the shelf, even without a care action. */
export function useHouseplantClock(): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
