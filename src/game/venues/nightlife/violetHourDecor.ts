// The Violet Hour's Meshy vitrine (Dark Iris): where it stands against the
// east wall by the entry, and its footprint as a walk blocker. The room's own
// measurements are in client/rooms/nightlife/violethour/layout.ts (walls at x = ±6); this
// module repeats only what the walker needs, so rooms.ts can import it without
// three.js.
import type { Vec2 } from "../../core/walk.ts";

/**
 * The vitrine's middle on the floor and its yaw: the model is 1 m wide, 0.6 m
 * deep and 2.4 m tall with its glass doors on +z, turned to face the room
 * (-x). It stands in the empty bay between the pilasters at z = 3 and z = 5,
 * clear of the plant at z = 5 and the sconces on the pilasters.
 */
export const VITRINE: { at: Vec2; yaw: number; width: number; depth: number } =
  {
    at: [5.6, 4],
    yaw: -Math.PI / 2,
    width: 1,
    depth: 0.6,
  };

/** The vitrine's footprint: its depth runs along x after the turn. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  [
    [VITRINE.at[0] - VITRINE.depth / 2, VITRINE.at[1] - VITRINE.width / 2],
    [VITRINE.at[0] + VITRINE.depth / 2, VITRINE.at[1] - VITRINE.width / 2],
    [VITRINE.at[0] + VITRINE.depth / 2, VITRINE.at[1] + VITRINE.width / 2],
    [VITRINE.at[0] - VITRINE.depth / 2, VITRINE.at[1] + VITRINE.width / 2],
  ],
];
