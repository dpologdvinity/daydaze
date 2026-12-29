// Facade detail: the doors, window frames, shop fronts and cornices hung on the flat
// street faces of the dream bodies (the five kinds in FLAT_FACE), built from
// the Downtown City MegaKit's modules (art/city/facade_bays.py, drawn
// once instanced by the higher tiers; the real facades draw them now).
//
// The bodies carry their own arched windows, balconies and entry, drawn
// stretched to each footprint (art/city/build_dream_city.py), so a bay may
// only stand where those leave the wall bare. OCCUPIED mirrors that script as
// boxes in the model's own 20 by 16 m units; each box scales with its
// module's `sx` and `sy` (dream.ts) like the model does. Cornices go under
// every wall's cap and are always free. Everything is pure and deterministic
// (hash), so a street dresses the same way on every load. Each family and
// style is a data row: a new look is a row, not code.
import type { DreamKind } from "./dream.ts";
import { dreamBuilding, dreamKindOf, type DreamSpot } from "./dream.ts";
import { BUILDINGS, type Building } from "../layout.ts";
import { FLAT_FACE } from "./clutter.ts";
import { OVERVIEW_RANGE_SCALE } from "../street/furniture.ts";
import { hash, pick } from "../hash.ts";
import { typedKeys } from "../../core/typed.ts";

/** Sidewalk tops stand this high (plan.ts), and so do the bodies' feet. */
const SIDEWALK_TOP = 0.14;
/** One story (m), as the facades and clutter count them. */
export const STOREY = 3.4;
/** A window or shop bay is this wide (the kit's two 2 m modules). */
export const BAY_WIDTH = 4;
/** Bays are set this far apart along the wall. */
const BAY_GAP = 0.2;
/** The body's front wall stands this far from its center, in model meters,
 * and its plinth is this tall (build_dream_city.py `base`). */
const WALL_FRONT = 7.75;
/** Model-meter height of the plinth under the flat face. */
const PLINTH = 0.5;
/** A bay stands this share of the model depth out, so it clears the stone
 * courses (0.15) that run across the face and reads as a surround. */
const OUT = 0.2;
/** Keep clear of an authored feature by this many meters. */
const PAD = 0.3;
/** A cornice is this tall (the kit's module); its top is flush with the wall's. */
const CORNICE_HEIGHT = 1;
/** A window or shop bay leaves at least this much under the wall top for each cornice. */
export const CORNICE_ROOM: Record<CorniceVariant, number> = {
  "c-trim": 1.1,
  "c-metal": 1.1,
  "c-brick": 1.1,
  "c-trim-frieze": 1.1,
  "c-double": 1.65,
  "c-trim-guard": 1.7,
  "c-metal-guard": 1.72,
  "c-brick-guard": 1.72,
};
/** Bays never touch the ground storey within this of the door's center. */
const DOOR_CLEAR = BAY_WIDTH / 2 + 1;
/** The most stories of bays on a column. */
const MAX_FLOORS = 6;
/** The scan for a free story moves up this much (m) at a time. */
const SCAN = 0.2;

/** The kit's module names (nodes of facade.glb) by family: windows, shop
 * fronts, doors and cornices. */
export const BAY_FAMILIES = {
  window: [
    "w-inset",
    "w-double",
    "w-curved",
    "w-metal",
    "w-pair",
    "w-pair-trim",
    "w-arch-small",
    "w-arch",
  ],
  shop: [
    "s-display",
    "s-green",
    "s-shutter",
    "s-door-l",
    "s-door-r",
    "s-full",
    "s-mixed",
    "s-wooden",
  ],
  door: [
    "d-trim",
    "d-wooden",
    "d-metal",
    "d-metal-1",
    "d-metal-2",
    "d-metal-3",
    "d-trim-2",
    "d-wooden-3",
  ],
  cornice: [
    "c-trim",
    "c-metal",
    "c-brick",
    "c-trim-guard",
    "c-trim-frieze",
    "c-metal-guard",
    "c-brick-guard",
    "c-double",
  ],
} as const;
/** A bay family name (window, shop, door or cornice). */
export type BayFamily = keyof typeof BAY_FAMILIES;
/** A cornice module name. */
export type CorniceVariant = (typeof BAY_FAMILIES.cornice)[number];
/** Any module name of any family. */
export type BayVariant = (typeof BAY_FAMILIES)[BayFamily][number];
/** Every variant: the node names in public/models/city-dream/facade.glb. */
export const BAY_VARIANTS: readonly BayVariant[] = [
  ...BAY_FAMILIES.window,
  ...BAY_FAMILIES.shop,
  ...BAY_FAMILIES.door,
  ...BAY_FAMILIES.cornice,
];

/** The trim colors a frame is tinted with: the dream palette's pale stone,
 * ivory, rose, gold, teal, jade, pink and dusk (build_dream_city.py). */
export const TRIMS = [
  "#fff0d3",
  "#eee2c9",
  "#e3b6ab",
  "#c59c52",
  "#478f8b",
  "#347b77",
  "#b96f86",
  "#c8b5a6",
] as const;

/** A building's look: the windows, shop fronts and doors it draws from, its cornice and trim. */
export type Style = {
  name: string;
  windows: readonly BayVariant[];
  shops: readonly BayVariant[];
  doors: readonly BayVariant[];
  cornice: CorniceVariant;
  /** Index into TRIMS. */
  trim: number;
};

/** The eight looks a building may wear, picked by a hash of its first module. */
export const STYLES: readonly Style[] = [
  {
    name: "brownstone",
    doors: ["d-wooden", "d-wooden-3"],
    windows: ["w-inset", "w-double"],
    shops: ["s-wooden", "s-door-l", "s-green"],
    cornice: "c-trim",
    trim: 0,
  },
  {
    name: "tenement",
    doors: ["d-metal-1", "d-metal"],
    windows: ["w-pair-trim", "w-metal"],
    shops: ["s-display", "s-shutter"],
    cornice: "c-brick",
    trim: 1,
  },
  {
    name: "deco",
    doors: ["d-metal-2", "d-metal-3"],
    windows: ["w-metal", "w-curved"],
    shops: ["s-full", "s-mixed"],
    cornice: "c-metal-guard",
    trim: 3,
  },
  {
    name: "shophouse",
    doors: ["d-trim", "d-wooden"],
    windows: ["w-arch", "w-arch-small"],
    shops: ["s-green", "s-door-r"],
    cornice: "c-trim-frieze",
    trim: 5,
  },
  {
    name: "candy",
    doors: ["d-trim-2", "d-trim"],
    windows: ["w-pair", "w-inset"],
    shops: ["s-display", "s-wooden"],
    cornice: "c-trim",
    trim: 2,
  },
  {
    name: "harbor",
    doors: ["d-metal-3", "d-wooden-3"],
    windows: ["w-pair-trim", "w-double"],
    shops: ["s-full", "s-door-l"],
    cornice: "c-double",
    trim: 4,
  },
  {
    name: "loft",
    doors: ["d-metal", "d-metal-1"],
    windows: ["w-metal", "w-pair"],
    shops: ["s-shutter", "s-mixed"],
    cornice: "c-metal",
    trim: 7,
  },
  {
    name: "boulevard",
    doors: ["d-trim-2", "d-metal-2"],
    windows: ["w-curved", "w-arch"],
    shops: ["s-display", "s-door-r"],
    cornice: "c-trim-guard",
    trim: 6,
  },
];

/** A box on the model's face, in the model's own units: along the wall from
 * its middle and up from the ground. */
export type Box = { x0: number; x1: number; y0: number; y1: number };

const box = (x0: number, x1: number, y0: number, y1: number): Box => ({
  x0,
  x1,
  y0,
  y1,
});
/** A box and its mirror across the wall's middle. */
const both = (x0: number, x1: number, y0: number, y1: number): Box[] => [
  box(x0, x1, y0, y1),
  box(-x1, -x0, y0, y1),
];
/** A row of windows `half` either side of each x, over the given rows. */
const row = (
  xs: readonly number[],
  half: number,
  rows: readonly (readonly [number, number])[],
): Box[] =>
  xs.flatMap((x) => rows.map(([y0, y1]) => box(x - half, x + half, y0, y1)));

/** Every body's entry arch (`base` in build_dream_city.py): 3.2 by 4.8 model
 * meters, its foot at 0.52; the kit's doors are 2 by 3 m. */
const ENTRY_WIDTH = 3.2;
const ENTRY_HEIGHT = 4.8;
const DOOR_WIDTH = 2;
const DOOR_HEIGHT = 3;
/** The entry arch's box on the face (a little taller than ENTRY_HEIGHT: its crown). */
const ENTRY = box(-1.6, 1.6, PLINTH, 5.4);

/** What the five flat-faced bodies draw on their street face, as boxes. Keep
 * in step with palazzo(), theater(), heritage(), storybook() and terrace() in
 * art/city/build_dream_city.py. */
export const OCCUPIED: Partial<Record<DreamKind, readonly Box[]>> = {
  palazzo: [
    ENTRY,
    ...row([-6.8, -3.6, 3.6, 6.8], 1.2, [
      [1.4, 5],
      [7, 10.6],
    ]),
    ...both(5, 9, 6.5, 7.7), // balconies
    ...both(5.25, 8.75, 4.6, 6.8), // their ivy
    ...both(8.8, 9.2, 0.8, 12.5), // pilasters
    ...both(1.7, 2.1, 0.8, 12.5),
    box(-1.5, 1.5, 6.2, 10.8), // the central arch and its relief
    box(-2.5, 2.5, 5.9, 7.1), // its balcony
  ],
  theater: [
    ENTRY,
    box(-5.9, 5.9, 5.6, 15.6), // the great arch and its gold bands
    box(-6, 6, 5.2, 6), // the gold shelf and domes
    ...both(6.35, 6.65, 1, 10.2), // gilded pilasters
    ...both(7.85, 8.15, 1, 10.2),
    ...both(7.25, 8.75, 1.3, 5.8), // the side arches
  ],
  heritage: [
    ENTRY,
    ...row([-6.5, -3.2, 3.2, 6.5], 1.1, [
      [1.4, 5],
      [7, 10.6],
    ]),
    box(0.7, 5.7, 6.4, 7.6), // the balcony
    box(4, 8, 9.4, 12.4), // the ivy
    ...row([-3.2, 3.2, 6.5], 1.55, [[8.8, 12.5]]), // shutters
  ],
  storybook: [
    ENTRY,
    ...row([-7, -3.8, 3.8, 7], 1.1, [
      [1.2, 4.8],
      [6, 9.6],
    ]),
    ...both(5.5, 8.5, 7.8, 11.1), // shutters
    box(-8.75, 8.75, 10.5, 10.95), // the timber band
    box(-2.5, 2.5, 6, 7.3), // the balcony
    ...both(5, 9, 8.7, 11), // ivy
  ],
  terrace: [
    ENTRY,
    ...row([-6.8, -3.5, 3.5, 6.8], 1.15, [[1.1, 6.6]]),
    box(-3.5, 3.5, 6.3, 7.5), // the balcony
    ...both(5.4, 8.2, 6.1, 9.8), // vines
  ],
};

/** One bay: a kit module hung on a wall. */
export type Bay = {
  variant: BayVariant;
  family: BayFamily;
  building: string;
  /** The dream module (`<building>:<n>`, dream.ts) whose face it hangs on. */
  module: string;
  /** World position of the bay's back middle; `y` is its bottom. */
  x: number;
  y: number;
  z: number;
  /** The wall's yaw: the model's +z, out of the wall, points (sin, cos). */
  yaw: number;
  /** Scale along the wall and up: cornices fit the wall's width exactly,
   * doors fit their arch. */
  scaleX: number;
  scaleY: number;
  /** Index into TRIMS. */
  trim: number;
};

/** The family a variant name belongs to (cornice if unknown). */
const familyOf = (variant: BayVariant): BayFamily =>
  typedKeys(BAY_FAMILIES).find((f) =>
    BAY_FAMILIES[f].some((v) => v === variant),
  ) ?? "cornice";

/** A module's wall: where its front face stands and how it is scaled. */
export type Wall = {
  /** World middle of the face, at the ground. */
  x: number;
  z: number;
  yaw: number;
  width: number;
  sx: number;
  sy: number;
  /** World height of the wall's top (under its cap). */
  top: number;
};

/** The wall of a dream module: its face stands `WALL_FRONT` model meters (scaled
 * by depth) in front of the module's center, and its top at the flat face's
 * height scaled by the body's `sy`. */
function wallFor(spot: DreamSpot): Wall {
  const flatTop = FLAT_FACE[spot.kind] ?? 0;
  const reach = WALL_FRONT * spot.sz;
  return {
    x: spot.x + Math.sin(spot.yaw) * reach,
    z: spot.z + Math.cos(spot.yaw) * reach,
    yaw: spot.yaw,
    width: spot.sx * 20,
    sx: spot.sx,
    sy: spot.sy,
    top: SIDEWALK_TOP + (PLINTH + flatTop) * spot.sy,
  };
}

/** The modules of a building, as dream.ts sets them (no view-dependent pick). */
const modulesOf = (b: Building): DreamSpot[] => dreamBuilding(b, [0, 0], 0);

/** The wall of one of a building's modules, by id. */
export function wallOf(b: Building, module: string): Wall {
  const spot = modulesOf(b).find((m) => m.id === module);
  if (!spot) throw new Error(`${b.id} has no module ${module}`);
  return wallFor(spot);
}

/** Whether a bay of one story with its bottom at `y`, centered `along` the
 * wall, clears the authored features of `kind` and the door's passage
 * (`door`: where the door stands along this wall, when it does). */
function free(
  kind: DreamKind,
  wall: Wall,
  along: number,
  y: number,
  door: number | undefined,
): boolean {
  const lo = along - BAY_WIDTH / 2;
  const hi = along + BAY_WIDTH / 2;
  if (door !== undefined && Math.abs(along - door) < DOOR_CLEAR && y < 5.5)
    return false;
  for (const o of OCCUPIED[kind] ?? []) {
    const x0 = o.x0 * wall.sx - PAD;
    const x1 = o.x1 * wall.sx + PAD;
    const y0 = SIDEWALK_TOP + o.y0 * wall.sy - PAD;
    const y1 = SIDEWALK_TOP + o.y1 * wall.sy + PAD;
    if (hi > x0 && lo < x1 && y + STOREY > y0 && y < y1) return false;
  }
  return true;
}

/** Where the building's door is along `wall` from its middle, in meters (the
 * door's offset on the face), or undefined without a door. */
const doorAlong = (b: Building, wall: Wall): number | undefined => {
  if (!b.door) return undefined;
  const cos = Math.cos(wall.yaw);
  const sin = Math.sin(wall.yaw);
  return (
    (b.door.position[0] - wall.x) * cos - (b.door.position[1] - wall.z) * sin
  );
};

/** The bays on one building's street face (none for a gate or a round body). */
export function facadeBays(b: Building): Bay[] {
  const kind = dreamKindOf(b);
  if (b.style === "gate" || FLAT_FACE[kind] === undefined) return [];
  const modules = modulesOf(b);
  const style = pick(STYLES, hash(modules[0].x, modules[0].z, 601));
  const out: Bay[] = [];
  for (const m of modules) {
    // a landmark hall is drawn from its own model, not the body
    if (m.landmark) continue;
    const wall = wallFor(m);
    const cos = Math.cos(m.yaw);
    const sin = Math.sin(m.yaw);
    const reach = OUT * m.sz;
    const place = (
      variant: BayVariant,
      along: number,
      y: number,
      scaleX = 1,
      scaleY = 1,
    ) =>
      out.push({
        variant,
        family: familyOf(variant),
        building: b.id,
        module: m.id,
        x: wall.x + along * cos + reach * sin,
        y,
        z: wall.z - along * sin + reach * cos,
        yaw: m.yaw,
        scaleX,
        scaleY,
        trim: style.trim,
      });
    // the cornice runs the wall's width, under the cap
    const pieces = Math.max(1, Math.round(wall.width / (BAY_WIDTH + BAY_GAP)));
    const step = wall.width / pieces;
    for (let i = 0; i < pieces; i++)
      place(
        style.cornice,
        -wall.width / 2 + step * (i + 0.5),
        wall.top - CORNICE_HEIGHT,
        step / BAY_WIDTH,
      );
    // a door in the entry arch (3.2 by 4.8 model meters, at the middle)
    place(
      pick(style.doors, hash(m.x, m.z, 602)),
      0,
      SIDEWALK_TOP + ENTRY.y0 * m.sy + 0.02,
      Math.min(1, Math.max(0.35, (ENTRY_WIDTH * m.sx - 0.3) / DOOR_WIDTH)),
      Math.min(1, (ENTRY_HEIGHT * m.sy - 0.4) / DOOR_HEIGHT),
    );
    // window and shop bays fill the columns the face leaves free
    const columns = Math.floor((wall.width - 0.4) / (BAY_WIDTH + BAY_GAP));
    const span = columns * (BAY_WIDTH + BAY_GAP);
    const door = doorAlong(b, wall);
    for (let c = 0; c < columns; c++) {
      const along = -span / 2 + (BAY_WIDTH + BAY_GAP) * (c + 0.5);
      let y = SIDEWALK_TOP + PLINTH * m.sy;
      for (
        let floor = 0;
        floor < MAX_FLOORS &&
        y + STOREY <= wall.top - CORNICE_ROOM[style.cornice];
      ) {
        if (!free(kind, wall, along, y, door)) {
          y += SCAN;
          continue;
        }
        const roll = hash(m.x, m.z, along, floor);
        place(
          y < SIDEWALK_TOP + PLINTH * m.sy + 1
            ? pick(style.shops, roll)
            : pick(style.windows, roll),
          along,
          y,
        );
        y += STOREY;
        floor++;
      }
    }
  }
  return out;
}

/** Every bay in the city. */
export const BAYS: readonly Bay[] = BUILDINGS.flatMap(facadeBays);

/** How far (meters) a family is drawn from the player on the higher tiers:
 * the cornices read from the street's length, frames only near. The low tier
 * draws none (CityFurniture's ranges, budget.ts). */
export const BAY_RANGE: Record<BayFamily, number> = {
  cornice: 80,
  door: 55,
  window: 55,
  shop: 55,
};

/** The bays to draw from `from` (overview: the camera is pulled out). */
export function baysWithin(
  from: readonly [number, number],
  overview: boolean,
): Bay[] {
  const k = overview ? OVERVIEW_RANGE_SCALE : 1;
  return BAYS.filter(
    (s) => Math.hypot(s.x - from[0], s.z - from[1]) <= BAY_RANGE[s.family] * k,
  );
}

/** A ground- or first-floor window sill on a building's street face. */
export type FacadeWindow = {
  building: string;
  module: string;
  /** World point on the wall plane (`wallFor`), at sill height `y`. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  width: number;
  /** Outward meters from `x, z` to clear the wall's stone sill or bay frame. */
  sillReach: number;
  /** Outward meters from `x, z` to sit flush on the wall's flat/stone face. */
  wallReach: number;
  floor: 0 | 1;
  source: "authored" | BayVariant;
};

/** A row of the bodies' own windows: model-meter centers `xs` along the wall,
 * the sill height `y0` and the window `width`, on story `floor` (0 or 1). */
type AuthoredWindowRow = {
  floor: 0 | 1;
  xs: readonly number[];
  y0: number;
  width: number;
};

/** Ground- and first-floor authored window sills clear of balconies and entries. */
const AUTHORED_WINDOWS: Partial<
  Record<DreamKind, readonly AuthoredWindowRow[]>
> = {
  palazzo: [
    { floor: 0, xs: [-6.8, -3.6, 3.6, 6.8], y0: 1.4, width: 2.4 },
    { floor: 1, xs: [-3.6, 3.6], y0: 7, width: 2.4 },
  ],
  heritage: [
    { floor: 0, xs: [-6.5, -3.2, 3.2, 6.5], y0: 1.4, width: 2.2 },
    { floor: 1, xs: [-6.5, -3.2, 6.5], y0: 7, width: 2.2 },
  ],
  storybook: [
    { floor: 0, xs: [-7, -3.8, 3.8, 7], y0: 1.2, width: 2.2 },
    { floor: 1, xs: [-7, -3.8, 3.8, 7], y0: 6, width: 2.2 },
  ],
  terrace: [{ floor: 0, xs: [-6.8, -3.5, 3.5, 6.8], y0: 1.1, width: 2.3 }],
  theater: [{ floor: 0, xs: [-8, 8], y0: 1.3, width: 1.5 }],
};

/** Height of the sill above `bay.y` for window bays that have a sill (`facade.glb`). */
const WINDOW_SILL: Partial<Record<BayVariant, number>> = {
  "w-arch": 0.786,
  "w-arch-small": 0.643,
  "w-curved": 0.548,
  "w-inset": 0.744,
  "w-pair": 0.562,
  "w-pair-trim": 0.487,
};

/** Ground- and first-floor window sills on one building's street face. */
export function facadeWindows(b: Building): FacadeWindow[] {
  const kind = dreamKindOf(b);
  if (b.style === "gate" || FLAT_FACE[kind] === undefined) return [];
  const modules = modulesOf(b);
  const bays = facadeBays(b);
  const out: FacadeWindow[] = [];
  for (const m of modules) {
    if (m.landmark) continue;
    const wall = wallFor(m);
    const cos = Math.cos(m.yaw);
    const sin = Math.sin(m.yaw);
    const door = doorAlong(b, wall);
    for (const group of AUTHORED_WINDOWS[kind] ?? []) {
      for (const mx of group.xs) {
        const along = mx * m.sx;
        if (
          group.floor === 0 &&
          door !== undefined &&
          Math.abs(along - door) < DOOR_CLEAR
        )
          continue;
        out.push({
          building: b.id,
          module: m.id,
          x: wall.x + along * cos,
          y: SIDEWALK_TOP + group.y0 * m.sy,
          z: wall.z - along * sin,
          yaw: m.yaw,
          width: group.width * m.sx,
          sillReach: 0.25 * m.sz + 0.14,
          wallReach: 0.15 * m.sz + 0.08,
          floor: group.floor,
          source: "authored",
        });
      }
    }
    for (const bay of bays) {
      if (bay.module !== m.id || bay.family !== "window" || bay.y >= 8)
        continue;
      const sill = WINDOW_SILL[bay.variant];
      if (sill === undefined) continue;
      const along = (bay.x - wall.x) * cos - (bay.z - wall.z) * sin;
      const floor: 0 | 1 =
        bay.y < SIDEWALK_TOP + PLINTH * m.sy + STOREY * 0.5 ? 0 : 1;
      const subOffsets =
        bay.variant === "w-pair" || bay.variant === "w-pair-trim"
          ? [-bay.scaleX, bay.scaleX]
          : [0];
      const subWidth =
        subOffsets.length > 1 ? 1.8 * bay.scaleX : BAY_WIDTH * bay.scaleX;
      for (const off of subOffsets)
        out.push({
          building: b.id,
          module: m.id,
          x: wall.x + (along + off) * cos,
          y: bay.y + sill * bay.scaleY,
          z: wall.z - (along + off) * sin,
          yaw: m.yaw,
          width: subWidth,
          sillReach: 0.25 * m.sz + 0.18,
          wallReach: 0.15 * m.sz + 0.08,
          floor,
          source: bay.variant,
        });
    }
  }
  return out;
}

/** Every ground- and first-floor window sill in the city. */
export const FACADE_WINDOWS: readonly FacadeWindow[] =
  BUILDINGS.flatMap(facadeWindows);
