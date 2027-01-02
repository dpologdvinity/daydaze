// Bridge the physical city markers and the accessible clue journal. The
// scene owns interaction reach and the save hook owns persistent records.
import type { Vec2 } from "../../../game/core/walk.ts";
import type {
  LegendId,
  LegendTime,
} from "../../../game/hobbies/urbanLegends.ts";
import { createStore } from "../../rooms/shared/store.ts";

export type LegendOutcome = "recorded" | "miss" | "unavailable";
export const urbanLegendDesk = createStore<{
  near: LegendId | null;
  landmark: LegendId | null;
  take: ((id: LegendId) => LegendOutcome) | null;
  inspect: ((id: LegendId, position: Vec2, time: LegendTime) => boolean) | null;
}>({ near: null, landmark: null, take: null, inspect: null });
