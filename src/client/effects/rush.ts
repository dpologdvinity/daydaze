// Live mutable chemical rush state shared between DrunkState (writer) and
// DrunkPost, CameraRig, PlayerCar, and Traffic (readers). Plain object so
// frame loops never allocate.

import { NO_RUSH, type RushState } from "../../game/effects/rush.ts";

/** This frame's chemical rush state, rewritten by DrunkState each frame. */
export const liveRush: RushState = { ...NO_RUSH };

/** Resets `liveRush` back to sober neutral defaults. */
export function resetLiveRush(): void {
  Object.assign(liveRush, NO_RUSH);
}
