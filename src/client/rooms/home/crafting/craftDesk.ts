// The workbench panel reads the pantry and saves completed craft runs via App.
import type { CraftRun } from "../../../../game/hobbies/crafting.ts";
import type { SaveV1 } from "../../../../game/save.ts";
import { createStore } from "../../shared/store.ts";

export const craftDesk = createStore<{
  save: SaveV1 | null;
  commit: ((run: CraftRun) => void) | null;
}>({ save: null, commit: null });
