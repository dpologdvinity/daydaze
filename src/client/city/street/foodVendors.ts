// Shared walk-up counter state; live checks protect purchases after leaving a stop.
import { createStore } from "../../rooms/shared/store.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { cityHour } from "../weather/daylight.ts";
import { driving } from "../../world/driving.ts";
import {
  ICE_CREAM_ROUTE,
  canOrderFood,
  type FoodKind,
} from "../../../game/city/street/vendors.ts";
export const foodVendors = createStore<{
  near: FoodKind | null;
  vendors: number;
  nearby: number;
  stop: number;
}>({
  near: null,
  vendors: 0,
  nearby: 0,
  stop: -1,
});
export const foodMotion: {
  player: Player | null;
  origin: number | null;
  active: boolean;
  pose: { x: number; z: number; yaw: number; stop: number; next: number };
} = {
  player: null,
  origin: null,
  active: false,
  pose: { x: 0, z: 0, yaw: 0, stop: -1, next: 0 },
};
export function walkingForFood(): boolean {
  const player = foodMotion.player;
  return (
    !!player &&
    !player.seat &&
    !player.walk.leaving &&
    !driving.session &&
    !driving.passenger
  );
}
export function foodCounterOpen(kind: FoodKind): boolean {
  const player = foodMotion.player;
  if (!player || foodMotion.origin === null) return false;
  ICE_CREAM_ROUTE.at(
    performance.now() / 1000 - foodMotion.origin,
    foodMotion.pose,
  );
  return canOrderFood(
    kind,
    [player.pos.x, player.pos.z],
    foodMotion.pose,
    walkingForFood(),
    0,
    cityHour(),
  );
}
