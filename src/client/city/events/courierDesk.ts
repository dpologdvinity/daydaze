// The city scene and wanted loop read the active saved contract through this
// bridge. Vehicle impacts are forwarded to the save owner.
import type { CourierRun } from "../../../game/city/events/courier.ts";
import { createStore } from "../../rooms/shared/store.ts";

export const courierDesk = createStore<{ run: CourierRun | null }>({
  run: null,
});
export const courierImpact: { report: ((damage: number) => void) | null } = {
  report: null,
};
