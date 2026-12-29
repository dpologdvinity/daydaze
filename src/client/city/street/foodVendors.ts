// Shared walk-up counter state between the street-food scene (StreetFood.tsx,
// which writes it) and the menu panel (FoodVendorPanel.tsx, which reads it),
// plus live checks that protect a purchase after the player walks away or the
// ice-cream truck drives off.
import { createStore } from "../../rooms/shared/store.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { cityHour } from "../weather/daylight.ts";
import { driving } from "../../world/driving.ts";
import {
  ICE_CREAM_ROUTE,
  canOrderFood,
  type FoodKind,
} from "../../../game/city/street/vendors.ts";
/** What the player can order from right now. */
export const foodVendors = createStore<{
  /** The cart or truck within ordering reach, or null. */
  near: FoodKind | null;
  /** Bit mask (one bit per `FOOD_CARTS` index) of carts in range and open this hour. */
  vendors: number;
  /** Same mask but in range regardless of opening hours (computed as if at noon), so closed carts can still show a sign. */
  nearby: number;
  /** The ice-cream truck's current stop index, or -1 while driving. */
  stop: number;
}>({
  near: null,
  vendors: 0,
  nearby: 0,
  stop: -1,
});
/** Live motion state the scene shares with the click-time check (not reactive). */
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
/** Whether the player is on foot and free to buy (not seated, leaving or in a car). */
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
/** Re-checks at this instant that `kind`'s counter is open and in reach (the truck's pose is recomputed from its route clock). */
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
