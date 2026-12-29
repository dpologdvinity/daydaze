// The picnic blankets in front of the park's band shell and the seats on
// them. Kept apart from bandShell.ts so seats.ts (on the first load) doesn't
// pull in the band's tunes and, through them, the whole karaoke songbook.
import type { Vec2 } from "../../core/walk.ts";
import { AUDIENCE, BLANKETS } from "../park/park.ts";
import { vec2 } from "../../core/typed.ts";

/** Blankets in front of the stage, strictly inside the audience box (the
 * park's others are elsewhere); each is a world [x, z] in meters. */
export const STAGE_BLANKETS: readonly Vec2[] = BLANKETS.filter(
  ([x, z]) =>
    x > AUDIENCE.x0 && x < AUDIENCE.x1 && z > AUDIENCE.z0 && z < AUDIENCE.z1,
);

/** A seat on a blanket: you sit on the grass, facing the stage. */
export type BlanketSeat = { id: string; at: Vec2 };

/** Seats are free spots on the blankets the crowd leaves, one per blanket
 * beside the two seated there (the middle, nudged 0.1 m south); ids are
 * `park-blanket-<index into STAGE_BLANKETS>`. */
export const BLANKET_SEATS: readonly BlanketSeat[] = STAGE_BLANKETS.map(
  ([x, z], i) => ({
    id: `park-blanket-${i}`,
    at: vec2(x, z + 0.1),
  }),
);
