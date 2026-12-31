// Pure rule for which drive request the Speedway scene acts on, part of
// `activities/speedway`. Kept out of Speedway.tsx so it is unit-tested.
import type { DriveRequest } from "../../../world/driving.ts";

/**
 * The request to act on this frame. An armed pink-slip stake (`stakeArmed`)
 * whose race has not started (`raceStarted` false) turns any pending request
 * into "race-pink-slip", except "leave": leaving must always be honored (the
 * scene's unmount cleanup settles the stake). No request stays null.
 */
export function resolveDriveRequest(
  request: DriveRequest | null,
  stakeArmed: boolean,
  raceStarted: boolean,
): DriveRequest | null {
  if (request === null || request === "leave") return request;
  return stakeArmed && !raceStarted ? "race-pink-slip" : request;
}
