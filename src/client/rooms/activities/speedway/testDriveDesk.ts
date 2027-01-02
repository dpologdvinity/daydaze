// Shared selection for a dealership visitor or a walk-up Speedway visitor.
// The trial never modifies the owned garage or the active city car.
import { createStore } from "../../shared/store.ts";
import { ROAD_CARS } from "../../../../game/driving/roster.ts";
import { driving } from "../../../world/driving.ts";

export const testDriveDesk = createStore({
  id: ROAD_CARS[0].id,
  loaner: false,
});

/** Only an existing road model can become the practice loaner. */
export function selectTestDrive(id: string): boolean {
  if (!ROAD_CARS.some((car) => car.id === id)) return false;
  testDriveDesk.set({ id });
  return true;
}

/** Request a trial at the Speedway (the scene validates the model again). */
export function requestTestDrive(): void {
  driving.request = "test-drive";
  prepareTestDriveLoaner();
}

/** When the track accepts the request, guarantee the model is mounted even
 * if the controls fired before the scene first appeared. */
export function prepareTestDriveLoaner(): void {
  if (!testDriveDesk.get().loaner) testDriveDesk.set({ loaner: true });
}

/** StrictMode and a suspended scene can clean up before the first frame. A
 * pending request retained by the track must keep its model selection too. */
export function clearTestDriveOnUnmount(framed: boolean): void {
  if (framed || driving.request !== "test-drive")
    testDriveDesk.set({ loaner: false });
}
