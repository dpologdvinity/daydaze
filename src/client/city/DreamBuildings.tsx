// The dream city's authored architecture spots, shared with the facade and
// prop layers. The real facades (RealBuildings.tsx) draw every building now;
// this store keeps the plan's dream spots, updated with the city plan after
// movement or a camera-detail change.
import type { DreamSpot } from "../../game/city/dream.ts";
import { createStore } from "../rooms/shared/store.ts";

/** Updated with the city plan, after movement or a camera-detail change. */
export const cityDream = createStore<{ spots: readonly DreamSpot[] }>({
  spots: [],
});
