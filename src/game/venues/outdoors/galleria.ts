// The Starlight Galleria: a big shopping mall on Beachside's Shore
// Boulevard. One great hall under a glass roof: five stores along the north
// wall (four of them sell, through shop.ts), the cinema on the west wall,
// the food court on the east, a fountain in the atrium with benches round
// it, kiosk carts, and escalators up to the balcony. One layout, shared by
// the room's floor and blockers (rooms.ts), its seats and the client.
import type { ShopId } from "../../economy/shop.ts";
import type { Vec2 } from "../../core/walk.ts";
import { archLegs, fitArch } from "../../city/street/meshyArch.ts";
import { vec2 } from "../../core/typed.ts";

/** The room's walkable extent in room-local meters (x east, z south). */
export const FLOOR_BOUNDS = { x0: -14, x1: 14, z0: -9.4, z1: 9.6 } as const;
/** The north wall's z: store fronts and doorways line up on it. */
export const NORTH_Z = -10;

/** One store on the north wall. */
export type Store = {
  id: string;
  name: string;
  /** The store's center along the north wall. */
  x: number;
  /** Its sign color (hex). */
  color: string;
  /** Which shop.ts store it sells from, if it sells. */
  shop: ShopId | null;
};

/** The five stores, west to east. */
export const STORES: readonly Store[] = [
  {
    id: "glitterbox",
    name: "Glitterbox",
    x: -11,
    color: "#ff4fb3",
    shop: "boutique",
  },
  {
    id: "gloss-glow",
    name: "Gloss & Glow",
    x: -5.5,
    color: "#ffd1f0",
    shop: "beauty",
  },
  {
    id: "curl-chrome",
    name: "Curl & Chrome",
    x: 0,
    color: "#4fe3ff",
    shop: "salon",
  },
  {
    id: "platform-palace",
    name: "Platform Palace",
    x: 5.5,
    color: "#ffd84f",
    shop: "shoes",
  },
  { id: "track-99", name: "Track 99", x: 11, color: "#b06bff", shop: null },
];
/** Each store's width along the north wall (meters). */
export const STORE_WIDTH = 5;
/** Where each store's clerk stands, in its doorway. */
export const clerkSpot = (store: Store): Vec2 => [store.x, NORTH_Z + 0.9];

/** The shoppers' walking ellipse: center (x, z) and radii (meters). */
const SHOPPER_STROLL = { x: 2, z: 2.6, rx: 5, rz: 3.2 } as const;
/** Seconds a shopper pauses to browse at the start of each lap. */
const BROWSING_SECONDS = 5;
/** Angle (radians) a walking shopper gains per second. */
const STROLL_RATE = 0.22;
/** Seconds for one lap: a full circle at STROLL_RATE plus the browsing pause. */
const SHOPPER_LAP = (2 * Math.PI) / STROLL_RATE + BROWSING_SECONDS;

/** A shopper's pose written by `shopperAt`: position, yaw and speed (m/s). */
type ShopperPose = { x: number; z: number; yaw: number; speed: number };

/** Writes shopper `shopper`'s (0 or 1) pose at `time` seconds into `out`.
 * Two shoppers share a route with a half-lap of separation even when one
 * pauses. While browsing, a shopper faces the north wall (Curl & Chrome's
 * storefront); walking, it faces its direction of travel. Allocates nothing. */
export function shopperAt(
  shopper: number,
  time: number,
  out: ShopperPose,
): void {
  const phase = (time + (shopper * SHOPPER_LAP) / 2) % SHOPPER_LAP;
  const walking = phase >= BROWSING_SECONDS;
  const angle = Math.PI + Math.max(0, phase - BROWSING_SECONDS) * STROLL_RATE;
  const { x, z, rx, rz } = SHOPPER_STROLL;
  out.x = x + Math.sin(angle) * rx;
  out.z = z + Math.cos(angle) * rz;
  const dx = Math.cos(angle) * rx;
  const dz = -Math.sin(angle) * rz;
  out.yaw = walking ? Math.atan2(dx, dz) : Math.atan2(-out.x, NORTH_Z - out.z);
  out.speed = walking ? Math.hypot(dx, dz) * STROLL_RATE : 0;
}

/** The atrium fountain off the main walk, and backless benches on its
 * south side, facing it. */
export const FOUNTAIN: Vec2 = [-7.5, 0.5];
/** The fountain's radius in meters (its blocker is an 8-sided polygon). */
export const FOUNTAIN_R = 2;
export const ATRIUM_BENCHES: readonly Vec2[] = [
  [-9.3, 4.2],
  [-5.7, 4.2],
];

/** The food court on the east side: branches of city food venues (by
 * venues.ts id) on the wall, tables in front. */
export const STALL_X = 13.2;
/** Each stall's city venue id, z along the east wall and sign color. */
export const STALLS: readonly { venue: string; z: number; color: string }[] = [
  { venue: "glaze-lab-donuts", z: -5.5, color: "#ffb02e" },
  { venue: "juice-jam-bar", z: -1.5, color: "#7dff6b" },
  { venue: "slice-window-thirteen", z: 2.5, color: "#ff5c5c" },
];
/** Food court tables; each has a seat either side in x. */
export const TABLES: readonly Vec2[] = [
  [8.4, -1.4],
  [8.4, 2.2],
  [8.4, 5.8],
];
/** Two seats per table, facing it. */
export const TABLE_SEATS: readonly { at: Vec2; facing: Vec2 }[] =
  TABLES.flatMap(([x, z]) =>
    [-0.75, 0.75].map((dx) => ({
      at: vec2(x + dx, z),
      facing: vec2(x, z),
    })),
  );
/** Indices into TABLE_SEATS that NPC diners already occupy, kept from the player. */
export const DINER_SEATS: readonly number[] = [1, 4];

/** The cinema's doors and box office on the west wall, south end. */
export const CINEMA = { z0: 1.5, z1: 8 } as const;
/** Escalators up the west wall to the balcony over the stores. */
export const ESCALATORS = { x0: -13.6, x1: -11.6, z0: -7.5, z1: -2.5 } as const;
/** Kiosk carts, off the walks between the doors and the stores. */
export const KIOSKS: readonly Vec2[] = [
  [11.6, 7.2],
  [-12.6, -0.8],
];

/** Stainless trash cans against the east and west walls. */
export const TRASH_CANS: readonly Vec2[] = [
  [13.6, 4.4],
  [-13.4, 0.9],
];
/** The seating island in the middle of the concourse: a planter with a bench
 * on each long side, two to a side. */
export const SEATING_ISLAND = { x0: 1, x1: 3.2, z0: -5.5, z1: -3.5 } as const;
/** The yellow "wet floor" sign left by the fountain. */
export const WET_FLOOR: Vec2 = [-7.5, 3.5];

/** The Meshy runway arch (public/models/meshy/starlight-galleria/) standing
 * in the concourse's north-east atrium, its open front to the south, and the
 * two halo pedestals at the front corners of that presentation area. `fit` is
 * the shipped model (6 x 1.842 x 5.304 m, legs 1.31 to 3 m either side of
 * the middle, 0.92 m to the front and back) scaled to `width`; the legs'
 * footprints below are the same numbers, so the model and its blockers
 * cannot drift apart. The shoppers' ellipse (galleria/Npcs.tsx) and the
 * seating island stay clear of it. */
const ARCH = fitArch(
  { width: 6, depth: 1.842, height: 5.304, gap: 1.31 },
  { width: 5 },
);
/** Center of the arch's base (room-local meters). */
const ARCH_AT = vec2(8, -4.6);
export const RUNWAY_ARCH = {
  at: ARCH_AT,
  fit: ARCH.fit,
  /** The clear walk-through between the legs. */
  opening: ARCH.opening,
  /** The legs' footprints: blockers, and the stand-in if the model fails. */
  legs: archLegs(ARCH_AT, ARCH),
} as const;
// The pedestals' shipped size (meters), scaled to 1.15 m tall.
const PEDESTAL_SHIPPED = { width: 0.701, depth: 0.577, height: 1.4 };
const PEDESTAL_SCALE = 1.15 / PEDESTAL_SHIPPED.height;
const PEDESTAL_AT = [vec2(6, -3.1), vec2(10, -3.1)];
const PEDESTAL_FIT = {
  width: PEDESTAL_SHIPPED.width * PEDESTAL_SCALE,
  depth: PEDESTAL_SHIPPED.depth * PEDESTAL_SCALE,
  height: PEDESTAL_SHIPPED.height * PEDESTAL_SCALE,
};
/** The two halo pedestals: centers, fitted size and footprints. */
export const HALO_PEDESTALS = {
  at: PEDESTAL_AT,
  fit: PEDESTAL_FIT,
  /** Each pedestal's footprint: blockers, and the stand-in if the model fails. */
  bases: PEDESTAL_AT.map(([x, z]) =>
    box(
      x - PEDESTAL_FIT.width / 2,
      z - PEDESTAL_FIT.depth / 2,
      x + PEDESTAL_FIT.width / 2,
      z + PEDESTAL_FIT.depth / 2,
    ),
  ),
} as const;

/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 9.2];
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 8];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const GALLERIA_DOOR = {
  position: [-250, 244.4] as const,
  landing: [-250, 247.6] as const,
};
/** The mall's lot on Shore Boulevard in city coordinates (meters). */
export const GALLERIA_LOT = { x0: -296, x1: -204, z0: 206, z1: 243 } as const;

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  FLOOR_BOUNDS.x0,
  FLOOR_BOUNDS.z0,
  FLOOR_BOUNDS.x1,
  FLOOR_BOUNDS.z1,
);

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  ...RUNWAY_ARCH.legs,
  ...HALO_PEDESTALS.bases,
  // the fountain basin, an 8-sided polygon
  Array.from({ length: 8 }, (_, i): Vec2 => {
    const a = (i / 8) * Math.PI * 2;
    return [
      FOUNTAIN[0] + Math.sin(a) * FOUNTAIN_R,
      FOUNTAIN[1] + Math.cos(a) * FOUNTAIN_R,
    ];
  }),
  // each food stall runs from its counter to the east wall
  ...STALLS.map(({ z }) =>
    box(STALL_X - 0.6, z - 1.4, FLOOR_BOUNDS.x1, z + 1.4),
  ),
  ...TABLES.map(([x, z]) => box(x - 0.35, z - 0.35, x + 0.35, z + 0.35)),
  box(ESCALATORS.x0, ESCALATORS.z0, ESCALATORS.x1, ESCALATORS.z1),
  ...KIOSKS.map(([x, z]) => box(x - 0.6, z - 0.4, x + 0.6, z + 0.4)),
  box(
    SEATING_ISLAND.x0,
    SEATING_ISLAND.z0,
    SEATING_ISLAND.x1,
    SEATING_ISLAND.z1,
  ),
  ...TRASH_CANS.map(([x, z]) => box(x - 0.25, z - 0.25, x + 0.25, z + 0.25)),
  box(
    WET_FLOOR[0] - 0.25,
    WET_FLOOR[1] - 0.2,
    WET_FLOOR[0] + 0.25,
    WET_FLOOR[1] + 0.2,
  ),
];
