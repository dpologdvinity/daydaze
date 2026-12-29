// The Amusement Park's Meshy decor: where each model stands, the size it is
// fitted to, and the solid footprint it adds to the walk area. A model and its
// blocker come from the same numbers, so they cannot drift apart. Sizes are the
// measured bounding boxes of the GLBs in public/models/meshy/<venue>/ (meters);
// `at` is the model's center on the floor (x, z). Pure data: no React, no three.
import type { Vec2 } from "../../core/walk.ts";
import { BOOTH_AT, BOOTH_DEPTH, BOOTH_WIDTH } from "../../avatar/photoBooth.ts";

/** A model's fitted size in meters (the Prop helper's width x depth x height). */
export type DecorSize = {
  readonly width: number;
  readonly depth: number;
  readonly height: number;
};

/** An axis-aligned footprint as a four-corner polygon. */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** A square footprint `side` meters across around `at`. */
function square([x, z]: Vec2, side: number): Vec2[] {
  return box(x - side / 2, z - side / 2, x + side / 2, z + side / 2);
}

// --- The Starlight coaster ------------------------------------------------

/** The station roof over the Starlight's boarding straight: a flat deck on four
 * posts above the track, with the roof crest standing on its front edge. The
 * track runs along +x through it at z -37; the posts stand clear of the cars
 * (1.3 m either side of the line), the front pair just outside the coaster's
 * blocker at z -36.2, so they carry their own small blockers. */
const STATION_POSTS: readonly Vec2[] = [
  [-5.7, -35.7],
  [0.8, -35.7],
  [-5.7, -38.3],
  [0.8, -38.3],
];
export const STARLIGHT_STATION = {
  /** The deck's extent (x0..x1, z0..z1), its underside height `under` above
   * the ground, and its `thick`ness (meters). */
  roof: { x0: -5.9, x1: 1, z0: -38.7, z1: -35.4, under: 3.6, thick: 0.25 },
  /** The four posts' centers and the side of their square. */
  posts: STATION_POSTS,
  postSide: 0.3,
} as const;

/** The roof crest: a flat emblem, 4 m wide, standing on the roof's top face
 * (its bottom at `y`), turned to face the approach from the arch (+z). */
const CREST_AT: Vec2 = [-2.45, -36];
export const STARLIGHT_CREST = {
  model: "starlight-coaster-roof-crest",
  at: CREST_AT,
  y: STARLIGHT_STATION.roof.under + STARLIGHT_STATION.roof.thick,
  yaw: 0,
  size: { width: 4, depth: 0.353, height: 3.636 } satisfies DecorSize,
} as const;

/** The queue portal: a walk-through arch the queue passes under on its way to the
 * boarding ring at (-3, -34). Two legs, each a flared base 0.87 m wide and
 * 0.64 m deep, with a 1.76 m opening between them (measured from the GLB). */
/** Center of the portal on the floor (room-local meters). */
const PORTAL_AT: Vec2 = [-1.4, -31.8];
export const STARLIGHT_PORTAL = {
  model: "starlight-coaster-queue-portal",
  at: PORTAL_AT,
  yaw: 0,
  size: { width: 3.5, depth: 0.634, height: 4.419 } satisfies DecorSize,
  /** Distance from the center to the opening's edge, and to the legs' outer edge. */
  opening: 0.88,
  outer: 1.75,
} as const;

/** The portal's two legs as footprints, where the model's bases stand. */
function portalLegs(): Vec2[][] {
  const { at, opening, outer, size } = STARLIGHT_PORTAL;
  const half = size.depth / 2;
  return [-1, 1].map((side) =>
    box(
      at[0] + Math.min(side * opening, side * outer),
      at[1] - half,
      at[0] + Math.max(side * opening, side * outer),
      at[1] + half,
    ),
  );
}

// --- The midway -----------------------------------------------------------

/** Center of the Mango Ube Comet cart (room-local meters). */
const CART_AT: Vec2 = [-10.9, -2];
/** The Mango Ube Comet cart: a 2 x 0.95 m cabinet on wheels, 1.97 m to the top
 * of its topper, standing in the west line of booths (x -11.5) beyond the
 * midway's edge, in the 2.6 m gap between RING TOSS and STEP RIGHT UP on the
 * fairground's blacktop, its counter turned to the midway like the booths (yaw
 * pi/2, so its length runs along z). */
export const MIDWAY_CART = {
  model: "fairground-mango-comet-cart",
  at: CART_AT,
  yaw: Math.PI / 2,
  size: { width: 2, depth: 0.95, height: 1.966 } satisfies DecorSize,
} as const;

/** The cart's footprint: its length lies along z once turned a quarter. */
function cartFootprint(): Vec2[] {
  const { at, size } = MIDWAY_CART;
  return box(
    at[0] - size.depth / 2,
    at[1] - size.width / 2,
    at[0] + size.depth / 2,
    at[1] + size.width / 2,
  );
}

// --- Kiddie Land ----------------------------------------------------------

/** Center of the Sherbet Signal (room-local meters). */
const SIGNAL_AT: Vec2 = [29.45, -18.6];
/** The Sherbet Signal: a coral sun on a mint post over a low stone footing, 0.565
 * x 0.505 m at its widest and 1.8 m tall, shown at 1.4x so it reads across the
 * lot. It stands beside the way south to the toy train's station (the lane
 * between the Haunted House's east wall at x 29 and the track's oval), facing
 * the walkers who come down it. The footing, 0.52 m across, is the solid part. */
export const KIDDIE_SIGNAL = {
  model: "kiddie-land-star-signal",
  at: SIGNAL_AT,
  yaw: 0,
  scale: 1.4,
  size: {
    width: 0.565 * 1.4,
    depth: 0.505 * 1.4,
    height: 1.8 * 1.4,
  } satisfies DecorSize,
  /** The footing's half width and half depth after scaling. */
  footing: { half: 0.26 * 1.4, halfDepth: 0.253 * 1.4 },
} as const;

// --- The Starship ---------------------------------------------------------

/** Center of the Starship sculpture's plinth, and the scale its model is shown at. */
const SCULPTURE_AT: Vec2 = [-17.35, -47.6];
const SCULPTURE_SCALE = 0.8;
/** The Starship Apricot marquee sculpture: a rocket looping a plum planet, 3 x
 * 2.32 m at its base and 2.75 m tall, shown at 0.8x on a low lit plinth. It
 * stands on the fixed side of the ride, in the pocket east of the rotor
 * (x -19.1 to -15.5) just south of the lane that runs to the boarding ring, so
 * riders walking in see it ahead; the rotor, its stair and the ring stay clear. */
export const STARSHIP_SCULPTURE = {
  model: "starship-ride-marquee-sculpture",
  at: SCULPTURE_AT,
  yaw: 0,
  /** The plinth under it (its top is where the model's base stands). */
  plinth: { width: 2.5, depth: 1.9, height: 0.3 },
  size: {
    width: 3 * SCULPTURE_SCALE,
    depth: 2.321 * SCULPTURE_SCALE,
    height: 2.75 * SCULPTURE_SCALE,
  } satisfies DecorSize,
} as const;

/** The plinth is the sculpture's solid footprint. */
function sculptureFootprint(): Vec2[] {
  const { at, plinth } = STARSHIP_SCULPTURE;
  return box(
    at[0] - plinth.width / 2,
    at[1] - plinth.depth / 2,
    at[0] + plinth.width / 2,
    at[1] + plinth.depth / 2,
  );
}

/** Everything the decor adds to the park's blockers (rooms.ts spreads it in). */
export const PARK_DECOR_BLOCKERS: readonly (readonly Vec2[])[] = [
  ...STARLIGHT_STATION.posts.map((at) =>
    square(at, STARLIGHT_STATION.postSide),
  ),
  ...portalLegs(),
  cartFootprint(),
  sculptureFootprint(),
  // The photo booth is turned 90 degrees toward the midway.
  box(
    BOOTH_AT[0] - BOOTH_DEPTH / 2,
    BOOTH_AT[1] - BOOTH_WIDTH / 2,
    BOOTH_AT[0] + BOOTH_DEPTH / 2,
    BOOTH_AT[1] + BOOTH_WIDTH / 2,
  ),
  box(
    KIDDIE_SIGNAL.at[0] - KIDDIE_SIGNAL.footing.half,
    KIDDIE_SIGNAL.at[1] - KIDDIE_SIGNAL.footing.halfDepth,
    KIDDIE_SIGNAL.at[0] + KIDDIE_SIGNAL.footing.half,
    KIDDIE_SIGNAL.at[1] + KIDDIE_SIGNAL.footing.halfDepth,
  ),
];
