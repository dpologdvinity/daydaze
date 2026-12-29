// Bridge between the save owner (App) and the city scene: the active courier
// contract (`run`) for the scene and the wanted loop, and a callback slot
// (`courierImpact.report`) that forwards vehicle impacts back to the save owner.
import type { CourierRun } from "../../../game/city/events/courier.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const courierDesk = createStore<{ run: CourierRun | null }>({
  run: null,
});
/** Set by the save owner; called with vehicle damage while a run is active. */
export const courierImpact: { report: ((damage: number) => void) | null } = {
  report: null,
};
