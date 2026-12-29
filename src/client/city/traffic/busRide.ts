// Bus scene/HUD bridge; requests are validated against the live route pose.
import { createStore } from "../../rooms/shared/store.ts";
import type { BusPose } from "../../../game/city/traffic/transit.ts";
/**
 * Per-frame bus state shared between the 3D scene (CityTransit) and the HUD:
 * whether you ride, seconds on board, the live route pose, and a pending
 * board/leave request the scene validates against that pose.
 */
export const busMotion: {
  active: boolean;
  seconds: number;
  pose: BusPose;
  request: "board" | "leave" | null;
} = {
  active: false,
  seconds: 0,
  pose: { x: 0, z: 0, yaw: 0, stop: -1, next: 0 },
  request: null,
};
/**
 * HUD-facing bus state: riding flag, the stop index you stand near (-1 none),
 * the stop you are at or heading to, and the seconds until the next bus.
 */
export const busRide = createStore({
  riding: false,
  near: -1,
  stop: -1,
  next: 0,
  eta: 0,
});
