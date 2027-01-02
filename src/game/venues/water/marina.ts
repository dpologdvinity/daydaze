// Starboard Marina, through its gate on Shore Boulevard: a
// T of floating docks with yachts moored either side, the yacht club's bar
// on the landing, and a fishing spot at the end of the long dock looking
// out to sea (-z). One layout, shared by the room's floor and blockers
// (rooms.ts), its seats and the client's scene.
import type { Vec2 } from "../../core/walk.ts";

/** The landing at the gangway's foot, where the bar stands. */
export const LANDING = { x0: -9, x1: 9, z0: 3, z1: 9 } as const;
/** The long dock out from the landing's middle. */
export const DOCK = { x0: -1.6, x1: 1.6, z0: -12, z1: 3 } as const;
/** The cross dock near its end, with the yachts' berths off it. */
export const CROSS = { x0: -8, x1: 8, z0: -7.4, z1: -5 } as const;
/** Where you stand to fish, at the end of the long dock, facing out. */
export const FISH_SPOT: Vec2 = [0, -11.2];
/** Where the harbormaster stands on the landing beside the long dock. */
export const HARBORMASTER: Vec2 = [2.0, 4.6];
/** Five angler spots along the north edge of the cross dock during a derby,
 * facing out to sea (-z) and clear of the center long-dock walkway. */
export const ANGLER_SPOTS: readonly Vec2[] = [
  [-6.2, -6.9],
  [-3.8, -6.9],
  [-2.2, -6.9],
  [3.2, -6.9],
  [6.2, -6.9],
];
/** The yachts' berths: hull center, length along z, beam (meters), the name
 * on the transom and the hull color. They float on water beyond the docks, so
 * they add no blockers. */
export const YACHTS: readonly {
  at: Vec2;
  length: number;
  beam: number;
  name: string;
  color: string;
}[] = [
  {
    at: [-5.2, -12.6],
    length: 10,
    beam: 3.4,
    name: "SEA GLASS",
    color: "#ff4fb3",
  },
  {
    at: [5.4, -13.6],
    length: 12,
    beam: 3.8,
    name: "GOLDEN HOUR",
    color: "#ffb02e",
  },
  { at: [-6, -1], length: 7, beam: 3, name: "LIL MERMAID", color: "#3fe0d0" },
];
/** The yacht club bar along the landing's east end. */
export const BAR = { x0: 5.4, x1: 8.6, z0: 4.2, z1: 5 } as const;
/** Three stools in front of the bar (room-local meters). */
export const BAR_STOOLS: readonly Vec2[] = [5.9, 6.9, 7.9].map((x): Vec2 => [
  x,
  5.8,
]);
/** Benches on the landing's west end, facing the yachts. */
export const BENCH_Z = 8.2;
export const BENCH_SEATS: readonly Vec2[] = [-7.4, -6.6, -4.4, -3.6].map(
  (x): Vec2 => [x, BENCH_Z],
);

/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 7.2];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 8.6];
/** The marina gate's door on Shore Boulevard, east of the pier (the gate
 * itself is one of the city's beach-front buildings). */
export const MARINA_DOOR = {
  position: [40, 244.4] as const,
  landing: [40, 247.6] as const,
};

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The docks as one outline: the landing, down the long dock, round the
 * cross dock and back. */
export const FLOOR: readonly Vec2[] = [
  [LANDING.x0, LANDING.z1],
  [LANDING.x0, LANDING.z0],
  [DOCK.x0, LANDING.z0],
  [DOCK.x0, CROSS.z1],
  [CROSS.x0, CROSS.z1],
  [CROSS.x0, CROSS.z0],
  [DOCK.x0, CROSS.z0],
  [DOCK.x0, DOCK.z0],
  [DOCK.x1, DOCK.z0],
  [DOCK.x1, CROSS.z0],
  [CROSS.x1, CROSS.z0],
  [CROSS.x1, CROSS.z1],
  [DOCK.x1, CROSS.z1],
  [DOCK.x1, LANDING.z0],
  [LANDING.x1, LANDING.z0],
  [LANDING.x1, LANDING.z1],
];

/** The Meshy decor: where each model stands and the size it is fitted to
 * (its measured bounding box in meters at the shown scale). The blockers below
 * come from the same numbers, so a model and its footprint cannot drift apart.
 * Origins are on the deck (y = 0); `at` is the model's center. */
export const MARINA_DECOR = {
  /** Two horn pillars frame the exit; the opening between their bases is
   * 1.76 m (inner edge 0.458 of the half width, measured from the GLB). */
  gateway: {
    model: "starboard-boardwalk-gateway",
    at: [0, 8.4],
    yaw: 0,
    size: { width: 3.85, depth: 0.98, height: 3.76 },
  },
  /** A round plinth, 1.5 m across. */
  monument: {
    model: "starboard-sail-monument",
    at: [-3.3, 4.3],
    yaw: 0.5,
    size: { width: 1.5, depth: 1.5, height: 2.8 },
  },
  /** A hexagonal footing, 0.5 m across. */
  gauge: {
    model: "starboard-tide-gauge",
    at: [1.3, -9.6],
    yaw: 0,
    size: { width: 0.43, depth: 0.43, height: 1.8 },
  },
  /** The weigh-in trophy, on a pedestal 0.44 m square and `pedestal` tall. */
  trophy: {
    model: "daydaze-inshore-catch",
    at: [-1.3, -9.6],
    yaw: 0.35,
    pedestal: 0.8,
    size: { width: 0.39, depth: 0.29, height: 0.72 },
  },
} as const;
/** The weigh-in trophy's pedestal side in meters (its blocker is this square). */
export const PEDESTAL_SIDE = 0.44;

/** A regular octagon of circumradius `radius` around `at`: a round footing's
 * solid. */
function disc([x, z]: Vec2, radius: number): Vec2[] {
  return Array.from({ length: 8 }, (_, i): Vec2 => {
    const a = (i + 0.5) * (Math.PI / 4);
    return [x + Math.cos(a) * radius, z + Math.sin(a) * radius];
  });
}

/** Each gateway pillar's base: x from the opening's edge to the outer edge. */
const gatePillars = (): Vec2[][] => {
  const { at, size } = MARINA_DECOR.gateway;
  const outer = size.width / 2;
  const inner = outer * 0.458;
  const half = size.depth / 2;
  return [-1, 1].map((side) =>
    box(
      at[0] + Math.min(side * inner, side * outer),
      at[1] - half,
      at[0] + Math.max(side * inner, side * outer),
      at[1] + half,
    ),
  );
};

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  box(BAR.x0, BAR.z0, BAR.x1, BAR.z1),
  ...gatePillars(),
  disc(MARINA_DECOR.monument.at, MARINA_DECOR.monument.size.width / 2),
  disc(MARINA_DECOR.gauge.at, MARINA_DECOR.gauge.size.width / 2 + 0.02),
  box(
    MARINA_DECOR.trophy.at[0] - PEDESTAL_SIDE / 2,
    MARINA_DECOR.trophy.at[1] - PEDESTAL_SIDE / 2,
    MARINA_DECOR.trophy.at[0] + PEDESTAL_SIDE / 2,
    MARINA_DECOR.trophy.at[1] + PEDESTAL_SIDE / 2,
  ),
];
