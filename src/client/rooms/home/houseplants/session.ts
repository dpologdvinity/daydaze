// In-memory bridge syncing the player's houseplant collection between App.tsx
// (the save owner) and the apartment's 3D IndoorGreenhouse display and panel.
// Matches the `gardenDesk` / `floristDesk` store pattern.

import {
  createDefaultHouseplants,
  type HouseplantSave,
} from "../../../../game/hobbies/houseplants.ts";
import { createStore } from "../../shared/store.ts";

export const houseplantDesk = createStore<{
  houseplants: HouseplantSave;
}>({
  houseplants: createDefaultHouseplants(),
});
