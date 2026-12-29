// City street-food stops, menus and walk-up rules. No renderer or wallet side effects.
// World coordinates are meters (x east, z south); prices are coins.
import { serviceOpen } from "../crowd/schedules.ts";
import { streetLoop, type StreetPose } from "../traffic/streetLoop.ts";
import type { Vec2 } from "../../core/walk.ts";
import { isCoins, spend } from "../../economy/wallet.ts";

/** The ice-cream truck's two stops: `at` is the sidewalk spot, `road` where
 * it halts, `yaw` its heading there (traffic convention: 0 faces +x east, PI
 * faces west). */
export const ICE_CREAM_STOPS = [
  {
    name: "Park Avenue",
    at: [254, -264] as const,
    road: [254, -260.5] as const,
    yaw: Math.PI,
  },
  {
    name: "Beach boardwalk",
    at: [24, 265] as const,
    road: [24, 260.7] as const,
    yaw: 0,
  },
];
/** The truck's loop: from Park Avenue west to x -67.7, south to the shore
 * road and east to the boardwalk stop, then on east to x 323 and back north
 * to Park Avenue; 30 s dwell at each stop, 8 m/s between. */
export const ICE_CREAM_ROUTE = streetLoop(
  ICE_CREAM_STOPS,
  [
    [
      [-67.7, -260.5],
      [-67.7, 260.7],
    ],
    [
      [323, 260.7],
      [323, -260.5],
    ],
  ],
  30,
  8,
);
/** What each vendor sells: item id, display name and price in coins. */
export const FOOD_MENUS = {
  "ice-cream": [
    { id: "vanilla", name: "Vanilla cone", price: 5 },
    { id: "strawberry", name: "Strawberry swirl", price: 6 },
    { id: "mango", name: "Mango ice pop", price: 4 },
  ],
  "hot-dog": [
    { id: "classic", name: "Classic hot dog", price: 6 },
    { id: "veggie", name: "Veggie dog", price: 6 },
  ],
  pretzel: [
    { id: "salted", name: "Salted pretzel", price: 4 },
    { id: "cinnamon", name: "Cinnamon pretzel", price: 5 },
  ],
  halal: [
    { id: "chicken", name: "Chicken and rice", price: 9 },
    { id: "falafel", name: "Falafel and rice", price: 8 },
  ],
  churro: [
    { id: "sugar", name: "Cinnamon churro", price: 4 },
    { id: "chocolate", name: "Chocolate churro", price: 5 },
  ],
} as const;
/** A kind of vendor: the ice-cream truck or one of the carts. */
export type FoodKind = keyof typeof FOOD_MENUS;
/** Display name of each vendor. */
export const FOOD_NAMES: Record<FoodKind, string> = {
  "ice-cream": "Ice-cream truck",
  "hot-dog": "Hot dogs",
  pretzel: "Pretzels",
  halal: "Halal cart",
  churro: "Churros",
};
/** The fixed carts: `at` is the cart's middle, `service` the spot in front
 * of it where customers stand (both [x, z]), `color` its paint. */
export const FOOD_CARTS: readonly {
  kind: Exclude<FoodKind, "ice-cream">;
  at: Vec2;
  service: Vec2;
  color: string;
}[] = [
  { kind: "hot-dog", at: [-18, 13], service: [-18, 15.6], color: "#eab895" },
  { kind: "halal", at: [20, 13], service: [20, 15.6], color: "#b8d8bd" },
  {
    kind: "pretzel",
    at: [246, -270],
    service: [246, -267.4],
    color: "#edcda2",
  },
  { kind: "churro", at: [262, -270], service: [262, -267.4], color: "#e8b6c9" },
];
/** Meters within which a vendor is drawn, a vendor figure is present, and a
 * cart's customer can order. */
export const FOOD_DRAW_RANGE = 42;
export const VENDOR_RANGE = 12;
export const FOOD_ORDER_RANGE = 4;
/** Whether a walking player at `at` can order from `kind` now: the vendor is
 * open (`day` is the weekday, `hour` the city hour), and she is within
 * FOOD_ORDER_RANGE of a cart's service spot, or within 6 m of the ice-cream
 * truck while it is stopped at a stop. */
export function canOrderFood(
  kind: FoodKind,
  at: Vec2,
  truck: StreetPose,
  walking: boolean,
  day = 0,
  hour = 12,
): boolean {
  if (!walking || !serviceOpen(kind, day, hour)) return false;
  if (kind === "ice-cream")
    return truck.stop >= 0 && Math.hypot(at[0] - truck.x, at[1] - truck.z) <= 6;
  const cart = FOOD_CARTS.find((c) => c.kind === kind);
  return (
    !!cart &&
    Math.hypot(at[0] - cart.service[0], at[1] - cart.service[1]) <=
      FOOD_ORDER_RANGE
  );
}
/** Coins left after buying item `itemId` from `kind`, or null for bad coins,
 * an unknown item or not enough coins. */
export function buyStreetFood(
  coins: number,
  kind: FoodKind,
  itemId: string,
): number | null {
  if (!isCoins(coins)) return null;
  const item = FOOD_MENUS[kind].find((i) => i.id === itemId);
  return item ? spend(coins, item.price) : null;
}

/** Cart bodies are solid; the open service side stays walkable. */
export const FOOD_BLOCKERS: readonly (readonly Vec2[])[] = FOOD_CARTS.map(
  ({ at: [x, z] }) => [
    [x - 1.2, z - 1],
    [x + 1.2, z - 1],
    [x + 1.2, z + 1],
    [x - 1.2, z + 1],
  ],
);

/** Bit per cart (bit i is FOOD_CARTS[i]): every open cart within VENDOR_RANGE
 * of `at` has its vendor present, including adjacent carts. */
export function visibleFoodVendors(at: Vec2, day = 0, hour = 12): number {
  let mask = 0;
  for (let i = 0; i < FOOD_CARTS.length; i++) {
    const cart = FOOD_CARTS[i];
    if (
      serviceOpen(cart.kind, day, hour) &&
      Math.hypot(cart.at[0] - at[0], cart.at[1] - at[1]) < VENDOR_RANGE
    )
      mask |= 1 << i;
  }
  return mask;
}
