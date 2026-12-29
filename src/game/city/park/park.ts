// Uptown's Park and Gardens: the lawn north of Park Avenue, laid out as a real
// park. Two paved paths cross at a fountain; a pond with a rowboat and ducks
// fills the north-west lawn; a band shell (bandShell.ts) faces picnic blankets and
// folding chairs on the south-west lawn; benches, lamps, trees, hedges, flower beds and grass fill
// the rest. Pure and deterministic, like the rest of the city's layout:
// layout.ts takes the lawns, paths, trees, lamps and blockers from here, the
// street dressing takes the furniture, and CityPark.tsx draws the grass,
// bushes and flowers near the player.
import type { Vec2 } from "../../core/walk.ts";
import { hash } from "../hash.ts";
import type { FurnitureSpot } from "../street/furniture.ts";

/** An axis-aligned rectangle in city meters: (x0, z0) is the north-west corner. */
export type ParkBox = { x0: number; z0: number; x1: number; z1: number };

/** Uptown's Park and Gardens: a lawn north of Park Avenue. */
export const PARK: ParkBox = { x0: 204, x1: 300, z0: -316, z1: -266 };
/** The Ice Rink's timber lodge fills the park's north-east corner. */
const LODGE: ParkBox = { x0: 274, z0: -316, x1: 300, z1: -292 };
/** The east-west path, along the lodge's front (its door is at x 287). */
export const PATH_EW: ParkBox = { x0: 204, z0: -290, x1: 300, z1: -287 };
/** The north-south path, down to Park Avenue's sidewalk. */
export const PATH_NS: ParkBox = { x0: 252.5, z0: -316, x1: 255.5, z1: -266 };

/** The fenced dog park, east of the north-south path (dogPark.ts fills it). */
export const DOG_PARK: ParkBox = { x0: 257.5, x1: 272.5, z0: -313, z1: -294 };
/** The farmers market's green, west of the north-south path (farmersMarket.ts). */
export const MARKET_GREEN: ParkBox = { x0: 240, x1: 251.5, z0: -312, z1: -292 };

/** Ground level of lawns and paths: things stand on top of this. */
export const GROUND = 0.14;

/** The fountain, where the paths cross. */
export const PARK_FOUNTAIN = { x: 254, z: -288.5, r: 3.2 } as const;
/** The pond, with its rim of rocks at `r`. */
export const POND = { x: 228, z: -304, r: 9 } as const;
/**
 * The pond's water surface, a hand above the lawn; the bank rises past it to a
 * crest (`POND_CREST`) and the lawn rolls down to ground level beyond.
 */
export const POND_LEVEL = GROUND + 0.03;
/** The bank's crest height (m), a hand above the water. */
export const POND_CREST = GROUND + 0.1;
/** The fountain basin's rim height (m): its stone coping, with the water a hand below. */
export const BASIN_RIM = 0.5;
/** The paved plaza round the fountain, where its basin spills over the lawn. */
export const PLAZA_R = 5.2;
/**
 * The band shell on the south-west lawn, its back to Park Avenue: it is drawn
 * 10 m wide, 5.5 m deep and 6.3 m high around this middle, and opens north
 * (toward -z), onto the audience lawn.
 */
export const BAND_SHELL = { x: 230, z: -270.5, hw: 4.8, hd: 2.7 } as const;
/** The lawn the audience sits on, in front of the shell. */
export const AUDIENCE: ParkBox = { x0: 214, x1: 246, z0: -286, z1: -274 };

/** Tolerance (m) below which a cut-out counts as missing the box. */
const PAD = 1e-6;

/** The pieces of `box` left when `hole` is cut out (up to four rectangles). */
function subtract(box: ParkBox, hole: ParkBox): ParkBox[] {
  const x0 = Math.max(box.x0, hole.x0);
  const x1 = Math.min(box.x1, hole.x1);
  const z0 = Math.max(box.z0, hole.z0);
  const z1 = Math.min(box.z1, hole.z1);
  if (x0 >= x1 - PAD || z0 >= z1 - PAD) return [box];
  const out: ParkBox[] = [];
  if (z0 > box.z0) out.push({ ...box, z1: z0 });
  if (z1 < box.z1) out.push({ ...box, z0: z1 });
  if (x0 > box.x0) out.push({ x0: box.x0, x1: x0, z0, z1 });
  if (x1 < box.x1) out.push({ x0: x1, x1: box.x1, z0, z1 });
  return out;
}

/** The square cut out of the lawn under the pond's water. */
const POND_HOLE: ParkBox = {
  x0: POND.x - POND.r * 0.7,
  x1: POND.x + POND.r * 0.7,
  z0: POND.z - POND.r * 0.7,
  z1: POND.z + POND.r * 0.7,
};

/** The park's lawns: the park box less the lodge, the paths and the pond. */
export const PARK_LAWNS: readonly ParkBox[] = [
  LODGE,
  PATH_EW,
  PATH_NS,
  POND_HOLE,
].reduce<ParkBox[]>(
  (lawns, hole) => lawns.flatMap((b) => subtract(b, hole)),
  [PARK],
);

/** The paved paths, drawn as sidewalk (and walked by the park's strollers). */
export const PARK_PATHS: readonly ParkBox[] = [PATH_EW, PATH_NS];

/** Whether (x, z) is strictly inside `b` grown by `pad` meters (negative shrinks it). */
const inBox = (b: ParkBox, x: number, z: number, pad = 0) =>
  x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad;

/** Whether (x, z) is on open lawn at least `pad` meters from everything else. */
function onLawn(x: number, z: number, pad: number): boolean {
  return (
    inBox(PARK, x, z, -pad) &&
    !inBox(LODGE, x, z, pad) &&
    !inBox(PATH_EW, x, z, pad) &&
    !inBox(PATH_NS, x, z, pad) &&
    Math.hypot(x - POND.x, z - POND.z) > POND.r + pad
  );
}

/** A regular octagon of circumradius `r` about (cx, cz), as a blocker. */
const octagon = (cx: number, cz: number, r: number): Vec2[] =>
  Array.from({ length: 8 }, (_, i): Vec2 => {
    const a = (i / 8) * Math.PI * 2;
    return [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
  });

/** What stops the walk: the fountain's basin, the pond and the bandstand. */
export const PARK_BLOCKERS: readonly (readonly Vec2[])[] = [
  octagon(PARK_FOUNTAIN.x, PARK_FOUNTAIN.z, PARK_FOUNTAIN.r - 0.2),
  octagon(POND.x, POND.z, POND.r - 0.4),
  [
    [BAND_SHELL.x - BAND_SHELL.hw, BAND_SHELL.z - BAND_SHELL.hd],
    [BAND_SHELL.x + BAND_SHELL.hw, BAND_SHELL.z - BAND_SHELL.hd],
    [BAND_SHELL.x + BAND_SHELL.hw, BAND_SHELL.z + BAND_SHELL.hd],
    [BAND_SHELL.x - BAND_SHELL.hw, BAND_SHELL.z + BAND_SHELL.hd],
  ],
];

/** Street trees over the lawn: a jittered 9 m grid, thinned, clear of the paths. */
export function parkTrees(): Vec2[] {
  const out: Vec2[] = [];
  for (let gx = PARK.x0 + 6; gx < PARK.x1; gx += 9) {
    for (let gz = PARK.z0 + 6; gz < PARK.z1; gz += 9) {
      const x = gx + (hash(gx, gz, 1) - 0.5) * 6;
      const z = gz + (hash(gx, gz, 2) - 0.5) * 6;
      if (hash(gx, gz, 3) < 0.2 || !onLawn(x, z, 2.5)) continue;
      if (inBox(DOG_PARK, x, z, 2.5) || inBox(MARKET_GREEN, x, z, 2.5))
        continue;
      // keep the band shell's lawn and the fountain's plaza open
      if (inBox(AUDIENCE, x, z, 4) || inBox(SHELL_LAWN, x, z, 3)) continue;
      if (Math.hypot(x - PARK_FOUNTAIN.x, z - PARK_FOUNTAIN.z) < 9) continue;
      out.push([x, z]);
    }
  }
  // trees flanking the park's entrance, where the path meets Park Avenue
  for (const t of [
    [247.5, -270.5],
    [260.5, -270],
    [245, -279],
    [263, -280],
  ] as const)
    out.push([t[0], t[1]]);
  return out;
}

/** Whether (x, z) is inside the park (the player hears birds and the fountain). */
export const inPark = (x: number, z: number) => inBox(PARK, x, z);

/** Lamps down the east-west path, alternating its sides, and two down the north-south one. */
export function parkLamps(): Vec2[] {
  const along = [214, 236, 268, 296].map((x, i): Vec2 => [
    x,
    i % 2 === 0 ? PATH_EW.z0 - 0.8 : PATH_EW.z1 + 0.8,
  ]);
  return [...along, [PATH_NS.x0 - 0.8, -304], [PATH_NS.x1 + 0.8, -277]];
}

/** The lawn under and beside the shell itself. */
const SHELL_LAWN: ParkBox = {
  x0: BAND_SHELL.x - BAND_SHELL.hw,
  x1: BAND_SHELL.x + BAND_SHELL.hw,
  z0: BAND_SHELL.z - BAND_SHELL.hd,
  z1: BAND_SHELL.z + BAND_SHELL.hd,
};

/** The picnic blankets: five in front of the band shell, two elsewhere. */
export const BLANKETS: readonly Vec2[] = [
  [221.5, -281],
  [226.5, -283.5],
  [231.5, -281],
  [236.5, -283.5],
  [241.5, -281],
  [268, -272],
  [284, -277],
];

/** A furniture spot at (x, z) turned `yaw` (0 faces +z) at height `y` (default the park's ground). */
const spot = (
  kind: FurnitureSpot["kind"],
  x: number,
  z: number,
  yaw = 0,
  scale = 1,
  y: number = GROUND,
): FurnitureSpot => ({ kind, x, z, yaw, scale, y });

/** The park's furniture: benches, tables, blankets, bins, the boat and ducks (the fountain is ParkGround.tsx's). */
export function parkFurniture(): FurnitureSpot[] {
  const out: FurnitureSpot[] = [
    spot("rowboat", POND.x + 2.5, POND.z + 3, 0.7, 1.6, 0.1),
  ];
  // benches along the path, facing it, and round the pond, facing the water
  for (const x of [222, 244, 262, 278]) {
    out.push(spot("bench", x, PATH_EW.z1 + 1.2, Math.PI));
    if (x < 270) out.push(spot("bench", x + 4, PATH_EW.z0 - 1.2, 0));
  }
  out.push(spot("bench", POND.x, POND.z + POND.r + 1.4, Math.PI));
  out.push(spot("bench", POND.x - POND.r - 1.4, POND.z, Math.PI / 2));
  out.push(spot("bench", POND.x + POND.r + 1.4, POND.z, -Math.PI / 2));
  out.push(spot("bench", PATH_NS.x1 + 1.2, -276, -Math.PI / 2));
  // bins at the ends of the benches, on the path's edge
  for (const x of [222, 262, 278])
    out.push(spot("trashcan", x + 1.9, PATH_EW.z1 + 0.9));
  out.push(spot("trashcan", 248 - 1.9, PATH_EW.z0 - 0.9));
  out.push(spot("trashcan", POND.x + 2.2, POND.z + POND.r + 1.2));
  out.push(spot("trashcan", PATH_NS.x1 + 0.9, -273.5));
  // inside the dog yard, along its west fence, facing the lawn (dogPark.ts)
  out.push(spot("bench", DOG_PARK.x0 + 1.1, -296.5, Math.PI / 2));
  out.push(spot("bench", DOG_PARK.x0 + 1.1, -310.5, Math.PI / 2));
  // ducks on the water
  for (let i = 0; i < 6; i++) {
    const a = hash(i, 11) * Math.PI * 2;
    const d = 2 + hash(i, 12) * (POND.r - 4.5);
    out.push(
      spot(
        "duck",
        POND.x + Math.cos(a) * d,
        POND.z + Math.sin(a) * d,
        hash(i, 13) * Math.PI * 2,
        2 + hash(i, 14) * 0.5,
        0.15,
      ),
    );
  }
  // picnics: blankets with baskets on the lawn in front of the bandstand,
  // and tables on the south-east strip
  BLANKETS.forEach(([x, z], i) => {
    out.push(spot("blanket", x, z, hash(i, 21) * Math.PI, 1, GROUND + 0.02));
    out.push(spot("basket", x + 0.5, z - 0.3, hash(i, 22) * 6, 1));
  });
  out.push(spot("picnic-table", 276, -270, 0.2));
  out.push(spot("picnic-table", 290, -270, -0.3));
  return out;
}

export type GrowthKind =
  | "grass"
  | "wispy"
  | "dune"
  | "fern"
  | "bush"
  | "privet"
  | "laurel"
  | "juniper"
  | "flowering"
  | "rose"
  | "flowers3"
  | "flowers4"
  | "rock";

/** The model (public/models/nature/<name>.glb) each kind is drawn with. */
export const GROWTH_MODELS: Record<GrowthKind, string> = {
  grass: "grass-common-tall-lo",
  wispy: "grass-wispy-short-lo",
  // the tall tuft again, drawn bigger and farther along the dunes
  dune: "grass-common-tall-lo",
  fern: "fern-1-lo",
  // the shrubs are photoreal downloads (docs/assets.md, art/nature/real_shrubs.md)
  bush: "shrub-boxwood-lo",
  privet: "shrub-privet-lo",
  laurel: "shrub-laurel-lo",
  juniper: "shrub-juniper-lo",
  flowering: "shrub-flowering-lo",
  rose: "shrub-rose-lo",
  flowers3: "flower-3-group-lo",
  flowers4: "flower-4-group-lo",
  rock: "rock-medium-1-lo",
};

/**
 * The shrubs' near twins (public/models/nature/<name>.glb, 4-13k triangles):
 * the high tier draws a shrub within SHRUB_NEAR meters of the player with its
 * near twin and the rest with the `-lo` model above.
 */
export const GROWTH_NEAR_MODELS: Partial<Record<GrowthKind, string>> = {
  bush: "shrub-boxwood",
  privet: "shrub-privet",
  laurel: "shrub-laurel",
  juniper: "shrub-juniper",
  flowering: "shrub-flowering",
  rose: "shrub-rose",
};
/** Meters from the player inside which a shrub gets its near twin. */
export const SHRUB_NEAR = 26;

/** How far (m) from the player each kind is drawn on the low and high tiers. */
export const GROWTH_RANGE: Record<
  GrowthKind,
  readonly [low: number, high: number]
> = {
  grass: [10, 48],
  // the dearer tuft: high tier only
  wispy: [0, 48],
  dune: [45, 90],
  fern: [30, 80],
  bush: [45, 110],
  privet: [45, 110],
  laurel: [45, 110],
  juniper: [45, 110],
  flowering: [45, 110],
  rose: [45, 110],
  flowers3: [35, 90],
  flowers4: [35, 90],
  rock: [40, 100],
};

/** The most of one kind drawn at once, per tier (the low tier keeps it small). */
export const GROWTH_CAP = { low: 280, high: 1400 } as const;

/** A plant or rock on the lawn; CityPark draws these near the player. */
export type Growth = {
  kind: GrowthKind;
  x: number;
  z: number;
  /** Height of the ground or sill it grows from, when it is not the lawn. */
  y?: number;
  yaw: number;
  scale: number;
  /** Drawn on the high tier only (the street's extra greenery, vegetation.ts). */
  detail?: true;
};

/** A shrub for the park's borders, picked by a hash of where it stands. */
const BORDER_SHRUBS = [
  "bush",
  "privet",
  "laurel",
  "bush",
  "juniper",
  "laurel",
] as const satisfies readonly GrowthKind[];
/** A border shrub kind chosen by a hash of where it stands. */
const borderShrub = (a: number, seed: number): GrowthKind =>
  BORDER_SHRUBS[Math.floor(hash(a, seed, 44) * BORDER_SHRUBS.length)] ?? "bush";

/**
 * The park's undergrowth: tufts of grass over every lawn, hedges of bushes
 * round the edges, flower beds round the fountain and the benches, and the
 * pond's rim of rocks and ferns.
 */
export function parkGrowth(): Growth[] {
  const out: Growth[] = [];
  const add = (kind: GrowthKind, x: number, z: number, i: number, s = 1) =>
    out.push({
      kind,
      x,
      z,
      yaw: hash(x, z, i) * Math.PI * 2,
      scale: s * (0.8 + hash(x, z, i + 1) * 0.5),
    });
  // the lawns are mown (a grass texture, CityParkGround.tsx): tall clumps
  // grow only where nobody mows, along the dog yard's fence and the pond's banks
  const fence: [number, number, number, number][] = [
    [DOG_PARK.x0 - 0.8, DOG_PARK.z0, DOG_PARK.x0 - 0.8, DOG_PARK.z1],
    [DOG_PARK.x1 + 0.8, DOG_PARK.z0, DOG_PARK.x1 + 0.8, DOG_PARK.z1],
    [DOG_PARK.x0, DOG_PARK.z0 - 0.8, DOG_PARK.x1, DOG_PARK.z0 - 0.8],
  ];
  for (const [x0, z0, x1, z1] of fence) {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 2.2);
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n + (hash(x0, i, 30) - 0.5) * 0.8;
      const z = z0 + ((z1 - z0) * i) / n + (hash(z0, i, 31) - 0.5) * 0.8;
      if (hash(x, z, 32) < 0.7 && onLawn(x, z, 0.3))
        add(hash(x, z, 33) < 0.4 ? "wispy" : "grass", x, z, 34);
    }
  }
  for (let i = 0; i < 36; i++) {
    const a = hash(i, 35) * Math.PI * 2;
    const r = POND.r + 0.6 + hash(i, 36) * 1.8;
    const x = POND.x + Math.cos(a) * r;
    const z = POND.z + Math.sin(a) * r;
    if (onLawn(x, z, 0.3)) add(i % 3 === 0 ? "wispy" : "grass", x, z, 37);
  }
  // shrub borders along the north and west edges: clipped boxwood, loose
  // privet, laurel and juniper, in no fixed order
  for (let x = PARK.x0 + 2; x < LODGE.x0 - 2; x += 3.8)
    if (hash(x, 40) < 0.85) add(borderShrub(x, 40), x, PARK.z0 + 1.2, 41);
  for (let z = PARK.z0 + 6; z < PARK.z1 - 4; z += 4.2)
    if (hash(z, 42) < 0.85 && onLawn(PARK.x0 + 1.2, z, 0.5))
      add(borderShrub(z, 42), PARK.x0 + 1.2, z, 43);
  // flower beds: a ring round the fountain's plaza, drifts by the benches
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = PARK_FOUNTAIN.x + Math.cos(a) * 7.2;
    const z = PARK_FOUNTAIN.z + Math.sin(a) * 7.2;
    if (onLawn(x, z, 0.8))
      add(i % 3 === 0 ? "rose" : i % 2 ? "flowers3" : "flowers4", x, z, 50);
  }
  for (let x = PARK.x0 + 10; x < PARK.x1 - 6; x += 7) {
    const z = x % 14 < 7 ? PATH_EW.z1 + 2.6 : PATH_EW.z0 - 2.6;
    if (
      hash(x, 60) < 0.55 &&
      onLawn(x, z, 0.5) &&
      !inBox(MARKET_GREEN, x, z, 0.5)
    )
      add("flowers3", x, z, 61);
  }
  // the pond's boulders, half sunk in the bank, with a fern between some
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2 + hash(i, 69) * 0.12;
    const r = POND.r + hash(i, 68) * 0.5;
    const x = POND.x + Math.cos(a) * r;
    const z = POND.z + Math.sin(a) * r;
    if (!inBox(PARK, x, z, -0.5)) continue;
    const fern = i % 5 === 0;
    out.push({
      kind: fern ? "fern" : "rock",
      x,
      z,
      y: fern ? POND_CREST : POND_CREST - 0.07,
      yaw: hash(x, z, 70) * Math.PI * 2,
      scale: fern ? 0.9 + hash(x, z, 71) * 0.4 : 0.3 + hash(x, z, 72) * 0.3,
    });
  }
  // reeds standing in the shallows, in loose clumps
  for (let i = 0; i < 16; i++) {
    const a = (Math.floor(i / 4) / 4) * Math.PI * 2 + hash(i, 73) * 0.9;
    const r = POND.r - 0.6 + hash(i, 74) * 0.5;
    out.push({
      kind: "wispy",
      x: POND.x + Math.cos(a) * r,
      z: POND.z + Math.sin(a) * r,
      y: POND_LEVEL - 0.02,
      yaw: hash(i, 75) * Math.PI * 2,
      scale: 1.4 + hash(i, 76) * 0.8,
    });
  }
  return out;
}

/** A flat patch of worn ground on the lawn, `w` along its long side and `d` across, turned by `yaw`. */
export type WearPatch = {
  x: number;
  z: number;
  yaw: number;
  w: number;
  d: number;
};

/**
 * Bare, trodden earth on the lawns: where feet leave the path, with a scuffed
 * patch in front of every bench (the dog yard has its own dirt).
 */
export function parkWear(): WearPatch[] {
  const out: WearPatch[] = [];
  const skip = (x: number, z: number) =>
    !inBox(PARK, x, z, -0.5) ||
    inBox(LODGE, x, z, 1) ||
    Math.hypot(x - PARK_FOUNTAIN.x, z - PARK_FOUNTAIN.z) < PLAZA_R + 1 ||
    Math.hypot(x - POND.x, z - POND.z) < POND.r + 2;
  const edge = (path: ParkBox, along: "x" | "z", seed: number) => {
    const [a0, a1] = along === "x" ? [path.x0, path.x1] : [path.z0, path.z1];
    const sides =
      along === "x"
        ? ([
            [path.z0, -1],
            [path.z1, 1],
          ] as const)
        : ([
            [path.x0, -1],
            [path.x1, 1],
          ] as const);
    for (const [at, dir] of sides) {
      for (let t = a0 + 2; t < a1 - 2; t += 3.5 + hash(t, at, seed) * 3.5) {
        const w = 2.2 + hash(t, at, seed + 1) * 2.4;
        const d = 0.6 + hash(t, at, seed + 2) * 0.5;
        const off = dir * (d * 0.3 + hash(t, at, seed + 3) * 0.1);
        const x = along === "x" ? t : at + off;
        const z = along === "x" ? at + off : t;
        if (skip(x, z) || inBox(DOG_PARK, x, z, 0.5)) continue;
        out.push({ x, z, yaw: along === "x" ? 0 : Math.PI / 2, w, d });
      }
    }
  };
  edge(PATH_EW, "x", 80);
  edge(PATH_NS, "z", 90);
  for (const f of parkFurniture()) {
    if (f.kind !== "bench" || inBox(DOG_PARK, f.x, f.z, 0.5)) continue;
    // a bench faces +z at yaw 0: the scuffed ground is where feet rest
    const x = f.x + Math.sin(f.yaw) * 0.85;
    const z = f.z + Math.cos(f.yaw) * 0.85;
    out.push({ x, z, yaw: f.yaw, w: 2.3, d: 1.2 });
  }
  return out;
}

/** Lily pads on the pond: where each floats and how wide (m), clear of the boat and the middle. */
export function parkLilyPads(): { x: number; z: number; r: number }[] {
  const out: { x: number; z: number; r: number }[] = [];
  for (let c = 0; c < 4; c++) {
    // a drift of pads in each of four coves round the pond's south-west, west,
    // north-west and north shores (angles in the x-z plane, +z south)
    const base = Math.PI * (0.55 + c * 0.38);
    for (let i = 0; i < 7; i++) {
      const a = base + (hash(c, i, 80) - 0.5) * 0.55;
      const d = POND.r - 1.5 - hash(c, i, 81) * 1.6;
      out.push({
        x: POND.x + Math.cos(a) * d,
        z: POND.z + Math.sin(a) * d,
        r: 0.22 + hash(c, i, 82) * 0.2,
      });
    }
  }
  return out;
}
