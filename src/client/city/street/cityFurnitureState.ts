// Lightweight city streaming state shared by street furniture and local event layers.
import type { FurnitureSpot } from "../../../game/city/street/furniture.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const cityFurniture = createStore<{
  spots: readonly FurnitureSpot[];
  at: readonly [number, number];
  /** The camera is pulled out to the overview: small props near the player are not drawn. */
  overview: boolean;
}>({ spots: [], at: [0, 0], overview: false });
