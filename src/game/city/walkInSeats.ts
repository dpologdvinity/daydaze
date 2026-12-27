// The walk-in venues' seats in the city (#669): each room's own seats
// (seats.ts), moved by its placement (walkIns.ts) so tapping a chair inside
// a storefront sits her on it without leaving the city. Kept apart from
// walkIns.ts because seats.ts reaches layout.ts through rooms.ts.
import { seatsIn, type Seat } from "../world/seats.ts";
import { WALK_INS, cityPoint } from "./walkIns.ts";

/** Every walk-in venue's seats in city meters, ids prefixed `city-`. */
export const WALK_IN_SEATS: readonly Seat[] = WALK_INS.flatMap((w) =>
  seatsIn(w.venue).map((s) => ({
    ...s,
    id: `city-${s.id}`,
    at: cityPoint(w.floor, s.at),
    approach: cityPoint(w.floor, s.approach),
    yaw: s.yaw + w.floor.yaw,
  })),
);
