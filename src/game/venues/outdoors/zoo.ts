// The Daydaze Zoo, behind its gate on Park Avenue in Uptown: a loop of
// paths past seven fenced habitats: the savanna (giraffes and zebras), the
// elephants, the big cats' rocks, the woods (a bear and an elk), the
// penguins' pool, the flamingo pond and the petting farm (alpacas, a donkey
// and a cow, animated GLBs).
// One layout, shared by the room's floor and blockers (rooms.ts) and the
// client's scene, which walks the animals round inside their habitats.
import type { Vec2 } from "../../core/walk.ts";

/** Rectangle as a four-corner polygon ([x, z] meters, room-local). */
function box(x0: number, z0: number, x1: number, z1: number): Vec2[] {
  return [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ];
}

/** The room's walkable extent in room-local meters (x east, z south). */
export const BOUNDS = { x0: -20, x1: 20, z0: -16, z1: 14 } as const;
/** Where you appear on entering, just inside the door (room-local meters). */
export const SPAWN: Vec2 = [0, 12.4];
/** Walking onto this spot by the door leaves for the street (room-local meters). */
export const EXIT: Vec2 = [0, 13.4];
/** The door in city coordinates (meters): `position` on the facade, `landing` where leaving the room puts you. */
export const ZOO_DOOR = {
  position: [374, -245.5] as const,
  landing: [374, -249.5] as const,
};

/** The fenced habitats (keys of `HABITATS`). */
export type Habitat =
  | "savanna"
  | "elephants"
  | "lions"
  | "penguins"
  | "flamingos"
  | "farm"
  | "woods";
/** A floor rectangle in room-local meters (x0 < x1, z0 < z1). */
export type Rect = { x0: number; z0: number; x1: number; z1: number };

/** Each habitat's fenced rectangle. */
export const HABITATS: Record<Habitat, Rect> = {
  savanna: { x0: -19, z0: -15, x1: -5, z1: -4 },
  elephants: { x0: 5, z0: -15, x1: 19, z1: -4 },
  flamingos: { x0: -3, z0: -15, x1: 3, z1: -9 },
  lions: { x0: -19, z0: 0, x1: -7, z1: 9 },
  penguins: { x0: 7, z0: 0, x1: 19, z1: 9 },
  farm: { x0: -5, z0: 0, x1: 5, z1: 8 },
  // the bear and elk, in the pocket between the pond and the path
  woods: { x0: -4.5, z0: -8.4, x1: 4.5, z1: -4.4 },
};

/** The petting farm's animals: each wanders its own loop, `inset` meters
 * inside the fence on top of loopAt's own, `speed` in meters per second. */
export const FARM_ANIMALS: readonly {
  kind: "alpaca" | "donkey" | "cow";
  inset: number;
  speed: number;
  /** Starting angle round the loop (radians). */
  phase: number;
  /** The way it circles: 1 or -1. */
  dir: 1 | -1;
}[] = [
  { kind: "alpaca", inset: 0, speed: 0.6, phase: 0, dir: 1 },
  { kind: "alpaca", inset: 0.6, speed: 0.5, phase: 2.6, dir: -1 },
  { kind: "donkey", inset: 1.2, speed: 0.7, phase: 4.4, dir: 1 },
  { kind: "cow", inset: 0, speed: 0.4, phase: 1.3, dir: -1 },
];

/** The farm animals that call (the cow and the donkey) at `t` seconds, near
 * where they wander; the calls are distant, so the loop's phase is enough. */
export function farmVoicesAt(
  t: number,
): { kind: "cow" | "donkey"; at: Vec2 }[] {
  return FARM_ANIMALS.flatMap((a) => {
    if (a.kind === "alpaca") return [];
    const h = HABITATS.farm;
    const pen = {
      x0: h.x0 + a.inset,
      z0: h.z0 + a.inset,
      x1: h.x1 - a.inset,
      z1: h.z1 - a.inset,
    };
    return [{ kind: a.kind, at: loopAt(pen, t, a.speed, a.phase).at }];
  });
}

/** Where an animal walking a loop round its habitat `h` is at `t` seconds: an
 * ellipse inset 1.6 m from the fence, walked at `speed` m/s starting `phase`
 * radians round, and the way it faces (yaw, walk.ts). */
export function loopAt(
  h: Rect,
  t: number,
  speed: number,
  phase: number,
): { at: Vec2; yaw: number } {
  const cx = (h.x0 + h.x1) / 2;
  const cz = (h.z0 + h.z1) / 2;
  const rx = (h.x1 - h.x0) / 2 - 1.6;
  const rz = (h.z1 - h.z0) / 2 - 1.6;
  const a = phase + (t * speed) / Math.max(rx, rz);
  const at: Vec2 = [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz];
  // the tangent, turned to the walk convention (0 faces +z)
  const dx = -Math.sin(a) * rx;
  const dz = Math.cos(a) * rz;
  return { at, yaw: Math.atan2(dx, dz) };
}

/** The walkable floor polygon (room-local meters); walking clamps to it. */
export const FLOOR: readonly Vec2[] = box(
  BOUNDS.x0,
  BOUNDS.z0,
  BOUNDS.x1,
  BOUNDS.z1,
);

/** Trophy pedestal beside the approach to the petting farm. */
export const PET_SHOW_DISPLAY: Vec2 = [-6, 10.2];

/** Solid furniture as polygons inside the floor; walking goes around them. */
export const BLOCKERS: readonly (readonly Vec2[])[] = [
  // every fenced habitat is solid, and so is the pet-show pedestal
  ...Object.values(HABITATS).map((h) => box(h.x0, h.z0, h.x1, h.z1)),
  box(-6.5, 9.7, -5.5, 10.7),
];

/** The animals the zoo scene places (the farm's are in FARM_ANIMALS). */
export type Species =
  | "giraffe"
  | "zebra"
  | "elephant"
  | "lion"
  | "tiger"
  | "bear"
  | "elk"
  | "penguin"
  | "flamingo";

/** The four-legged animals, each walking its habitat's loop. */
export const WALKERS: readonly {
  kind: "giraffe" | "zebra" | "elephant" | "lion" | "tiger" | "bear" | "elk";
  home: Habitat;
  /** Meters per second along the loop. */
  speed: number;
  /** Starting angle round the loop (radians). */
  phase: number;
}[] = [
  { kind: "giraffe", home: "savanna", speed: 0.7, phase: 0 },
  { kind: "giraffe", home: "savanna", speed: 0.7, phase: 2.2 },
  { kind: "zebra", home: "savanna", speed: 1.1, phase: 1 },
  { kind: "zebra", home: "savanna", speed: 1.1, phase: 3.4 },
  { kind: "zebra", home: "savanna", speed: 1.1, phase: 4.8 },
  { kind: "elephant", home: "elephants", speed: 0.5, phase: 0 },
  { kind: "elephant", home: "elephants", speed: 0.5, phase: 3.1 },
  { kind: "lion", home: "lions", speed: 0.6, phase: 0.5 },
  { kind: "lion", home: "lions", speed: 0.6, phase: 3.6 },
  { kind: "tiger", home: "lions", speed: 0.7, phase: 2 },
  { kind: "tiger", home: "lions", speed: 0.7, phase: 5.2 },
  { kind: "bear", home: "woods", speed: 0.4, phase: 0 },
  { kind: "elk", home: "woods", speed: 0.5, phase: Math.PI },
];

/** How many penguins and flamingos the scene shows. */
export const PENGUINS = 6;
export const FLAMINGOS = 6;

/** Penguin `i` waddling round the pool. */
export const penguinAt = (i: number, t: number) =>
  loopAt(HABITATS.penguins, t, 0.5, (i / PENGUINS) * Math.PI * 2);

/** Flamingo `i`, standing in its spot in the pond: three to a row, rows 2.6 m
 * apart. */
export function flamingoAt(i: number): Vec2 {
  const h = HABITATS.flamingos;
  return [
    h.x0 + 1 + (i % 3) * ((h.x1 - h.x0 - 2) / 2),
    h.z0 + 1.6 + Math.floor(i / 3) * 2.6,
  ];
}

/** Every animal and where it is at `t` seconds of the scene's clock. */
export function animalsAt(t: number): { kind: Species; at: Vec2 }[] {
  return [
    ...WALKERS.map((w) => ({
      kind: w.kind,
      at: loopAt(HABITATS[w.home], t, w.speed, w.phase).at,
    })),
    ...Array.from({ length: PENGUINS }, (_, i) => ({
      kind: "penguin" as const,
      at: penguinAt(i, t).at,
    })),
    ...Array.from({ length: FLAMINGOS }, (_, i) => ({
      kind: "flamingo" as const,
      at: flamingoAt(i),
    })),
  ];
}

/** A placed prop: where, which way (rotation about y) and its scale per axis. */
export type Spot = {
  x: number;
  /** Height of the prop's origin; the ground by default. */
  y?: number;
  z: number;
  yaw: number;
  sx: number;
  sy: number;
  sz: number;
};

/** Fence panel length (meters) the fence model is stretched to, about. */
const PANEL = 2.2;
/** Panel height scale: Kenney's fence is 0.35 m tall at scale 1. */
const FENCE_K = 2.4;

/** Fence panels round each of `rects`, end to end: a model `modelLength`
 * meters long along x gets an x scale that makes a whole number of panels fill
 * every side exactly, and `height` scales it up and thick. `panel` is the
 * target panel length (meters) and `overlap` multiplies the x scale to close
 * gaps at open model ends. */
export function rectFenceSpots(
  rects: readonly Rect[],
  modelLength: number,
  height: number,
  panel = PANEL,
  overlap = 1,
): Spot[] {
  const out: Spot[] = [];
  for (const h of rects) {
    const sides: [number, number, number, number][] = [
      [h.x0, h.z0, h.x1, h.z0],
      [h.x1, h.z0, h.x1, h.z1],
      [h.x1, h.z1, h.x0, h.z1],
      [h.x0, h.z1, h.x0, h.z0],
    ];
    for (const [ax, az, bx, bz] of sides) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / panel));
      const seg = len / n;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        out.push({
          x: ax + (bx - ax) * f,
          z: az + (bz - az) * f,
          // the model's length runs along x: turn x onto the side's direction
          yaw: Math.atan2(-(bz - az), bx - ax),
          // overlap closes the gaps a model's open ends would leave
          sx: (seg / modelLength) * overlap,
          sy: height,
          sz: height,
        });
      }
    }
  }
  return out;
}

/** The Zoo's fence panels (Kenney's is 1 m long). */
export const fenceSpots = (): Spot[] =>
  rectFenceSpots(Object.values(HABITATS), 1, FENCE_K);

/** The fence panels, built once at load. */
export const FENCE_SPOTS = fenceSpots();

/** A uniform-scale `Spot` on the ground. */
const spot = (x: number, z: number, yaw: number, k: number): Spot => ({
  x,
  z,
  yaw,
  sx: k,
  sy: k,
  sz: k,
});

/** Rock piles: tall ones are the lions' rocks, large ones edge the penguins'
 * pool. Kenney's rocks are about a meter, so the scale is meters. */
export const ROCK_SPOTS = {
  tall: [
    spot(-13, 4.5, 0.3, 3.2),
    spot(-11.2, 3.4, 2.1, 2.4),
    spot(-14.6, 5.8, 4, 2.6),
    spot(-12.3, 6.2, 1.2, 2),
  ],
  large: [
    spot(9.2, 1.8, 0.4, 2.2),
    spot(16.8, 7.4, 2.2, 2.4),
    spot(9.8, 7.6, 4.1, 1.8),
    spot(16.2, 1.6, 1, 2),
  ],
} as const satisfies Record<string, readonly Spot[]>;

/** Shade trees in the savanna and by the paths: Quaternius' common tree,
 * which is about 8 m tall, brought down to a zoo tree. */
export const TREE_SPOTS: readonly Spot[] = [
  [-16.5, -12.5, 0.5],
  [-7.5, -6, 0.42],
  [16.5, -6, 0.46],
  [5, 11.5, 0.38],
  [12, 11, 0.42],
  [-12, 11.5, 0.42],
].map(([x, z, k], i) => spot(x ?? 0, z ?? 0, i * 1.3, k ?? 0.4));

/** Plants dressing the Woods and the Big Cats' yard (the Stylized Nature
 * MegaKit in public/models/nature/): [x, z, scale] each, kept to the edges so
 * the animals' loops stay clear. */
const dress = (rows: readonly (readonly [number, number, number])[]): Spot[] =>
  rows.map(([x, z, k], i) => spot(x, z, i * 2.1, k));

/** The Woods' trees, bushes, ferns, rocks and grass. */
export const WOODS_DRESSING = {
  trees: dress([
    [-3.8, -7.8, 0.4],
    [3.8, -7.8, 0.36],
    [-1.2, -8, 0.32],
    [1.8, -7.9, 0.44],
  ]),
  bushes: dress([
    [-4, -5.2, 0.57],
    [4, -5.2, 0.53],
    [-2.5, -7.6, 0.48],
    [0.5, -7.7, 0.62],
    [3, -7.5, 0.48],
    [-4.1, -6.6, 0.53],
  ]),
  ferns: dress([
    [-3, -5, 0.52],
    [2.5, -5, 0.48],
    [3.9, -6.4, 0.52],
    [-1.5, -7.2, 0.45],
  ]),
  rocks: dress([
    [-0.5, -5, 0.5],
    [2.8, -7.2, 0.45],
  ]),
  grass: dress([
    [-3.4, -5.6, 0.36],
    [1.2, -5.1, 0.34],
    [-0.8, -7.3, 0.31],
    [3.5, -5.9, 0.36],
    [-4.2, -7.4, 0.34],
  ]),
} as const;

/** The Big Cats' yard trees, bushes and grass. */
export const BIGCATS_DRESSING = {
  trees: dress([
    [-17.5, 1.5, 0.42],
    [-8.5, 8, 0.38],
  ]),
  bushes: dress([
    [-18, 6, 0.62],
    [-8, 1.2, 0.57],
    [-16, 8.2, 0.53],
    [-9, 7.6, 0.53],
  ]),
  grass: dress([
    [-18, 3, 0.39],
    [-17, 8.5, 0.36],
    [-8.2, 4, 0.39],
    [-10, 8.5, 0.36],
    [-15, 1, 0.36],
    [-11, 1.2, 0.34],
  ]),
} as const;
