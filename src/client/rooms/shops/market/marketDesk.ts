// Shared UI state between Skyline Supply's 3D scene (../Market.tsx) and the
// lazy-loaded produce sell sheet (./ProduceSellPanel.tsx), keeping the scene
// chunk free of React UI kit imports.

import { createStore } from "../../shared/store.ts";

/** Whether the Skyline Supply produce sell sheet is open. */
export const marketSellDesk = createStore<{ open: boolean }>({ open: false });
