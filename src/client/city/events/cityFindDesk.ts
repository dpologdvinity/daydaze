// Bridge store between the city scene and the HUD for permanent city finds
// (collectibles). The scene writes `near` and `take`; `useCityFinds.ts` (owned
// by App, which holds the save) writes `found` and `collect`;
// `CityFindAction.tsx` reads `near` and `take`.
import type { Vec2 } from "../../../game/core/walk.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const cityFindDesk = createStore<{
  /** Ids of finds already saved (mirrors `save.finds`). */
  found: readonly string[];
  /** Id of the find within reach right now, or null. */
  near: string | null;
  /** Commits a pickup at a world position (set by `useCityFinds`). */
  collect: ((id: string, position: Vec2) => void) | null;
  /** Picks up the nearby find (set by the scene while `near` is set). */
  take: (() => void) | null;
}>({ found: [], near: null, collect: null, take: null });
