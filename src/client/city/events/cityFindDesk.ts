// The city scene supplies the nearby discovery and App owns permanent saves.
import type { Vec2 } from "../../../game/core/walk.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const cityFindDesk = createStore<{
  found: readonly string[];
  near: string | null;
  collect: ((id: string, position: Vec2) => void) | null;
  take: (() => void) | null;
}>({ found: [], near: null, collect: null, take: null });
