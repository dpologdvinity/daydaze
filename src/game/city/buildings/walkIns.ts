// The walk-in placement registry (docs/specs/2026-12-04-walk-in-interiors-
// design.md, issue #665): where each walk-in venue's shell stands in the
// city, shared by rendering, collision, the camera and the venue lookup.
// Each venue keeps its RoomId as its id and has one ground floor record: a
// city origin [x, y, z] and a yaw, mapping its room-local plan
// (walkInShells.ts, +z out through the front door) onto its storefront's
// lot. The building supplies the matching aperture: the door's center on
// the facade plane, its outward normal and its clear width and height.
//
// From that one placement come the walls the walker stops at (wall
// segments with a real gap at the door, glass solid to walking), the floor
// and the threshold strip joined to the sidewalk, the camera's wall volumes
// and the venue a standing point is inside. Pure; imports the storefront
// lots but not layout.ts, so layout.ts can import this without a cycle.
import * as BOXING from "../../fight/boxingGym.ts";
import { FOOD_ROOM_EXITS, FOOD_STOREFRONTS } from "../../food/storefronts.ts";
import { FOOD_VENUES } from "../../food/venues.ts";
import type { RoomId, Spawn } from "../../core/roomTypes.ts";
import { pointInPolygon, type Vec2 } from "../../core/walk.ts";
import { WALK_IN_SHELLS, type ShellSpec } from "./walkInShells.ts";

/** One floor of a venue in the city. */
export type FloorPlacement = {
  key: "ground";
  /** Where the room-local origin stands in the city, meters. */
  origin: readonly [number, number, number];
  /** Turn about the vertical axis, radians, as three.js `rotation.y`. */
  yaw: number;
  /** The room-local walkable floor. */
  walk: readonly Vec2[];
  /** The room-local doorway center at the front wall's inner face. */
  entrance: Vec2;
  /** The room-local direction out through the door. */
  facing: Vec2;
};

/** The building's opening that a floor's entrance lines up with. */
export type Aperture = {
  /** The door's center on the facade plane, city meters. */
  center: Vec2;
  /** The outward unit normal of the facade at the door. */
  normal: Vec2;
  width: number;
  height: number;
};

/** An axis-aligned box in city meters, for the camera's boom. */
export type Volume = {
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
};

/** A glazed or open span of the front wall, in city meters, for the facade. */
export type FrontOpening = {
  kind: "door" | "window";
  /** The span's two ends on the facade plane. */
  a: Vec2;
  b: Vec2;
  bottom: number;
  top: number;
};

/** One placed walk-in venue: its shell and floor mapped onto a lot, and the
 * walls, floor and openings derived from that single placement. All city
 * coordinates are (x east, z south) meters. */
export type WalkIn = {
  venue: RoomId;
  /** The id of the building (layout.ts) whose lot it stands on. */
  building: string;
  shell: ShellSpec;
  floor: FloorPlacement;
  aperture: Aperture;
  /** The shell's outer rectangle in the city: the building's footprint. */
  footprint: readonly Vec2[];
  /** Wall segments and furniture, solid to walking. */
  blockers: readonly (readonly Vec2[])[];
  /** The floor and the threshold strip that overlaps the sidewalk. */
  surfaces: readonly (readonly Vec2[])[];
  /** Walls, glass, lintel and ceiling, solid to the camera. */
  cameraWalls: readonly Volume[];
  /** The door and windows on the facade plane. */
  openings: readonly FrontOpening[];
};

/** Room-local to city: rotate by yaw (three.js convention), then offset. */
export function cityPoint(f: FloorPlacement, [x, z]: Vec2): Vec2 {
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  return [f.origin[0] + c * x + s * z, f.origin[2] - s * x + c * z];
}

/** City to room-local: the inverse of cityPoint. */
export function localPoint(f: FloorPlacement, [wx, wz]: Vec2): Vec2 {
  const x = wx - f.origin[0],
    z = wz - f.origin[2];
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  return [c * x - s * z, s * x + c * z];
}

/** A room-local direction in the city. */
export function cityDirection(f: FloorPlacement, [x, z]: Vec2): Vec2 {
  const c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  return [c * x + s * z, -s * x + c * z];
}

/**
 * The venues inside bigger buildings (#670): each building's footprint and
 * sidewalk door marker as layout.ts has them (walkIns.test.ts checks they
 * still match; this module cannot import layout.ts, which imports it).
 */
export const CLUB_LOTS: readonly (Omit<Lot, "fill"> & { venue: RoomId })[] = [
  {
    venue: "boxing-gym",
    building: BOXING.BOXING_BUILDING,
    rect: BOXING.BOXING_LOT,
    door: BOXING.BOXING_DOOR,
  },
  {
    venue: "velvet-room",
    building: "velvet-room",
    rect: { x0: 100, z0: -40, x1: 124, z1: -14 },
    door: [112, -12.5],
  },
  {
    venue: "pulse",
    building: "pulse",
    rect: { x0: 100, z0: 14, x1: 126, z1: 40 },
    door: [113, 12.5],
  },
  {
    venue: "la-noche",
    building: "la-noche",
    rect: { x0: 74, z0: -64, x1: 98, z1: -18 },
    door: [72.2, -40],
  },
  {
    venue: "karaoke",
    building: "karaoke-loft",
    rect: { x0: 100, z0: 48, x1: 126, z1: 84 },
    door: [128, 66],
  },
  {
    venue: "bowling",
    building: "suburb-5",
    rect: { x0: -297, z0: -246, x1: -267, z1: -216 },
    door: [-282, -247.5],
  },
  {
    venue: "warehouse",
    building: "bassline",
    rect: { x0: 136, z0: 48, x1: 176, z1: 90 },
    door: [134.2, 60],
  },
  // the Arts District and street-front shops (#671)
  {
    venue: "salon",
    building: "arts-11",
    rect: { x0: -42, z0: -298, x1: -12, z1: -268 },
    door: [-27, -266.4],
  },
  {
    venue: "pottery",
    building: "arts-13",
    rect: { x0: 85, z0: -298, x1: 115, z1: -268 },
    door: [100, -266.5],
  },
  {
    venue: "gallery",
    building: "arts-5",
    rect: { x0: 22, z0: -244, x1: 50, z1: -204 },
    door: [36, -245.5],
  },
  {
    venue: "bookshop",
    building: "bookshop",
    rect: { x0: 340, z0: -298, x1: 362, z1: -268 },
    door: [351, -266.4],
  },
  {
    venue: "dealership",
    building: "dealership",
    rect: { x0: 417, z0: -244, x1: 443, z1: -204 },
    door: [430, -245.5],
  },
  {
    venue: "aquarium",
    building: "aquarium",
    rect: { x0: 228, z0: -244, x1: 248, z1: -204 },
    door: [238, -244.6],
  },
  {
    venue: "museum",
    building: "museum",
    rect: { x0: -273, z0: 14, x1: -251, z1: 38 },
    door: [-262, 12.5],
    // its sidewalk starts 3 m out from the face (z = 11)
    out: 3.2,
  },
];

/** Rounded to the millimeter, so cardinal turns give exact corners. */
const mm = (v: number) => Math.round(v * 1000) / 1000;

/** The four corners of an axis-aligned rectangle, clockwise from (x0, z0). */
function rect(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** How far the threshold strip runs out past the facade onto the sidewalk, at
 * least; it also reaches 0.7 m past the door marker, so a front set back
 * from its sidewalk (the Arts District's, 2 m) is still joined to it. A lot
 * whose sidewalk is farther gives its own `out`. */
const THRESHOLD_OUT = 1.3;
/** How far it runs in past the front wall's inner face, onto the floor. */
const THRESHOLD_IN = 0.2;

/** A lot a walk-in stands on: its building's footprint rectangle, the
 * sidewalk door marker in front of the face that takes the doorway, and
 * whether the shell is the whole building (a storefront sized for it) or
 * stands inside a bigger one against that face. */
type Lot = {
  building: string;
  rect: { x0: number; z0: number; x1: number; z1: number };
  door: Vec2;
  fill: "exact" | "inside";
  /** How far the threshold strip runs out from the facade, if more than the
   * default reaches the sidewalk. */
  out?: number;
};

/** The parts of rectangle `b` outside rectangle `s` (s inside b): up to
 * four rectangles, so the rest of a big building stays solid. */
function rectMinus(b: Lot["rect"], s: Lot["rect"]): Vec2[][] {
  const out: Vec2[][] = [];
  const add = (x0: number, z0: number, x1: number, z1: number) => {
    if (x1 - x0 > 1e-6 && z1 - z0 > 1e-6) out.push(rect(x0, z0, x1, z1));
  };
  add(b.x0, b.z0, s.x0, b.z1);
  add(s.x1, b.z0, b.x1, b.z1);
  add(s.x0, b.z0, s.x1, s.z0);
  add(s.x0, s.z1, s.x1, b.z1);
  return out;
}

/** Places one shell on its lot and derives everything else. The doorway
 * goes on the face nearest the lot's door marker, at the marker's place
 * along that face. */
function place(venue: RoomId, shell: ShellSpec, lot: Lot): WalkIn {
  const { x0: bx0, z0: bz0, x1: bx1, z1: bz1 } = lot.rect;
  const [dx, dz] = lot.door;
  // the face the door marker stands in front of, and its outward normal
  const faces: { gap: number; normal: Vec2; front: Vec2 }[] = [
    { gap: Math.abs(dx - bx0), normal: [-1, 0], front: [bx0, dz] },
    { gap: Math.abs(dx - bx1), normal: [1, 0], front: [bx1, dz] },
    { gap: Math.abs(dz - bz0), normal: [0, -1], front: [dx, bz0] },
    { gap: Math.abs(dz - bz1), normal: [0, 1], front: [dx, bz1] },
  ];
  const face = faces.reduce((a, c) => (c.gap < a.gap ? c : a));
  const normal = face.normal;
  // the turn that points the room's +z (out of its door) along the normal
  const yaw = Math.atan2(normal[0], normal[1]);
  const { x0, x1, z0, z1 } = shell.bounds;
  const turned = cityDirection(
    {
      key: "ground",
      origin: [0, 0, 0],
      yaw,
      walk: [],
      entrance: [0, 0],
      facing: [0, 1],
    },
    [shell.entrance[0], z1],
  );
  const floor: FloorPlacement = {
    key: "ground",
    origin: [mm(face.front[0] - turned[0]), 0, mm(face.front[1] - turned[1])],
    yaw,
    walk: shell.walk,
    entrance: shell.entrance,
    facing: [0, 1],
  };
  const world = (p: Vec2): Vec2 => {
    const [x, z] = cityPoint(floor, p);
    return [mm(x), mm(z)];
  };
  const poly = (points: readonly Vec2[]) => points.map(world);
  const footprint = poly(rect(x0, z0, x1, z1));
  const fx = footprint.map(([x]) => x),
    fz = footprint.map(([, z]) => z);
  const sr = {
    x0: Math.min(...fx),
    x1: Math.max(...fx),
    z0: Math.min(...fz),
    z1: Math.max(...fz),
  };
  // a storefront's shell must be its lot exactly, or the facade and the
  // walls would part; a shell in a bigger building must stay inside it:
  // fail here rather than ship a gap or a wall through the street
  const fits =
    lot.fill === "exact"
      ? Math.abs(sr.x0 - bx0) < 1e-6 &&
        Math.abs(sr.x1 - bx1) < 1e-6 &&
        Math.abs(sr.z0 - bz0) < 1e-6 &&
        Math.abs(sr.z1 - bz1) < 1e-6
      : sr.x0 >= bx0 - 1e-6 &&
        sr.x1 <= bx1 + 1e-6 &&
        sr.z0 >= bz0 - 1e-6 &&
        sr.z1 <= bz1 + 1e-6;
  if (!fits) throw new Error(`walk-in ${venue} does not fit ${lot.building}`);
  const rest = lot.fill === "inside" ? rectMinus(lot.rect, sr) : [];

  const { wall, front: thick, height, door, entrance } = shell;
  const inner = z1 - thick;
  const d0 = entrance[0] - door.width / 2,
    d1 = entrance[0] + door.width / 2;
  const walls: Vec2[][] = [
    rect(x0, z0, x1, z0 + wall),
    rect(x0, z0, x0 + wall, z1),
    rect(x1 - wall, z0, x1, z1),
    rect(x0, inner, d0, z1),
    rect(d1, inner, x1, z1),
  ];
  // world AABB of a local box; exact for the cardinal yaws used here
  const volume = (
    a: number,
    b: number,
    c: number,
    d: number,
    y0: number,
    y1: number,
  ): Volume => {
    const corners = poly(rect(a, b, c, d));
    const cx = corners.map(([x]) => x),
      cz = corners.map(([, z]) => z);
    return {
      x0: Math.min(...cx),
      x1: Math.max(...cx),
      y0,
      y1,
      z0: Math.min(...cz),
      z1: Math.max(...cz),
    };
  };
  const top = height + 0.2;
  const opening = (
    kind: FrontOpening["kind"],
    a: number,
    b: number,
    bottom: number,
    up: number,
  ): FrontOpening => ({
    kind,
    a: world([a, z1]),
    b: world([b, z1]),
    bottom,
    top: up,
  });
  return {
    venue,
    building: lot.building,
    shell,
    floor,
    aperture: {
      center: world([entrance[0], z1]),
      normal,
      width: door.width,
      height: door.height,
    },
    footprint,
    blockers: [
      ...walls.map(poly),
      ...shell.blockers.map(poly),
      // the rest of a bigger building, solid as before
      ...rest,
    ],
    surfaces: [
      poly(shell.walk),
      poly(
        rect(
          d0,
          inner - (shell.thresholdIn ?? THRESHOLD_IN),
          d1,
          z1 + (lot.out ?? Math.max(THRESHOLD_OUT, face.gap + 0.7)),
        ),
      ),
    ],
    cameraWalls: [
      ...walls.map(([[a, b], , [c, d]]) => volume(a, b, c, d, 0, top)),
      // the lintel over the door and the ceiling slab
      volume(d0, inner, d1, z1, door.height, top),
      volume(x0, z0, x1, z1, height, top),
    ],
    openings: [
      opening("door", d0, d1, 0, door.height),
      ...shell.windows.map((w) => opening("window", w.x0, w.x1, w.sill, w.top)),
    ],
  };
}

/** The food storefronts sized for their shells (food/storefronts.ts). */
function foodLot(room: RoomId): Lot {
  const owner = FOOD_VENUES.find((v) => v.room === room);
  const building = FOOD_STOREFRONTS.find((b) => b.id === `food-${owner?.id}`);
  const exit = FOOD_ROOM_EXITS.find((e) => e.room === room);
  if (!owner || !building || !exit)
    throw new Error(`no storefront for walk-in ${room}`);
  const xs = building.footprint.map(([x]) => x);
  const zs = building.footprint.map(([, z]) => z);
  return {
    building: building.id,
    rect: {
      x0: Math.min(...xs),
      z0: Math.min(...zs),
      x1: Math.max(...xs),
      z1: Math.max(...zs),
    },
    door: exit.door,
    fill: "exact",
  };
}

/** Every enabled walk-in: the food storefronts in FOOD_ROOM_EXITS order,
 * then the venues inside bigger buildings (CLUB_LOTS). */
export const WALK_INS: readonly WalkIn[] = [
  ...FOOD_ROOM_EXITS.flatMap((e) => {
    const shell = WALK_IN_SHELLS[e.room];
    return shell ? [place(e.room, shell, foodLot(e.room))] : [];
  }),
  ...CLUB_LOTS.flatMap(({ venue, ...lot }) => {
    const shell = WALK_IN_SHELLS[venue];
    return shell ? [place(venue, shell, { ...lot, fill: "inside" })] : [];
  }),
];

/**
 * A point `out` meters out from a walk-in's door along its outward normal
 * (negative: inside), `along` meters sideways down the facade.
 */
export function pointOutFrom(w: WalkIn, out: number, along = 0): Vec2 {
  const [nx, nz] = w.aperture.normal;
  return [
    w.aperture.center[0] + nx * out - nz * along,
    w.aperture.center[1] + nz * out + nx * along,
  ];
}

/** The walk-in a building houses, if any. */
export function walkInFor(building: string): WalkIn | undefined {
  return WALK_INS.find((w) => w.building === building);
}

/** Distance (m) on the street side of a walk-in's front facade whose city
 * detail (cars, queues, street props, trees, furniture) stays drawn on the
 * low tier while she stands inside. */
export const INDOOR_SIGHTLINE_RANGE = 18;

/**
 * The walk-in a standing point (x, z) is inside: inside its floor and past
 * the front wall's inner face, else null (the street, the threshold strip).
 * A footprint box check first, so the street costs no allocation per frame.
 * shortcut: ground floors only and a linear scan; #668 replaces it with the
 * shared floor-aware `venueAt` for presence, progress and the server.
 */
export function walkInAt(x: number, z: number): WalkIn | null {
  for (const w of WALK_INS) {
    const [a, , c] = w.footprint;
    if (
      x < Math.min(a[0], c[0]) ||
      x > Math.max(a[0], c[0]) ||
      z < Math.min(a[1], c[1]) ||
      z > Math.max(a[1], c[1])
    )
      continue;
    const local = localPoint(w.floor, [x, z]);
    if (
      local[1] < w.shell.bounds.z1 - w.shell.front &&
      pointInPolygon(w.shell.walk, local)
    )
      return w;
  }
  return null;
}

/**
 * The venue a standing point (x, z) is in: inside a walk-in's floor and past
 * the front wall's inner face, else null (the street, the threshold strip).
 */
export function walkInVenueAt(x: number, z: number): RoomId | null {
  return walkInAt(x, z)?.venue ?? null;
}

/** Whether a world point (x, z) lies on the street side of a walk-in's front
 * facade within `range` meters of its doorway center. */
export function inWalkInSightline(
  w: WalkIn,
  x: number,
  z: number,
  range: number = INDOOR_SIGHTLINE_RANGE,
): boolean {
  const [cx, cz] = w.aperture.center;
  const [nx, nz] = w.aperture.normal;
  const dx = x - cx;
  const dz = z - cz;
  return dx * nx + dz * nz >= 0 && dx * dx + dz * dz <= range * range;
}

/** How far past the doorway a friend-join lands, the same step the walk test takes. */
const ARRIVAL_DEPTH = 1.6;

/**
 * Where "Go to friend" puts you for a friend inside a walk-in: in the city,
 * just inside the doorway and facing in. Undefined for any other venue, and
 * whenever the friend's room is not the city: a standalone room can share a
 * walk-in's id (karaoke) but has its own floor.
 */
export function walkInArrival(room: RoomId, venue: RoomId): Spawn | undefined {
  if (room !== "city") return undefined;
  const w = WALK_INS.find((p) => p.venue === venue);
  if (!w) return undefined;
  const { entrance, facing } = w.floor;
  const local: Vec2 = [
    entrance[0] - facing[0] * ARRIVAL_DEPTH,
    entrance[1] - facing[1] * ARRIVAL_DEPTH,
  ];
  const into = cityDirection(w.floor, [-facing[0], -facing[1]]);
  return {
    position: cityPoint(w.floor, local),
    yaw: Math.atan2(into[0], into[1]),
  };
}

/** Whether a room is a walk-in venue, entered by walking into the city. */
export function isWalkInVenue(room: RoomId): boolean {
  return WALK_INS.some((w) => w.venue === room);
}

/**
 * The venue key for presence, visits, panels and audio: the room she is in,
 * or in the city the walk-in venue she stands inside (else "city"). A walk-in
 * venue never nests, so only the city room defers to the position lookup.
 */
export function venueFor(room: RoomId, walkIn: RoomId | null): RoomId {
  return room === "city" ? (walkIn ?? room) : room;
}

/**
 * The venue a peer occupies inside `room`: in the city, derived from their
 * server-accepted position (null until known); in any other room, the room
 * itself so standalone coordinates never match city walk-in footprints.
 */
export function peerVenueAt(
  room: RoomId,
  pos: { x: number; z: number } | null | undefined,
): RoomId | null {
  if (room !== "city") return room;
  return pos ? (walkInVenueAt(pos.x, pos.z) ?? "city") : null;
}

/** Draw calls the client's merged shells cost (WalkInShells.tsx): walls,
 * floor, ceiling, glass, frames, the night spill and the merged furnishing
 * proxies, one merged mesh each. */
export const WALK_IN_DRAW_CALLS = 7;

/**
 * The share (0..1) of the camera's boom from (x, y, z) toward the eye at
 * (ex, ey, ez) that is clear of every nearby shell's walls, glass and
 * ceiling: slab intersection on each wall volume, padded for the camera's
 * near plane. 1 means nothing is in the way.
 */
export function cameraClearance(
  x: number,
  y: number,
  z: number,
  ex: number,
  ey: number,
  ez: number,
): number {
  // meters the camera keeps from a wall, so its near plane never cuts one
  const PAD = 0.12;
  let nearest = 1;
  for (const w of WALK_INS) {
    if (
      // only shells within 18 m of the boom's start can be in the way
      Math.abs(x - w.aperture.center[0]) > 18 ||
      Math.abs(z - w.aperture.center[1]) > 18
    )
      continue;
    for (const b of w.cameraWalls) {
      let lo = 0,
        hi = nearest;
      for (let axis = 0; axis < 3 && hi >= lo; axis++) {
        const a = axis === 0 ? x : axis === 1 ? y : z;
        const d = (axis === 0 ? ex : axis === 1 ? ey : ez) - a;
        const min = (axis === 0 ? b.x0 : axis === 1 ? b.y0 : b.z0) - PAD;
        const max = (axis === 0 ? b.x1 : axis === 1 ? b.y1 : b.z1) + PAD;
        if (Math.abs(d) < 1e-9) {
          if (a < min || a > max) hi = -1;
          continue;
        }
        const t0 = (min - a) / d,
          t1 = (max - a) / d;
        lo = Math.max(lo, Math.min(t0, t1));
        hi = Math.min(hi, Math.max(t0, t1));
      }
      if (hi >= lo) nearest = lo;
    }
  }
  return nearest;
}
