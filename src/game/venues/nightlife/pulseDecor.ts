// Pulse's Meshy decor: where the Ion Ribbon DJ booth, the Citrus Voltage entry
// portal and the Cherry Circuit light crown stand, and the portal's two
// footings as walk blockers. The room's measurements are in
// client/rooms/nightlife/pulse/layout.ts; this module repeats only the numbers the
// walker needs, so rooms.ts can import it without three.js.
import type { Vec2 } from "../../core/walk.ts";

/** Where each model stands: `at` is [x, z] on the floor, `y` its pivot's height. */
export const PULSE_DECOR: {
  booth: { at: Vec2; y: number };
  portal: { at: Vec2; y: number; scale: number };
  crown: { at: Vec2; y: number };
} = {
  // Centered behind the booth's old counter front (z = -5.3), so the desk
  // reads as the same place, a little deeper.
  booth: { at: [0, -5.8], y: 0 },
  // Framing the street door, scaled so its 1.1 m floor opening stays a doorway
  // and not a wall across the room (the model is 4 m wide and 3.5 m tall).
  portal: { at: [0, 4.9], y: 0, scale: 0.85 },
  // Hangs from the truss (y = 4.2) over the dance floor's middle; its pivot is
  // the top of the hanging rods.
  crown: { at: [0, 1.2], y: 4.2 },
};

/** One footing of the portal, as its convex hull at the floor (model x, z, mirrored for the left foot). */
const FOOT: readonly Vec2[] = [
  [0.66, -0.6],
  [1.8, -0.63],
  [2.0, 0.3],
  [1.78, 0.62],
  [0.9, 0.63],
  [0.7, -0.2],
];

// The portal's center and scale, unpacked for the footing math below.
const [px, pz] = PULSE_DECOR.portal.at;
const k = PULSE_DECOR.portal.scale;

/** The portal's footings. The arch between them (1.1 m of floor) stays open.
 * The left footing is the right one mirrored in x, with its vertex order
 * reversed so both polygons keep the same winding. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  FOOT.map(([x, z]): Vec2 => [px + x * k, pz + z * k]),
  FOOT.map(([x, z]): Vec2 => [px - x * k, pz + z * k]).reverse(),
];
