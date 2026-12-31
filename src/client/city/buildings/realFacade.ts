// Real-city building geometry: every building in layout.ts (drawn as its
// footprint's bounding box) becomes a merged
// mesh of walls, recessed windows with sills and lintels, cornices, parapets,
// storefronts, stoops, fire escapes, water towers and roof units, in the
// proportions of New York walk-ups, cast-iron lofts, brownstones, pre-war
// blocks and glass towers (references: Greene St SoHo, Orchard St LES, Park
// Slope). Walls carry no UVs: RealBuildings.tsx samples scanned PBR sets from
// a texture array by world position, picking the layer and repeat written
// into the `aTex` attribute here (`aTex.x` = layer, `aTex.y` = signed repeats
// per meter, `aTex.z` = the wall's top height for the grime shader). Pure
// geometry; no React. Also exports the spot lists other layers hang props on
// (roof clutter, doors, cornices, water towers) and the sign/decal atlas layout.
import * as THREE from "three";
import type { Building } from "../../../game/city/layout.ts";
import { BUILDINGS } from "../../../game/city/layout.ts";
import { facingOf } from "../../../game/city/street/dressing.ts";
import { hash } from "../../../game/city/hash.ts";
import { walkInFor } from "../../../game/city/buildings/walkIns.ts";
import type { Vec2 } from "../../../game/core/walk.ts";

/** Scanned wall sets by array layer: id in public/textures and repeats per meter. */
export const WALL_SETS = [
  ["red_brick_03", 0.45],
  ["brown_brick_02", 0.45],
  ["yellow_brick", 0.45],
  ["painted_brick", 0.45],
  ["white_bricks", 0.45],
  ["dark_brick_wall", 0.45],
  ["brick_wall_005", 0.45],
  ["worn_brick_wall", 0.45],
  ["factory_brick", 0.45],
  ["large_sandstone_blocks", 0.3],
  ["sandstone_blocks_05", 0.4],
  ["white_sandstone_blocks_02", 0.4],
  ["white_stucco", 0.5],
  ["yellow_plaster", 0.5],
  ["grey_plaster_02", 0.5],
  ["blue_plaster_wall", 0.5],
  ["concrete_panels", 0.25],
  ["precast_concrete_wall", 0.3],
  ["bitumen", 0.5],
  ["tarred_gravel", 0.5],
  ["painted_plaster_wall", 0.5],
  // a negative repeat turns the scan a quarter: planks run along the wall
  ["weathered_plank_siding", -0.5],
  ["white_planks_clean", -0.5],
  ["grey_roof_01", 0.4],
  ["roof_slates_02", 0.4],
  ["painted_metal_shutter", 0.6],
] as const;
/** A wall texture set id from WALL_SETS. */
type WallSet = (typeof WALL_SETS)[number][0];
/** The array layer of a wall set (-1 if the id is not in `WALL_SETS`). */
const layerOf = (id: WallSet): number => WALL_SETS.findIndex(([k]) => k === id);

/** Material groups of a building geometry, in RealBuildings' material order. */
export const GROUPS = [
  "wall",
  "glass",
  "metal",
  "paint",
  "sign",
  "decal",
] as const;

/** The decal atlas (RealBuildings draws it, 2048x1024): eight 256x384 poster
 * cells across the top, then eight 512x320 graffiti cells in two rows. */
export const POSTERS = 8;
/** Spray-tag cells in the decal atlas (two rows of four). */
export const TAGS = 8;
/** UV rectangle [u0, v0, u1, v1] of poster cell `k` in the decal atlas. */
export function posterUv(k: number): [number, number, number, number] {
  return [k / POSTERS, 1 - 384 / 1024, (k + 1) / POSTERS, 1];
}
/** UV rectangle [u0, v0, u1, v1] of spray-tag cell `j` in the decal atlas. */
export function tagUv(j: number): [number, number, number, number] {
  const col = j % 4,
    row = Math.floor(j / 4);
  const y0 = 384 + row * 320;
  return [col / 4, 1 - (y0 + 320) / 1024, (col + 1) / 4, 1 - y0 / 1024];
}

/** Shop names painted on the sign bands (RealBuildings draws the atlas):
 * the generic trades of any American block, one row each. */
export const SIGN_TEXTS = [
  "DELI & GROCERY",
  "LAUNDROMAT",
  "PIZZA",
  "NAILS & SPA",
  "PHARMACY",
  "DRY CLEANERS",
  "99¢ DISCOUNT",
  "BAGELS",
  "HARDWARE",
  "BARBER SHOP",
  "TAX & NOTARY",
  "FLORIST",
  "SHOE REPAIR",
  "OPTICAL",
  "FAMILY DENTAL",
  "PHONE REPAIR",
  "FRESH FISH MARKET",
  "CHINESE RESTAURANT",
  "HALAL FOOD",
  "TACOS",
  "COFFEE",
  "DINER",
  "LOCKSMITH",
  "PET SUPPLY",
  "HAIR SALON",
  "VARIETY STORE",
  "FITNESS",
  "YOGA",
  "BOOKS",
  "RECORDS",
  "VINTAGE",
  "THRIFT",
  "BAKERY",
  "ICE CREAM",
  "JUICE BAR",
  "KARAOKE",
  "PRINTING & COPIES",
  "FURNITURE",
  "MATTRESS OUTLET",
  "BIKE SHOP",
  "SUSHI",
  "RAMEN",
  "FRIED CHICKEN",
  "BUBBLE TEA",
  "SANDWICHES",
  "NAIL SALON",
  "CHECK CASHING",
  "URGENT CARE",
  "PAWN & JEWELRY",
  "BEAUTY SUPPLY",
  "TATTOO",
  "ELECTRONICS",
  "SMOOTHIES",
  "DUMPLINGS",
  "SOUVENIRS",
  "SURF SHOP",
] as const;

/** Every venue's own name (BUILDINGS' `sign` texts), painted on its band
 * instead of a trade, in the atlas's light rows after the trades. */
export const VENUE_SIGN_TEXTS: readonly string[] = [
  ...new Set(BUILDINGS.flatMap((b) => (b.sign ? [b.sign.text] : []))),
].sort();

/**
 * The shop-sign atlas (RealBuildings' signMaterial draws it): 512 x 64
 * cells, four to a 2048-wide row. The trades come twice, dark lettering on
 * white (the vertex color tints the board) then white on black (it tints
 * the letters); venue names come once, dark on white. Its height stays
 * under 8,192 px, the texture limit of many GPUs (signAtlas.test.ts).
 */
export const SIGN_CELL = { w: 512, h: 64, cols: 4 } as const;
/** Sign atlas rows in order: light boards, dark boards, then venue signs. */
export const SIGN_ROWS: readonly { text: string; dark: boolean }[] = [
  ...SIGN_TEXTS.map((text) => ({ text, dark: false })),
  ...SIGN_TEXTS.map((text) => ({ text, dark: true })),
  ...VENUE_SIGN_TEXTS.map((text) => ({ text, dark: false })),
];
/** Atlas size in px, derived from the rows and cell size. */
export const SIGN_ATLAS = {
  width: SIGN_CELL.w * SIGN_CELL.cols,
  height: Math.ceil(SIGN_ROWS.length / SIGN_CELL.cols) * SIGN_CELL.h,
} as const;
/** A cell's top-left corner in atlas pixels. */
export function signCell(i: number): { x: number; y: number } {
  return {
    x: (i % SIGN_CELL.cols) * SIGN_CELL.w,
    y: Math.floor(i / SIGN_CELL.cols) * SIGN_CELL.h,
  };
}

/** Sign board tints: the first SIGN_LIGHT tint a white board with dark
 * lettering (the atlas's light rows); the rest tint the lettering on a
 * black board (its dark rows). */
const SIGN_TINTS = [
  "#f4ecd8",
  "#ffffff",
  "#f2c230",
  "#efe6c8",
  "#f0d8a0",
  "#e8463c",
  "#3fbf7f",
  "#4f8fe6",
  "#f2c230",
  "#f0f0f0",
] as const;
/** How many of the sign tints are light boards (the rest are dark). */
const SIGN_LIGHT = 5;
/** The building styles a recipe can choose; each has its own massing, windows
 * and trim in buildingGeometry. */
export type Archetype =
  | "walkup"
  | "castiron"
  | "brownstone"
  | "prewar"
  | "tower"
  | "loft"
  | "beach"
  | "house"
  | "stucco";

/** One building's recipe: picked from its style, district and a hash of its id. */
export type Recipe = {
  archetype: Archetype;
  /** Wall scan, and the color multiplied over it. */
  wall: WallSet;
  tint: string;
  /** Scan and color of the trim (sills, lintels, cornice, stoop). */
  trim: WallSet;
  trimTint: string;
  /** Meters: storey height, window-to-window spacing along the wall, window
   * size, and how deep a window is recessed. */
  floorHeight: number;
  bayWidth: number;
  windowWidth: number;
  windowHeight: number;
  reveal: number;
  /** Height of the ground floor (m), taller than the upper storeys. */
  groundHeight: number;
  storefront: boolean;
  fireEscape: boolean;
  waterTower: boolean;
  /** Cornice projection/height scale (m); 0 for none. */
  cornice: number;
  /** Window frames and mullions. */
  frame: string;
};

/** Brick scans that read as New York brick (the pick list; red repeats to weight it) */
// the scans that read as New York brick (brown_brick_02 is a rubble
// sandstone, dark_brick_wall a glazed black brick: neither is a street here)
const BRICKS: WallSet[] = [
  "red_brick_03",
  "yellow_brick",
  "brick_wall_005",
  "factory_brick",
  "red_brick_03",
  "worn_brick_wall",
];
/** Painted-brick looks: a wall scan with the tint it takes. */
// painted brick: the white scans take a tint; painted_brick is a sky blue
const PAINTED: { wall: WallSet; tint: string }[] = [
  { wall: "white_sandstone_blocks_02", tint: "#e8e2d6" },
  { wall: "white_bricks", tint: "#d8d4cc" },
  { wall: "white_sandstone_blocks_02", tint: "#8a8f8c" },
  { wall: "white_bricks", tint: "#b7c2b8" },
  { wall: "white_sandstone_blocks_02", tint: "#4a4f4f" },
  { wall: "painted_brick", tint: "#ffffff" },
];
/** Wall tints for pastel stucco buildings. */
const PASTELS = [
  "#f3e6d2",
  "#dcebe4",
  "#f5d9d4",
  "#dde4f0",
  "#f6efc9",
  "#e4d7ea",
  "#cfe5e9",
  "#f0dfc8",
];

/** A deterministic random stream per building: the same id always gives the
 * same salt -> [0,1) values, so a building looks identical on every load. */
function seeded(b: Building): (salt: number) => number {
  let seed = 0;
  for (let i = 0; i < b.id.length; i++)
    seed = (seed * 31 + b.id.charCodeAt(i)) % 100003;
  return (salt) => hash(seed, salt);
}

/** The archetype a building draws: its district sets the street, its height
 * and style the kind, and the id's hash varies neighbors. */
export function recipeOf(b: Building): Recipe {
  const r = seeded(b);
  const tall = b.height >= 30;
  const mid = b.height >= 18;
  let archetype: Archetype;
  switch (b.neighborhood) {
    case "downtown":
      archetype =
        b.style === "glass" || b.style === "tower" || (tall && r(1) < 0.5)
          ? "tower"
          : mid
            ? "prewar"
            : r(2) < 0.4
              ? "castiron"
              : "walkup";
      break;
    case "uptown":
      archetype = tall ? "prewar" : b.height <= 16 ? "brownstone" : "prewar";
      break;
    case "beachside":
      archetype = b.style === "deck" || r(3) < 0.8 ? "beach" : "stucco";
      break;
    case "arts-district":
      archetype =
        b.style === "warehouse" ? "loft" : r(4) < 0.5 ? "castiron" : "walkup";
      break;
    case "suburbia":
      archetype = r(5) < 0.85 ? "house" : "brownstone";
      break;
    case "fairground":
      archetype = "stucco";
      break;
    default:
      // nightlife row, Little Manila, Chinatown and Koreatown: tenement streets
      archetype =
        b.style === "warehouse"
          ? "loft"
          : tall
            ? "prewar"
            : r(6) < 0.12
              ? "castiron"
              : "walkup";
  }
  const brick = BRICKS[Math.floor(r(7) * BRICKS.length)] ?? "red_brick_03";
  const painted = PAINTED[Math.floor(r(8) * PAINTED.length)] ?? PAINTED[0];
  const pastel = b.color ?? PASTELS[Math.floor(r(9) * PASTELS.length)];
  const storefrontStyle =
    b.style === "storefront" ||
    b.style === "club" ||
    b.style === "velvet" ||
    b.style === "billboard" ||
    b.door !== undefined;
  const base: Omit<Recipe, "archetype"> = {
    wall: brick,
    tint: "#ffffff",
    trim: "sandstone_blocks_05",
    trimTint: "#cfc5b4",
    floorHeight: 3.3,
    bayWidth: 3.4,
    windowWidth: 1.15,
    windowHeight: 1.75,
    reveal: 0.22,
    groundHeight: 4.1,
    storefront: storefrontStyle,
    fireEscape: r(10) < 0.75,
    waterTower: r(11) < 0.45,
    cornice: 0.8,
    frame: r(24) < 0.5 ? "#e9e6df" : "#1c1c1e",
  };
  switch (archetype) {
    case "walkup":
      return {
        ...base,
        archetype,
        ...(r(12) < 0.25 ? painted : {}),
        trimTint: r(13) < 0.5 ? "#b9ad98" : "#6b6459",
      };
    case "castiron":
      return {
        ...base,
        archetype,
        wall: "painted_plaster_wall",
        tint: ["#efe6d2", "#e4ddd0", "#d9cfbd", "#c9c6bf"][
          Math.floor(r(14) * 4)
        ],
        trim: "painted_plaster_wall",
        trimTint: "#e9e1cf",
        floorHeight: 3.9,
        bayWidth: 3.0,
        windowWidth: 1.7,
        windowHeight: 2.7,
        reveal: 0.35,
        groundHeight: 4.6,
        storefront: true,
        fireEscape: r(15) < 0.6,
        cornice: 1.2,
        frame: "#2a2d2a",
      };
    case "brownstone":
      return {
        ...base,
        archetype,
        wall: r(16) < 0.6 ? "sandstone_blocks_05" : "large_sandstone_blocks",
        tint: r(17) < 0.7 ? "#a07b5e" : "#c8b79e",
        trim: "sandstone_blocks_05",
        trimTint: "#8f6f58",
        floorHeight: 3.6,
        bayWidth: 2.6,
        windowWidth: 1.0,
        windowHeight: 2.2,
        reveal: 0.3,
        groundHeight: 2.6,
        storefront: false,
        fireEscape: false,
        waterTower: false,
        cornice: 1.0,
        frame: "#2b2218",
      };
    case "prewar":
      return {
        ...base,
        archetype,
        wall: r(18) < 0.5 ? "sandstone_blocks_05" : "yellow_brick",
        tint: r(18) < 0.5 ? "#d8cfbd" : "#ffffff",
        trim: "sandstone_blocks_05",
        trimTint: "#d2c8b6",
        floorHeight: 3.5,
        bayWidth: 3.6,
        windowWidth: 1.4,
        windowHeight: 1.9,
        groundHeight: 5.0,
        fireEscape: false,
        cornice: 1.3,
        frame: "#3a3630",
      };
    case "tower":
      return {
        ...base,
        archetype,
        wall: "concrete_panels",
        tint: r(19) < 0.5 ? "#9ea3a8" : "#6f7378",
        trim: "concrete_panels",
        trimTint: r(19) < 0.5 ? "#3d4044" : "#8d8f93",
        floorHeight: 3.7,
        bayWidth: 1.5,
        windowWidth: 1.5,
        windowHeight: 2.6,
        reveal: 0.08,
        groundHeight: 5.5,
        storefront: true,
        fireEscape: false,
        waterTower: false,
        cornice: 0,
        frame: "#1c1c1e",
      };
    case "loft":
      return {
        ...base,
        archetype,
        wall: r(20) < 0.5 ? "factory_brick" : brick,
        floorHeight: 4.2,
        bayWidth: 4.4,
        windowWidth: 2.6,
        windowHeight: 2.6,
        reveal: 0.3,
        groundHeight: 4.6,
        trimTint: "#6e665b",
        cornice: 0.7,
        frame: "#1c1c1e",
      };
    case "beach":
      // Ocean City: vinyl-sided beach blocks with balconies over the strip
      return {
        ...base,
        archetype,
        wall: r(21) < 0.7 ? "white_planks_clean" : "weathered_plank_siding",
        tint: pastel,
        trim: "white_planks_clean",
        trimTint: "#f7f3ea",
        floorHeight: 3.1,
        bayWidth: 3.2,
        windowWidth: 1.6,
        windowHeight: 2.0,
        reveal: 0.12,
        groundHeight: 3.8,
        storefront: storefrontStyle || r(25) < 0.6,
        fireEscape: false,
        waterTower: false,
        cornice: 0.3,
        frame: "#f4f2ec",
      };
    case "house":
      // a suburban house: clapboard, shutters, a gable roof and a porch
      return {
        ...base,
        archetype,
        wall: r(26) < 0.6 ? "white_planks_clean" : "weathered_plank_siding",
        tint:
          ["#f1ede4", "#d9d4c4", "#c9cfc2", "#d7dde6", "#e6dcc4", "#b9b2a4"][
            Math.floor(r(27) * 6)
          ] ?? "#f1ede4",
        trim: "white_planks_clean",
        trimTint: "#f4f2ec",
        floorHeight: 3.0,
        bayWidth: 3.0,
        windowWidth: 1.1,
        windowHeight: 1.5,
        reveal: 0.1,
        groundHeight: 3.2,
        storefront: false,
        fireEscape: false,
        waterTower: false,
        cornice: 0,
        frame: "#f4f2ec",
      };
    case "stucco":
      return {
        ...base,
        archetype,
        wall: (
          [
            "white_stucco",
            "yellow_plaster",
            "grey_plaster_02",
            "blue_plaster_wall",
          ] as const
        )[Math.floor(r(22) * 4)],
        tint: "#ffffff",
        trim: "white_stucco",
        trimTint: "#e8e3d8",
        reveal: 0.18,
        fireEscape: false,
        waterTower: r(23) < 0.2,
        cornice: 0.4,
        frame: "#e9e6df",
      };
  }
}

/** Grows one group's triangle lists; `tex` is [layer, repeats per meter]. */
class Group3 {
  positions: number[] = [];
  normals: number[] = [];
  colors: number[] = [];
  uvs: number[] = [];
  tex: number[] = [];
  /** The building's roof height, so the wall shader knows where its top is. */
  top = 0;
  index: number[] = [];
  private color = new THREE.Color();

  quad(
    p: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3],
    n: THREE.Vector3,
    tint: string,
    tex: readonly [number, number],
    uv: readonly [number, number] = [0, 0],
    /** Window glass: corner uvs 0..1 across the pane, and `tint` is a
     * "#rrggbb" whose red is how lit the room is, green its blinds and blue
     * a shop front's photo cell (see paneTint). A
     * [u0, v0, u1, v1] rect maps the quad's corners onto an atlas cell. */
    pane: boolean | readonly [number, number, number, number] = false,
  ) {
    const base = this.positions.length / 3;
    this.color.set(tint);
    const CORNERS = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as const;
    p.forEach((v, i) => {
      this.positions.push(v.x, v.y, v.z);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(this.color.r, this.color.g, this.color.b);
      const c = CORNERS[i] ?? [0, 0];
      if (typeof pane !== "boolean") {
        const [u0, v0, u1, v1] = pane;
        this.uvs.push(c[0] ? u1 : u0, c[1] ? v1 : v0);
      } else this.uvs.push(pane ? c[0] : uv[0], pane ? c[1] : uv[1]);
      this.tex.push(tex[0], tex[1], this.top);
    });
    this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** An axis-aligned box from its min and max corners. */
  box(
    min: THREE.Vector3,
    max: THREE.Vector3,
    tint: string,
    tex: readonly [number, number],
    uv: readonly [number, number] = [0, 0],
  ) {
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const { x: a, y: b, z: c } = min;
    const { x: d, y: e, z: f } = max;
    // +x, -x, +y, -y, +z, -z faces, counter-clockwise from outside
    this.quad(
      [v(d, b, c), v(d, b, f), v(d, e, f), v(d, e, c)],
      v(1, 0, 0),
      tint,
      tex,
      uv,
    );
    this.quad(
      [v(a, b, f), v(a, b, c), v(a, e, c), v(a, e, f)],
      v(-1, 0, 0),
      tint,
      tex,
      uv,
    );
    this.quad(
      [v(a, e, c), v(d, e, c), v(d, e, f), v(a, e, f)],
      v(0, 1, 0),
      tint,
      tex,
      uv,
    );
    this.quad(
      [v(a, b, f), v(d, b, f), v(d, b, c), v(a, b, c)],
      v(0, -1, 0),
      tint,
      tex,
      uv,
    );
    this.quad(
      [v(a, b, f), v(a, e, f), v(d, e, f), v(d, b, f)],
      v(0, 0, 1),
      tint,
      tex,
      uv,
    );
    this.quad(
      [v(d, b, c), v(d, e, c), v(a, e, c), v(a, b, c)],
      v(0, 0, -1),
      tint,
      tex,
      uv,
    );
  }
}

/** A wall face in its own frame: `o` is the bottom-left corner on the street
 * side, `u` runs along the face, `n` points out of the building. */
export type Face = {
  o: THREE.Vector3;
  u: THREE.Vector3;
  n: THREE.Vector3;
  length: number;
  front: boolean;
  blocked: boolean;
  door: number | null;
};

/** World up, for building face bases. */
const UP = new THREE.Vector3(0, 1, 0);

/** Builds a point (a fresh vector) on a face: `s` along it, `y` up, `d` out of the wall (negative in). */
const at = (f: Face, s: number, y: number, d: number) =>
  f.o
    .clone()
    .addScaledVector(f.u, s)
    .addScaledVector(UP, y)
    .addScaledVector(f.n, d);

/** Per building id, the face indices (see `facesOf`) it shares with a neighbor: those get a blank party wall. */
const blockedFaces = (() => {
  const map = new Map<string, Set<number>>();
  const bounds = BUILDINGS.map((b) => {
    const xs = b.footprint.map(([x]) => x);
    const zs = b.footprint.map(([, z]) => z);
    return {
      id: b.id,
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      z0: Math.min(...zs),
      z1: Math.max(...zs),
    };
  });
  for (const a of bounds) {
    const set = new Set<number>();
    for (const o of bounds) {
      if (o === a) continue;
      const overlapX = Math.min(a.x1, o.x1) - Math.max(a.x0, o.x0) > 2;
      const overlapZ = Math.min(a.z1, o.z1) - Math.max(a.z0, o.z0) > 2;
      // face order (as facesOf): 0 = north (z0, normal -z), 1 = east (x1),
      // 2 = south (z1, normal +z), 3 = west (x0); +z is south in this city
      if (overlapX && Math.abs(o.z1 - a.z0) < 1.5) set.add(0);
      if (overlapX && Math.abs(o.z0 - a.z1) < 1.5) set.add(2);
      if (overlapZ && Math.abs(o.x0 - a.x1) < 1.5) set.add(1);
      if (overlapZ && Math.abs(o.x1 - a.x0) < 1.5) set.add(3);
    }
    map.set(a.id, set);
  }
  return map;
})();

/**
 * The four wall faces of a building's bounding box, in the order north (z0),
 * east (x1), south (z1), west (x0), each with an origin, width axis and
 * outward normal for placing facade parts. Exactly one is the `front` (the
 * one with the door/signs, from `facingOf`) and `blocked` ones are party walls.
 */
export function facesOf(b: Building): Face[] {
  const xs = b.footprint.map(([x]) => x);
  const zs = b.footprint.map(([, z]) => z);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs);
  const z0 = Math.min(...zs),
    z1 = Math.max(...zs);
  const { front, yaw } = facingOf(b);
  // facingOf's frame is turned for an east/west front (yaw +90 deg for east,
  // -90 for west), so yaw, not the front's size or position, picks the face;
  // unturned, out1 says north (-1) or south (+1).
  const frontFace = yaw === 0 ? (front.out1 < 0 ? 0 : 2) : yaw > 0 ? 1 : 3;
  const blocked = blockedFaces.get(b.id) ?? new Set<number>();
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const faces: Face[] = [
    {
      o: v(x1, 0, z0),
      u: v(-1, 0, 0),
      n: v(0, 0, -1),
      length: x1 - x0,
      front: false,
      blocked: false,
      door: null,
    },
    {
      o: v(x1, 0, z1),
      u: v(0, 0, -1),
      n: v(1, 0, 0),
      length: z1 - z0,
      front: false,
      blocked: false,
      door: null,
    },
    {
      o: v(x0, 0, z1),
      u: v(1, 0, 0),
      n: v(0, 0, 1),
      length: x1 - x0,
      front: false,
      blocked: false,
      door: null,
    },
    {
      o: v(x0, 0, z0),
      u: v(0, 0, 1),
      n: v(-1, 0, 0),
      length: z1 - z0,
      front: false,
      blocked: false,
      door: null,
    },
  ];
  faces.forEach((f, i) => {
    f.front = i === frontFace;
    f.blocked = blocked.has(i);
    if (f.front && b.door) {
      const d = v(b.door.position[0], 0, b.door.position[1]).sub(f.o);
      f.door = Math.max(1.2, Math.min(f.length - 1.2, d.dot(f.u)));
    }
  });
  return faces;
}

/**
 * Half-width of a glazed door pair in the bay [s0, s1]: 1 m (a 2 m pair) in a
 * wide bay, the whole bay in a narrow one (a 1.5 m tower bay), so the leaf
 * never spills past the piers. `inner` is the glass inside the leaf, `sides`
 * whether any wall glass is left each side of it.
 */
export function doorLeaf(
  s0: number,
  s1: number,
): { half: number; inner: number; sides: boolean } {
  const half = Math.min(1, (s1 - s0) / 2);
  return {
    half,
    inner: Math.max(0, half - 0.1),
    sides: half < (s1 - s0) / 2 - 0.01,
  };
}

/** Paint colors for ironwork (fire escapes, rails, vents). */
const METAL_DARK = "#1c1c1e";
const METAL_RAIL = "#262626";
/** The glass vertex color: red is how lit the room is, green picks its
 * blinds, blue holds the atlas cell (0-9) of the photographed shop interior
 * behind a shop front, as a mid-bucket byte so RealBuildings reads it back
 * stably (hashing the raw interpolated value flickers per pixel). */
const paneTint = (lit: number, variant: number, cell = 0): string => {
  const c = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${c(lit)}${c(variant)}${c((cell * 25 + 12) / 255)}`;
};

/** The atlas cell (0-9) of bay `bay`'s shop interior on a face whose seeded
 * random is `base` (0..1): a step of 3 through the ten cells, so neighboring
 * bays never repeat and a face covers up to ten photos. */
export const shopPhotoCell = (base: number, bay: number): number =>
  (Math.floor(base * 10) + bay * 3) % 10;

/** A spot for a Meshy prop hung on a facade (MeshyStreet.tsx): world
 * position at street level 0 and the yaw that faces the wall's normal. */
export type Attach = { x: number; y: number; z: number; yaw: number };
/** Optional output of buildingGeometry: spots for Meshy air conditioners and
 * fire escapes, which RealBuildings instances instead of painted boxes. */
export type Attachments = { ac: Attach[]; escape: Attach[] };
/** Meshy window air conditioners and fire escape modules replace the painted
 * boxes when the caller collects attachments. */
const MESHY_AC = true;
const MESHY_ESCAPES = true;

/**
 * Builds one building's merged geometry (six material groups, in `GROUPS`
 * order: wall, glass, metal, paint, sign, decal) from its recipe and a seeded
 * random stream. When `out` is given, AC and fire escape spots are pushed to
 * it for Meshy instancing (see MESHY_*).
 */
export function buildingGeometry(
  b: Building,
  out?: Attachments,
): THREE.BufferGeometry {
  const rc = recipeOf(b);
  const r = seeded(b);
  const wall = new Group3();
  const glass = new Group3();
  const metal = new Group3();
  const paint = new Group3();
  const sign = new Group3();
  const decal = new Group3();
  /** A poster or tag flat on a face: `w` x `h` meters with its lower-left
   * corner at (s, y), `d` out of the wall. */
  const stick = (
    f: Face,
    s: number,
    y: number,
    w: number,
    h: number,
    d: number,
    uv: readonly [number, number, number, number],
    tint = "#ffffff",
  ) =>
    decal.quad(
      [
        at(f, s, y, d),
        at(f, s + w, y, d),
        at(f, s + w, y + h, d),
        at(f, s, y + h, d),
      ],
      f.n.clone(),
      tint,
      [0, 0],
      [0, 0],
      uv,
    );
  /** Two or three posters pasted over each other around (s, y). */
  const posters = (f: Face, s: number, y: number, d: number, seed: number) => {
    const n = 2 + Math.floor(r(seed) * 2);
    for (let k = 0; k < n; k++) {
      const fade = 0.7 + 0.3 * r(seed + 1 + k);
      const gray = Math.round(fade * 255)
        .toString(16)
        .padStart(2, "0");
      stick(
        f,
        s - 0.3 + (r(seed + 11 + k) - 0.5) * 0.9,
        y + (r(seed + 21 + k) - 0.5) * 0.5,
        0.6,
        0.9,
        d + k * 0.004,
        posterUv(Math.floor(r(seed + 31 + k) * POSTERS)),
        `#${gray}${gray}${gray}`,
      );
    }
  };
  const wallTex: [number, number] = [
    layerOf(rc.wall),
    WALL_SETS[layerOf(rc.wall)][1],
  ];
  const trimTex: [number, number] = [
    layerOf(rc.trim),
    WALL_SETS[layerOf(rc.trim)][1],
  ];
  const roofTex: [number, number] = [layerOf("bitumen"), 0.5];
  const H = b.height;
  for (const g of [wall, glass, metal, paint, sign, decal]) g.top = H;
  const faces = facesOf(b);
  const xs = b.footprint.map(([x]) => x);
  const zs = b.footprint.map(([, z]) => z);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs);
  const z0 = Math.min(...zs),
    z1 = Math.max(...zs);
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

  const tower = rc.archetype === "tower";
  const stoop = rc.archetype === "brownstone";
  const house = rc.archetype === "house";
  const beach = rc.archetype === "beach";
  const parapet = house ? 0 : tower ? 0.6 : beach ? 0.5 : 0.9;
  const groundH = Math.min(rc.groundHeight, H - 1);
  const floors = Math.max(1, Math.floor((H - groundH - 0.3) / rc.floorHeight));
  const floorH = (H - groundH - 0.3) / floors;

  // one window: reveals, glass, frame, sill and lintel, on a face at s (center),
  // y (sill), `w` x `h` meters; `lit` (0..1) is how likely its room is lit at night
  const window = (
    f: Face,
    s: number,
    y: number,
    w: number,
    h: number,
    lit: number,
    sillStone = true,
  ) => {
    const d = rc.reveal;
    const l = s - w / 2,
      rgt = s + w / 2;
    const tint = rc.trimTint;
    // reveals (inner faces of the opening) in the trim stone
    wall.quad(
      [
        at(f, l, y, 0),
        at(f, l, y, -d),
        at(f, l, y + h, -d),
        at(f, l, y + h, 0),
      ],
      f.u.clone(),
      tint,
      trimTex,
    );
    wall.quad(
      [
        at(f, rgt, y, -d),
        at(f, rgt, y, 0),
        at(f, rgt, y + h, 0),
        at(f, rgt, y + h, -d),
      ],
      f.u.clone().negate(),
      tint,
      trimTex,
    );
    wall.quad(
      [
        at(f, l, y + h, 0),
        at(f, l, y + h, -d),
        at(f, rgt, y + h, -d),
        at(f, rgt, y + h, 0),
      ],
      v(0, -1, 0),
      tint,
      trimTex,
    );
    wall.quad(
      [at(f, l, y, -d), at(f, l, y, 0), at(f, rgt, y, 0), at(f, rgt, y, -d)],
      v(0, 1, 0),
      tint,
      trimTex,
    );
    // the glass sits at the back of the reveal; its vertex color (paneTint) says how lit it is at night
    glass.quad(
      [
        at(f, l, y, -d),
        at(f, rgt, y, -d),
        at(f, rgt, y + h, -d),
        at(f, l, y + h, -d),
      ],
      f.n.clone(),
      paneTint(lit, r(Math.round(s * 7 + y * 3))),
      [0, 0],
      [0, 0],
      true,
    );
    // the frame: a border around the pane and a cross of mullions
    const mw = 0.04;
    const mid = s;
    const fq = (s0: number, s1: number, a: number, b: number) =>
      paint.quad(
        [
          at(f, s0, a, -d + 0.02),
          at(f, s1, a, -d + 0.02),
          at(f, s1, b, -d + 0.02),
          at(f, s0, b, -d + 0.02),
        ],
        f.n.clone(),
        rc.frame,
        [0, 0],
      );
    fq(mid - mw, mid + mw, y, y + h);
    const my = y + h * 0.55;
    fq(l, rgt, my - mw, my + mw);
    fq(l, l + 0.07, y, y + h);
    fq(rgt - 0.07, rgt, y, y + h);
    fq(l, rgt, y, y + 0.07);
    fq(l, rgt, y + h - 0.07, y + h);
    if (sillStone) {
      // sill: a stone ledge below, lintel: a stone band above
      slab(f, l - 0.08, rgt + 0.08, y - 0.1, y, 0.1, tint, trimTex);
      slab(f, l - 0.1, rgt + 0.1, y + h, y + h + 0.22, 0.06, tint, trimTex);
    }
  };
  // the wall of a face between y0 and y1 with holes left for the openings:
  // piers between them at full height, strips below and above each
  const punched = (
    f: Face,
    y0: number,
    y1: number,
    holes: readonly { s0: number; s1: number; b: number; t: number }[],
  ) => {
    const sorted = [...holes].sort((a, b) => a.s0 - b.s0);
    const wq = (s0: number, s1: number, a: number, b: number) => {
      if (s1 - s0 < 1e-3 || b - a < 1e-3) return;
      wall.quad(
        [at(f, s0, a, 0), at(f, s1, a, 0), at(f, s1, b, 0), at(f, s0, b, 0)],
        f.n.clone(),
        rc.tint,
        wallTex,
      );
    };
    let cursor = 0;
    for (const h of sorted) {
      wq(cursor, h.s0, y0, y1);
      wq(h.s0, h.s1, y0, h.b);
      wq(h.s0, h.s1, h.t, y1);
      cursor = h.s1;
    }
    wq(cursor, f.length, y0, y1);
  };
  // the four inner faces of a hole in the wall, `d` deep, in the trim stone
  const reveals = (
    f: Face,
    l: number,
    rgt: number,
    y: number,
    top: number,
    d: number,
  ) => {
    const tint = rc.trimTint;
    wall.quad(
      [at(f, l, y, 0), at(f, l, y, -d), at(f, l, top, -d), at(f, l, top, 0)],
      f.u.clone(),
      tint,
      trimTex,
    );
    wall.quad(
      [
        at(f, rgt, y, -d),
        at(f, rgt, y, 0),
        at(f, rgt, top, 0),
        at(f, rgt, top, -d),
      ],
      f.u.clone().negate(),
      tint,
      trimTex,
    );
    wall.quad(
      [
        at(f, l, top, 0),
        at(f, l, top, -d),
        at(f, rgt, top, -d),
        at(f, rgt, top, 0),
      ],
      v(0, -1, 0),
      tint,
      trimTex,
    );
    wall.quad(
      [at(f, l, y, -d), at(f, l, y, 0), at(f, rgt, y, 0), at(f, rgt, y, -d)],
      v(0, 1, 0),
      tint,
      trimTex,
    );
  };
  // a railing along the outer edge of a deck `out` from the wall: posts,
  // balusters and a top rail across the front, rails back to the wall at each end
  const rail = (
    f: Face,
    s0: number,
    s1: number,
    y: number,
    out: number,
    color: string,
    g: Group3,
  ) => {
    const top = y + 1.05;
    g.box(
      at(f, s0, top, out - 0.05),
      at(f, s1, top + 0.05, out),
      color,
      [0, 0],
    );
    g.box(
      at(f, s0, top, 0.02),
      at(f, s0 + 0.05, top + 0.05, out),
      color,
      [0, 0],
    );
    g.box(
      at(f, s1 - 0.05, top, 0.02),
      at(f, s1, top + 0.05, out),
      color,
      [0, 0],
    );
    for (let sp = s0; sp <= s1 + 0.01; sp += 0.16)
      g.box(
        at(f, sp - 0.012, y, out - 0.035),
        at(f, sp + 0.012, top, out - 0.015),
        color,
        [0, 0],
      );
  };
  // a box on a face from s0..s1, y0..y1, standing `out` proud of the wall and
  // sunk `into` it (default 0), into group `g` (default walls); five faces, no back
  const slab = (
    f: Face,
    s0: number,
    s1: number,
    y0: number,
    y1: number,
    out: number,
    tint: string,
    tex: readonly [number, number],
    into = 0,
    g: Group3 = wall,
  ) => {
    const p = [
      at(f, s0, y0, -into),
      at(f, s1, y0, -into),
      at(f, s1, y1, -into),
      at(f, s0, y1, -into),
    ] as const;
    const q = [
      at(f, s0, y0, out),
      at(f, s1, y0, out),
      at(f, s1, y1, out),
      at(f, s0, y1, out),
    ] as const;
    const un = f.u.clone();
    g.quad([q[0], q[1], q[2], q[3]], f.n.clone(), tint, tex); // front
    g.quad([p[3], q[3], q[2], p[2]], UP, tint, tex); // top
    g.quad([q[0], p[0], p[1], q[1]], UP.clone().negate(), tint, tex); // bottom
    g.quad([p[0], q[0], q[3], p[3]], un.clone().negate(), tint, tex); // left end
    g.quad([q[1], p[1], p[2], q[2]], un, tint, tex); // right end
  };

  // the sign band over a shop front: a dark painted board from y0 to y1
  // with the shop's name over it (the venue's own, else a hashed trade)
  const signBand = (f: Face, y0: number, y1: number) => {
    const L = f.length;
    // the board: one of eight dark or bright paint colors (hashed), 0.12 m proud
    slab(
      f,
      0.2,
      L - 0.2,
      y0,
      y1,
      0.12,
      [
        "#2b2622",
        "#1f2a33",
        "#7a1f1f",
        "#1e2e24",
        "#c9a227",
        "#2f4f7a",
        "#e8e2d6",
        "#1a1a1a",
      ][Math.floor(r(30) * 8)],
      [0, 0],
      0,
      paint,
    );
    // the name over the board: a venue's own (on a light board), else a
    // trade picked by the hash; one atlas cell, 8:1, its quad no wider
    // than that so the letters keep their shape on a long band
    const venue = b.sign ? VENUE_SIGN_TEXTS.indexOf(b.sign.text) : -1;
    const tintAt =
      venue >= 0
        ? Math.floor(r(32) * SIGN_LIGHT)
        : Math.floor(r(32) * SIGN_TINTS.length);
    const cell =
      venue >= 0
        ? 2 * SIGN_TEXTS.length + venue
        : Math.floor(r(31) * SIGN_TEXTS.length) +
          (tintAt >= SIGN_LIGHT ? SIGN_TEXTS.length : 0);
    const { x, y } = signCell(cell);
    const width = Math.min(L - 0.4, ((y1 - y0) * SIGN_CELL.w) / SIGN_CELL.h);
    const s0 = (L - width) / 2;
    sign.quad(
      [
        at(f, s0, y0, 0.125),
        at(f, s0 + width, y0, 0.125),
        at(f, s0 + width, y1, 0.125),
        at(f, s0, y1, 0.125),
      ],
      f.n,
      SIGN_TINTS[tintAt] ?? "#ffffff",
      [0, 0],
      [0, 0],
      [
        x / SIGN_ATLAS.width,
        1 - (y + SIGN_CELL.h) / SIGN_ATLAS.height,
        (x + SIGN_CELL.w) / SIGN_ATLAS.width,
        1 - y / SIGN_ATLAS.height,
      ],
    );
  };

  for (const f of faces) {
    const L = f.length;
    const wallQuad = (
      s0: number,
      s1: number,
      y0: number,
      y1: number,
      tex = wallTex,
      tint = rc.tint,
    ) =>
      wall.quad(
        [
          at(f, s0, y0, 0),
          at(f, s1, y0, 0),
          at(f, s1, y1, 0),
          at(f, s0, y1, 0),
        ],
        f.n.clone(),
        tint,
        tex,
      );
    if (f.blocked || L < 2.5) {
      wallQuad(0, L, 0, H + parapet);
      continue;
    }
    const bays = Math.max(1, Math.round(L / rc.bayWidth));
    const bayW = L / bays;
    // Park Slope: a brownstone's front projects a bay of windows on the side
    // away from the stoop, from the parlor floor to the cornice
    const bayOut =
      stoop && f.front && bays >= 2
        ? (() => {
            const doorS = f.door ?? bayW * 0.5 + 0.2;
            let best = -1,
              far = -1;
            for (let i = 0; i < bays; i++) {
              const dist = Math.abs((i + 0.5) * bayW - doorS);
              if (dist > far && dist > bayW * 0.9) {
                far = dist;
                best = i;
              }
            }
            return best;
          })()
        : -1;
    const bayDepth = 0.8;
    const winW = Math.min(rc.windowWidth, bayW * 0.6);
    const winH = Math.min(rc.windowHeight, floorH - 0.9);
    const sill = (floorH - winH) / 2 + 0.15;

    // ground floor: a walk-in venue's real openings, else a shop front, else plain wall with stoop or door below
    const storefront = f.front && rc.storefront && !stoop;
    const walkIn = f.front ? walkInFor(b.id) : undefined;
    if (walkIn) {
      // a walk-in venue (game/city/buildings/walkIns.ts): a real open doorway and
      // empty window openings, their reveals running the front wall's
      // depth back to the shell inside; WalkInShells draws the clear glass
      // and the room, so no painted room or door goes here
      const along = (p: Vec2) =>
        (p[0] - f.o.x) * f.u.x + (p[1] - f.o.z) * f.u.z;
      const holes = walkIn.openings.map((o) => {
        const a = along(o.a),
          c = along(o.b);
        return {
          s0: Math.min(a, c),
          s1: Math.max(a, c),
          b: o.bottom,
          t: o.top,
        };
      });
      punched(f, 0, groundH, holes);
      const depth = walkIn.shell.front - 0.02;
      for (const h of holes) {
        reveals(f, h.s0, h.s1, h.b, h.t, depth);
        // a dark bulkhead under the glass, as on every shop front
        if (h.b > 0)
          slab(f, h.s0, h.s1, 0, h.b, 0.04, "#2a2d31", [0, 0], 0, metal);
      }
      signBand(f, groundH - 0.9, groundH - 0.15);
    } else if (storefront) {
      // bulkhead, glass band, piers between bays, sign band above
      const bulk = tower ? 0.3 : 0.55;
      const top = groundH - (tower ? 0.5 : 0.95);
      slab(
        f,
        0,
        L,
        0,
        bulk,
        0.04,
        tower ? "#4a4c50" : "#2a2d31",
        [0, 0],
        0,
        metal,
      );
      wallQuad(
        0,
        L,
        top,
        groundH,
        tower ? trimTex : wallTex,
        tower ? rc.trimTint : rc.tint,
      );
      if (!tower) signBand(f, top + 0.05, groundH - 0.15);
      const pierW = tower ? 0.12 : 0.5;
      for (let i = 0; i <= bays; i++) {
        const s = i * bayW;
        const s0 = Math.max(0, s - pierW / 2),
          s1 = Math.min(L, s + pierW / 2);
        if (tower)
          slab(f, s0, s1, bulk, top, 0.03, METAL_DARK, [0, 0], 0, metal);
        else
          wallQuad(
            s0,
            s1,
            bulk,
            top,
            rc.archetype === "castiron" ? trimTex : wallTex,
            rc.archetype === "castiron" ? rc.trimTint : rc.tint,
          );
      }
      for (let i = 0; i < bays; i++) {
        const s0 = i * bayW + pierW / 2,
          s1 = (i + 1) * bayW - pierW / 2;
        const isDoor =
          f.door !== null && f.door >= i * bayW && f.door < (i + 1) * bayW;
        const inset = 0.25;
        // each bay of each face looks into its own photographed shop
        const photo = shopPhotoCell(
          r(Math.round(300 + f.n.x * 41 + f.n.z * 59)),
          i,
        );
        // reveal sides
        wall.quad(
          [
            at(f, s0, bulk, 0),
            at(f, s0, bulk, -inset),
            at(f, s0, top, -inset),
            at(f, s0, top, 0),
          ],
          f.u.clone(),
          rc.trimTint,
          trimTex,
        );
        wall.quad(
          [
            at(f, s1, bulk, -inset),
            at(f, s1, bulk, 0),
            at(f, s1, top, 0),
            at(f, s1, top, -inset),
          ],
          f.u.clone().negate(),
          rc.trimTint,
          trimTex,
        );
        wall.quad(
          [
            at(f, s0, top, 0),
            at(f, s0, top, -inset),
            at(f, s1, top, -inset),
            at(f, s1, top, 0),
          ],
          v(0, -1, 0),
          rc.trimTint,
          trimTex,
        );
        if (isDoor) {
          // a glazed door pair, darker, in the middle of the bay: 2 m wide, or
          // the whole bay when it is narrower (a 1.5 m tower bay); glass each
          // side only where the leaf leaves room for it
          const dc = (s0 + s1) / 2;
          const { half, inner, sides } = doorLeaf(s0, s1);
          if (sides)
            glass.quad(
              [
                at(f, s0, bulk, -inset),
                at(f, dc - half, bulk, -inset),
                at(f, dc - half, top, -inset),
                at(f, s0, top, -inset),
              ],
              f.n.clone(),
              paneTint(1.0, 0.9, photo),
              [0, 0],
              [0, 0],
              true,
            );
          if (sides)
            glass.quad(
              [
                at(f, dc + half, bulk, -inset),
                at(f, s1, bulk, -inset),
                at(f, s1, top, -inset),
                at(f, dc + half, top, -inset),
              ],
              f.n.clone(),
              paneTint(1.0, 0.9, photo),
              [0, 0],
              [0, 0],
              true,
            );
          metal.quad(
            [
              at(f, dc - half, 0, -inset - 0.1),
              at(f, dc + half, 0, -inset - 0.1),
              at(f, dc + half, top, -inset - 0.1),
              at(f, dc - half, top, -inset - 0.1),
            ],
            f.n.clone(),
            "#15181c",
            [0, 0],
          );
          glass.quad(
            [
              at(f, dc - inner, 0.3, -inset - 0.08),
              at(f, dc + inner, 0.3, -inset - 0.08),
              at(f, dc + inner, top - 0.3, -inset - 0.08),
              at(f, dc - inner, top - 0.3, -inset - 0.08),
            ],
            f.n.clone(),
            paneTint(1, 0.5, photo),
            [0, 0],
            [0, 0],
            true,
          );
          metal.quad(
            [
              at(f, dc - 0.03, 0, -inset - 0.06),
              at(f, dc + 0.03, 0, -inset - 0.06),
              at(f, dc + 0.03, top, -inset - 0.06),
              at(f, dc - 0.03, top, -inset - 0.06),
            ],
            f.n.clone(),
            METAL_DARK,
            [0, 0],
          );
        } else if (r(45 + i) < 0.18) {
          // a roll-down security gate, down over this bay
          wall.quad(
            [
              at(f, s0, 0.02, -inset + 0.05),
              at(f, s1, 0.02, -inset + 0.05),
              at(f, s1, top, -inset + 0.05),
              at(f, s0, top, -inset + 0.05),
            ],
            f.n.clone(),
            ["#8a8d90", "#5f6366", "#9c9a94", "#6e7a86"][
              Math.floor(r(46 + i) * 4)
            ] ?? "#8a8d90",
            [layerOf("painted_metal_shutter"), 0.6],
          );
          // tags and flyers on the gate, as on any gate left down
          if (r(47 + i) < 0.55)
            stick(
              f,
              s0 + 0.2,
              0.35 + r(48 + i) * 0.5,
              Math.min(2.6, s1 - s0 - 0.4),
              1.1,
              -inset + 0.06,
              tagUv(Math.floor(r(49 + i) * TAGS)),
            );
          if (r(50 + i) < 0.4)
            posters(
              f,
              s0 + 0.5 + r(51 + i) * (s1 - s0 - 1),
              1.1,
              -inset + 0.065,
              52 + i,
            );
        } else {
          glass.quad(
            [
              at(f, s0, bulk, -inset),
              at(f, s1, bulk, -inset),
              at(f, s1, top, -inset),
              at(f, s0, top, -inset),
            ],
            f.n.clone(),
            paneTint(1.0, 0.9, photo),
            [0, 0],
            [0, 0],
            true,
          );
          // a mullion through the shop glass
          const m = (s0 + s1) / 2;
          metal.quad(
            [
              at(f, m - 0.03, bulk, -inset + 0.01),
              at(f, m + 0.03, bulk, -inset + 0.01),
              at(f, m + 0.03, top, -inset + 0.01),
              at(f, m - 0.03, top, -inset + 0.01),
            ],
            f.n.clone(),
            METAL_DARK,
            [0, 0],
          );
        }
        // an awning over some bays: a sloped fabric sheet on two arms
        if (!tower && !isDoor && r(40 + i) < 0.5) {
          const color =
            b.sign?.color && r(41 + i) < 0.5
              ? b.sign.color
              : ["#7a1f1f", "#1d3a2a", "#1e2d4d", "#3b3b3b", "#b0452a"][
                  Math.floor(r(42 + i) * 5)
                ];
          const yA = top - 0.05,
            yB = top - 0.75,
            depth = 1.5,
            hem = 0.25;
          const nrm = f.n
            .clone()
            .multiplyScalar(0.8)
            .addScaledVector(UP, 0.6)
            .normalize();
          const dim = `#${new THREE.Color(color).multiplyScalar(0.65).getHexString()}`;
          // two in three are classic canvas: the color alternating with
          // cream in stripes about 0.25 m wide, running front to back
          const striped = r(43 + i) < 0.66;
          const sA = s0 + 0.05,
            sB = s1 - 0.05;
          const n = Math.max(2, Math.round((sB - sA) / 0.25));
          for (let k = 0; k < n; k++) {
            const a = sA + ((sB - sA) * k) / n,
              z = sA + ((sB - sA) * (k + 1)) / n;
            const tint = striped && k % 2 ? "#eee3cb" : color;
            paint.quad(
              [
                at(f, a, yA, 0.02),
                at(f, z, yA, 0.02),
                at(f, z, yB, depth),
                at(f, a, yB, depth),
              ],
              nrm,
              tint,
              [0, 0],
            );
            // the valance hanging from the front edge
            paint.quad(
              [
                at(f, a, yB, depth),
                at(f, z, yB, depth),
                at(f, z, yB - hem, depth),
                at(f, a, yB - hem, depth),
              ],
              f.n.clone(),
              tint,
              [0, 0],
            );
          }
          // the shaded underside and the back of the valance, one piece each
          paint.quad(
            [
              at(f, sA, yB, depth),
              at(f, sB, yB, depth),
              at(f, sB, yA, 0.02),
              at(f, sA, yA, 0.02),
            ],
            nrm.clone().negate(),
            dim,
            [0, 0],
          );
          paint.quad(
            [
              at(f, sB, yB - hem, depth),
              at(f, sB, yB, depth),
              at(f, sA, yB, depth),
              at(f, sA, yB - hem, depth),
            ],
            f.n.clone().negate(),
            dim,
            [0, 0],
          );
          // the side panels closing the frame, seen from either side
          for (const [s, sign] of [
            [sA, -1],
            [sB, 1],
          ] as const) {
            const side = f.u.clone().multiplyScalar(sign);
            const corners = [
              at(f, s, yA, 0.02),
              at(f, s, yB, depth),
              at(f, s, yB - hem, depth),
              at(f, s, yB - hem, 0.02),
            ] as const;
            paint.quad(
              sign > 0
                ? corners
                : [corners[3], corners[2], corners[1], corners[0]],
              side,
              dim,
              [0, 0],
            );
            paint.quad(
              sign > 0
                ? [corners[3], corners[2], corners[1], corners[0]]
                : corners,
              side.clone().negate(),
              dim,
              [0, 0],
            );
          }
        }
      }
    } else if (stoop && f.front) {
      // brownstone: a raised parlor floor over a basement, reached by a stoop
      const doorS = f.door ?? bayW * 0.5 + 0.2;
      const cellar: { s0: number; s1: number; b: number; t: number }[] = [];
      for (let i = 0; i < bays; i++) {
        const s = (i + 0.5) * bayW;
        if (Math.abs(s - doorS) < bayW * 0.6) continue;
        cellar.push({
          s0: s - winW * 0.45,
          s1: s + winW * 0.45,
          b: 0.9,
          t: 2.0,
        });
      }
      cellar.push({
        s0: doorS - 0.9,
        s1: doorS + 0.9,
        b: groundH - 0.3,
        t: groundH,
      });
      punched(f, 0, groundH, cellar);
      for (const o of cellar.slice(0, -1))
        window(f, (o.s0 + o.s1) / 2, o.b, o.s1 - o.s0, o.t - o.b, 0.5);
      // the stoop: steps up to a parlor door
      const steps = 8,
        rise = (groundH - 0.3) / steps,
        run = 0.33;
      for (let i = 0; i < steps; i++) {
        const y1 = (i + 1) * rise;
        slab(
          f,
          doorS - 1.1,
          doorS + 1.1,
          0,
          y1,
          run * (steps - i) + 0.2,
          rc.trimTint,
          trimTex,
          0,
          wall,
        );
      }
      const railTop = groundH + 0.6;
      for (const side of [-1.15, 1.15]) {
        for (let i = 0; i <= steps; i += 2) {
          const sy = i * rise;
          const d = run * (steps - i) + 0.2;
          metal.box(
            v(0, 0, 0).add(at(f, doorS + side - 0.02, sy, d - 0.06)),
            v(0, 0, 0).add(at(f, doorS + side + 0.02, sy + 1.0, d - 0.02)),
            METAL_RAIL,
            [0, 0],
          );
        }
        metal.quad(
          [
            at(f, doorS + side - 0.03, railTop - 0.04, 0.05),
            at(f, doorS + side - 0.03, rise + 1.0, run * steps + 0.2),
            at(f, doorS + side + 0.03, rise + 1.0, run * steps + 0.2),
            at(f, doorS + side + 0.03, railTop - 0.04, 0.05),
          ],
          UP,
          METAL_RAIL,
          [0, 0],
        );
      }
      // the parlor door, recessed, with a transom
      const dH = 2.9;
      wall.quad(
        [
          at(f, doorS - 0.9, groundH - 0.3, 0),
          at(f, doorS - 0.9, groundH - 0.3, -0.5),
          at(f, doorS - 0.9, groundH - 0.3 + dH, -0.5),
          at(f, doorS - 0.9, groundH - 0.3 + dH, 0),
        ],
        f.u.clone(),
        rc.trimTint,
        trimTex,
      );
      wall.quad(
        [
          at(f, doorS + 0.9, groundH - 0.3, -0.5),
          at(f, doorS + 0.9, groundH - 0.3, 0),
          at(f, doorS + 0.9, groundH - 0.3 + dH, 0),
          at(f, doorS + 0.9, groundH - 0.3 + dH, -0.5),
        ],
        f.u.clone().negate(),
        rc.trimTint,
        trimTex,
      );
      wall.quad(
        [
          at(f, doorS - 0.9, groundH - 0.3 + dH, 0),
          at(f, doorS - 0.9, groundH - 0.3 + dH, -0.5),
          at(f, doorS + 0.9, groundH - 0.3 + dH, -0.5),
          at(f, doorS + 0.9, groundH - 0.3 + dH, 0),
        ],
        v(0, -1, 0),
        rc.trimTint,
        trimTex,
      );
      paint.quad(
        [
          at(f, doorS - 0.9, groundH - 0.3, -0.5),
          at(f, doorS + 0.9, groundH - 0.3, -0.5),
          at(f, doorS + 0.9, groundH - 0.3 + dH, -0.5),
          at(f, doorS - 0.9, groundH - 0.3 + dH, -0.5),
        ],
        f.n.clone(),
        ["#2b1a12", "#1f2a1e", "#3a2419", "#111318"][Math.floor(r(50) * 4)],
        [0, 0],
      );
      glass.quad(
        [
          at(f, doorS - 0.8, groundH - 0.3 + dH - 0.6, -0.45),
          at(f, doorS + 0.8, groundH - 0.3 + dH - 0.6, -0.45),
          at(f, doorS + 0.8, groundH - 0.3 + dH - 0.1, -0.45),
          at(f, doorS - 0.8, groundH - 0.3 + dH - 0.1, -0.45),
        ],
        f.n.clone(),
        paneTint(0.8, 0.3),
        [0, 0],
        [0, 0],
        true,
      );
      // a stone band at the parlor floor line
      slab(f, 0, L, groundH - 0.3, groundH - 0.1, 0.12, rc.trimTint, trimTex);
    } else {
      // plain ground floor: the wall punched around its windows and door
      const openings: { s0: number; s1: number; b: number; t: number }[] = [];
      const doorBay = f.door !== null ? Math.floor(f.door / bayW) : -1;
      for (let i = 0; i < bays; i++) {
        const s = (i + 0.5) * bayW;
        if (i === doorBay) {
          openings.push({ s0: s - 0.7, s1: s + 0.7, b: 0, t: 2.4 });
          continue;
        }
        const b = tower ? 1.2 : Math.max(1.2, groundH - winH - 1.0);
        const h = tower ? groundH - 2.0 : winH;
        openings.push({ s0: s - winW / 2, s1: s + winW / 2, b, t: b + h });
      }
      punched(f, 0, groundH, openings);
      for (let i = 0; i < bays; i++) {
        const s = (i + 0.5) * bayW;
        if (i === doorBay) {
          // a plain entrance door, recessed, with stone reveals
          paint.quad(
            [
              at(f, s - 0.7, 0, -0.3),
              at(f, s + 0.7, 0, -0.3),
              at(f, s + 0.7, 2.4, -0.3),
              at(f, s - 0.7, 2.4, -0.3),
            ],
            f.n.clone(),
            "#1d1f22",
            [0, 0],
          );
          reveals(f, s - 0.7, s + 0.7, 0, 2.4, 0.3);
          continue;
        }
        if (tower) window(f, s, 1.2, winW, groundH - 2.0, 0.6, false);
        else window(f, s, Math.max(1.2, groundH - winH - 1.0), winW, winH, 0.5);
      }
    }
    // the belt course above the ground floor on masonry, or a tower's first spandrel
    if (!tower && rc.archetype !== "beach" && !house)
      slab(f, 0, L, groundH, groundH + 0.25, 0.1, rc.trimTint, trimTex);
    // a house's front porch: a shallow roof on two posts over the door, with
    // a step up
    if (house && f.front) {
      const ds = f.door ?? L / 2;
      const pw = Math.min(3.4, L * 0.6);
      const depth = 1.6;
      paint.box(
        at(f, ds - pw / 2, 2.55, 0),
        at(f, ds + pw / 2, 2.75, depth),
        rc.trimTint,
        [0, 0],
      );
      for (const side of [-1, 1]) {
        const ps = ds + side * (pw / 2 - 0.12);
        paint.box(
          at(f, ps - 0.07, 0, depth - 0.2),
          at(f, ps + 0.07, 2.55, depth - 0.06),
          rc.trimTint,
          [0, 0],
        );
      }
      paint.box(
        at(f, ds - pw / 2, 0, 0),
        at(f, ds + pw / 2, 0.18, depth + 0.3),
        "#8e8a84",
        [0, 0],
      );
    }

    // upper floors
    for (let k = 0; k < floors; k++) {
      const y0 = groundH + 0.3 + k * floorH;
      const y1 = y0 + floorH;
      if (tower) {
        // curtain wall: a dark spandrel band, then glass between thin mullions
        slab(f, 0, L, y0, y0 + 0.9, 0.04, rc.trimTint, trimTex);
        glass.quad(
          [
            at(f, 0, y0 + 0.9, -0.06),
            at(f, L, y0 + 0.9, -0.06),
            at(f, L, y1, -0.06),
            at(f, 0, y1, -0.06),
          ],
          f.n.clone(),
          paneTint(r(60 + k), r(61 + k)),
          [0, 0],
          [0, 0],
          true,
        );
        for (let i = 0; i <= bays; i++) {
          const s = Math.min(L - 0.03, Math.max(0.03, i * bayW));
          metal.quad(
            [
              at(f, s - 0.04, y0 + 0.9, -0.02),
              at(f, s + 0.04, y0 + 0.9, -0.02),
              at(f, s + 0.04, y1, -0.02),
              at(f, s - 0.04, y1, -0.02),
            ],
            f.n.clone(),
            METAL_DARK,
            [0, 0],
          );
        }
        continue;
      }
      // spandrel below the sills, band above the lintels, piers between windows
      wallQuad(0, L, y0, y0 + sill - 0.1);
      wallQuad(0, L, y0 + sill + winH + 0.22, y1);
      for (let i = 0; i <= bays; i++) {
        const s = i * bayW;
        const s0 = Math.max(0, s - (bayW - winW) / 2),
          s1 = Math.min(L, s + (bayW - winW) / 2);
        wallQuad(s0, s1, y0 + sill - 0.1, y0 + sill + winH + 0.22);
        if (rc.archetype === "castiron" && i < bays) {
          // the cast-iron pilaster between bays, with a plinth at the floor line
          slab(f, s + 0.02, s + 0.3, y0, y1, 0.18, rc.trimTint, trimTex);
          slab(f, s - 0.04, s + 0.36, y0, y0 + 0.3, 0.24, rc.trimTint, trimTex);
        }
      }
      for (let i = 0; i < bays; i++) {
        const s = (i + 0.5) * bayW;
        const lit = r(100 + k * 31 + i * 7 + faces.indexOf(f) * 101);
        if (i === bayOut) {
          // the projecting bay: its own front, punched for a wider window,
          // side cheeks back to the wall, a sill slab under the first floor
          // and a small cornice over the last
          const bw = bayW * 0.86;
          const fb: Face = {
            o: at(f, s - bw / 2, 0, bayDepth),
            u: f.u,
            n: f.n,
            length: bw,
            front: false,
            blocked: false,
            door: null,
          };
          const ww = Math.min(winW * 1.3, bw * 0.7);
          punched(fb, y0, y1, [
            {
              s0: bw / 2 - ww / 2,
              s1: bw / 2 + ww / 2,
              b: sill,
              t: sill + winH,
            },
          ]);
          window(fb, bw / 2, y0 + sill, ww, winH, lit);
          const un = f.u.clone();
          wall.quad(
            [
              at(f, s - bw / 2, y0, 0),
              at(f, s - bw / 2, y0, bayDepth),
              at(f, s - bw / 2, y1, bayDepth),
              at(f, s - bw / 2, y1, 0),
            ],
            un.clone().negate(),
            rc.tint,
            wallTex,
          );
          wall.quad(
            [
              at(f, s + bw / 2, y0, bayDepth),
              at(f, s + bw / 2, y0, 0),
              at(f, s + bw / 2, y1, 0),
              at(f, s + bw / 2, y1, bayDepth),
            ],
            un,
            rc.tint,
            wallTex,
          );
          if (k === 0)
            slab(
              f,
              s - bw / 2 - 0.15,
              s + bw / 2 + 0.15,
              y0 - 0.35,
              y0,
              bayDepth + 0.1,
              rc.trimTint,
              trimTex,
            );
          if (k === floors - 1)
            slab(
              f,
              s - bw / 2 - 0.2,
              s + bw / 2 + 0.2,
              y1,
              y1 + 0.35,
              bayDepth + 0.25,
              rc.trimTint,
              trimTex,
            );
          continue;
        }
        window(f, s, y0 + sill, winW, winH, lit);
        // an air conditioner in some windows, on the sill
        if (rc.archetype !== "castiron" && lit > 0.78) {
          if (out && MESHY_AC) {
            const p = at(f, s, y0 + sill - 0.02, 0.08);
            out.ac.push({
              x: p.x,
              y: p.y - 0.14,
              z: p.z,
              yaw: Math.atan2(f.n.x, f.n.z),
            });
          } else
            metal.box(
              at(f, s - 0.3, y0 + sill, -0.05),
              at(f, s + 0.3, y0 + sill + 0.4, 0.22),
              "#b9bcbf",
              [0, 0],
            );
        }
      }
      // the floor line on cast iron: an entablature band across the whole front
      if (rc.archetype === "castiron")
        slab(f, 0, L, y1 - 0.25, y1 + 0.05, 0.2, rc.trimTint, trimTex);
      // beach blocks: a balcony across the front of every upper floor
      if (beach && f.front) {
        const deep = 1.4;
        paint.box(
          at(f, 0.1, y0 - 0.12, 0),
          at(f, L - 0.1, y0 + 0.02, deep),
          "#e8e4dc",
          [0, 0],
        );
        rail(f, 0.1, L - 0.1, y0 + 0.02, deep, "#f4f2ec", paint);
      }
      // houses: shutters beside each window
      if (house)
        for (let i = 0; i < bays; i++) {
          const s = (i + 0.5) * bayW;
          const sh =
            ["#2d3a2e", "#1f2a3c", "#3a2a22", "#2a2a2a"][
              Math.floor(r(28) * 4)
            ] ?? "#2d3a2e";
          paint.box(
            at(f, s - winW / 2 - 0.42, y0 + sill, 0),
            at(f, s - winW / 2 - 0.06, y0 + sill + winH, 0.05),
            sh,
            [0, 0],
          );
          paint.box(
            at(f, s + winW / 2 + 0.06, y0 + sill, 0),
            at(f, s + winW / 2 + 0.42, y0 + sill + winH, 0.05),
            sh,
            [0, 0],
          );
        }
    }

    // posters and tags between the ground-floor windows of the plainer
    // blocks' side walls, where the pier is wide enough
    const gritty =
      !storefront &&
      !stoop &&
      !house &&
      !beach &&
      !tower &&
      !f.front &&
      (rc.archetype === "walkup" ||
        rc.archetype === "loft" ||
        rc.archetype === "stucco" ||
        rc.archetype === "castiron");
    if (gritty && bayW - winW > 1.6) {
      for (let i = 1; i < bays; i++) {
        const pick = r(300 + i);
        if (pick < 0.16) posters(f, i * bayW, 1.4, 0.012, 320 + i);
        else if (pick < 0.26)
          stick(
            f,
            i * bayW - 0.9,
            0.5 + r(340 + i) * 0.6,
            1.8,
            0.8,
            0.012,
            tagUv(Math.floor(r(360 + i) * TAGS)),
          );
      }
    }

    // fire escape on the front of walk-ups: a landing per floor and stairs
    // between; none over a walk-in's doorway, where its ladder would hang
    // through the shop's front wall into the room
    if (rc.fireEscape && f.front && !walkIn && floors >= 2 && bays >= 3) {
      const center =
        ((bays - 1) * 0.5 + 0.5 + (r(70) < 0.5 ? -1 : 0)) * bayW + bayW / 2;
      if (out && MESHY_ESCAPES) {
        for (let k = 0; k < floors; k++) {
          const p = at(f, center, groundH + 0.3 + k * floorH + 0.08, 0.05);
          out.escape.push({
            x: p.x,
            y: p.y - 0.14,
            z: p.z,
            yaw: Math.atan2(f.n.x, f.n.z),
          });
        }
      } else {
        const half = Math.min(1.4, bayW * 0.9);
        const depth = 0.95;
        for (let k = 0; k < floors; k++) {
          const y = groundH + 0.3 + k * floorH + 0.08;
          // landing
          metal.box(
            at(f, center - half, y, 0.02),
            at(f, center + half, y + 0.05, depth),
            METAL_RAIL,
            [0, 0],
          );
          // rails: top rail on three sides, posts and balusters
          const top = y + 1.0;
          metal.box(
            at(f, center - half, top, depth - 0.03),
            at(f, center + half, top + 0.04, depth),
            METAL_RAIL,
            [0, 0],
          );
          metal.box(
            at(f, center - half, top, 0.02),
            at(f, center - half + 0.03, top + 0.04, depth),
            METAL_RAIL,
            [0, 0],
          );
          metal.box(
            at(f, center + half - 0.03, top, 0.02),
            at(f, center + half, top + 0.04, depth),
            METAL_RAIL,
            [0, 0],
          );
          for (let s = -half; s <= half + 0.01; s += 0.3) {
            metal.box(
              at(f, center + s - 0.012, y, depth - 0.03),
              at(f, center + s + 0.012, top, depth),
              METAL_RAIL,
              [0, 0],
            );
          }
          for (let d = 0.25; d < depth - 0.1; d += 0.3) {
            metal.box(
              at(f, center - half, y, d - 0.012),
              at(f, center - half + 0.025, top, d + 0.012),
              METAL_RAIL,
              [0, 0],
            );
            metal.box(
              at(f, center + half - 0.025, y, d - 0.012),
              at(f, center + half, top, d + 0.012),
              METAL_RAIL,
              [0, 0],
            );
          }
          // the stair down to the landing below (the lowest has the drop ladder)
          const yb = k === 0 ? groundH - 2.2 : y - floorH;
          const sA = center + half - 0.3,
            sB = center + half - 0.3 - Math.min(2.2, floorH * 0.7);
          const n1 = f.u
            .clone()
            .multiplyScalar(0.0)
            .addScaledVector(UP, 1)
            .normalize();
          const w = 0.22;
          metal.quad(
            [
              at(f, sA, y - 0.02, 0.1),
              at(f, sA, y - 0.02, 0.1 + w),
              at(f, sB, yb + 0.02, 0.1 + w),
              at(f, sB, yb + 0.02, 0.1),
            ],
            n1,
            METAL_RAIL,
            [0, 0],
          );
          metal.quad(
            [
              at(f, sA, y - 0.02, 0.1 + w),
              at(f, sA, y - 0.02, 0.1),
              at(f, sB, yb + 0.02, 0.1),
              at(f, sB, yb + 0.02, 0.1 + w),
            ],
            n1.clone().negate(),
            METAL_RAIL,
            [0, 0],
          );
          metal.quad(
            [
              at(f, sA, y - 0.02, 0.1 + w + 0.55),
              at(f, sA, y - 0.02, 0.1 + w + 0.6),
              at(f, sB, yb + 0.02, 0.1 + w + 0.6),
              at(f, sB, yb + 0.02, 0.1 + w + 0.55),
            ],
            n1,
            METAL_RAIL,
            [0, 0],
          );
          metal.quad(
            [
              at(f, sA, y - 0.02, 0.1 + w + 0.6),
              at(f, sA, y - 0.02, 0.1 + w + 0.55),
              at(f, sB, yb + 0.02, 0.1 + w + 0.55),
              at(f, sB, yb + 0.02, 0.1 + w + 0.6),
            ],
            n1.clone().negate(),
            METAL_RAIL,
            [0, 0],
          );
        }
      }
    }

    // cornice and parapet
    if (rc.cornice > 0) {
      const c = rc.cornice;
      slab(
        f,
        -c * 0.3,
        L + c * 0.3,
        H - c,
        H - c * 0.55,
        c * 0.35,
        rc.trimTint,
        trimTex,
      );
      slab(
        f,
        -c * 0.45,
        L + c * 0.45,
        H - c * 0.55,
        H - c * 0.1,
        c * 0.55,
        rc.trimTint,
        trimTex,
      );
      // dentils: small blocks under the cornice
      if (
        rc.archetype === "castiron" ||
        rc.archetype === "prewar" ||
        rc.archetype === "brownstone"
      )
        for (let s = 0.3; s < L - 0.3; s += 0.6)
          slab(
            f,
            s,
            s + 0.25,
            H - c - 0.2,
            H - c,
            c * 0.25,
            rc.trimTint,
            trimTex,
          );
    }
    wallQuad(
      0,
      L,
      H - (rc.cornice > 0 ? rc.cornice : 0),
      H + parapet,
      tower ? trimTex : wallTex,
      tower ? rc.trimTint : rc.tint,
    );
    if (parapet === 0) continue;
    // the parapet's top and inner face
    wall.quad(
      [
        at(f, 0, H + parapet, 0),
        at(f, L, H + parapet, 0),
        at(f, L, H + parapet, -0.35),
        at(f, 0, H + parapet, -0.35),
      ],
      UP,
      rc.trimTint,
      trimTex,
    );
    wall.quad(
      [
        at(f, L, H + parapet, -0.35),
        at(f, L, H, -0.35),
        at(f, 0, H, -0.35),
        at(f, 0, H + parapet, -0.35),
      ],
      f.n.clone().negate(),
      rc.tint,
      wallTex,
    );
  }

  // roof
  const w = x1 - x0,
    dpt = z1 - z0;
  if (house) {
    // a gable roof with the ridge along the long side, eaves past the walls,
    // gable ends in the siding, and a brick chimney
    const along = w >= dpt;
    const rise = Math.min(w, dpt) * 0.38;
    const e = 0.45;
    const shingles: [number, number] = [
      layerOf(r(29) < 0.5 ? "grey_roof_01" : "roof_slates_02"),
      0.4,
    ];
    const ridgeY = H + rise;
    const roofTint = r(29) < 0.5 ? "#8a8784" : "#5e5a56";
    if (along) {
      const zm = (z0 + z1) / 2;
      wall.quad(
        [
          v(x0 - e, H - 0.1, z1 + e),
          v(x1 + e, H - 0.1, z1 + e),
          v(x1 + e, ridgeY, zm),
          v(x0 - e, ridgeY, zm),
        ],
        v(0, dpt / 2, rise).normalize(),
        roofTint,
        shingles,
      );
      wall.quad(
        [
          v(x1 + e, H - 0.1, z0 - e),
          v(x0 - e, H - 0.1, z0 - e),
          v(x0 - e, ridgeY, zm),
          v(x1 + e, ridgeY, zm),
        ],
        v(0, dpt / 2, -rise).normalize(),
        roofTint,
        shingles,
      );
      // underside of the eaves and the gable ends
      wall.quad(
        [
          v(x0 - e, H - 0.1, z1 + e),
          v(x0 - e, H - 0.1, z0 - e),
          v(x1 + e, H - 0.1, z0 - e),
          v(x1 + e, H - 0.1, z1 + e),
        ],
        v(0, -1, 0),
        rc.trimTint,
        trimTex,
      );
      wall.quad(
        [v(x1, H, z0), v(x1, H, z1), v(x1, ridgeY, zm), v(x1, ridgeY, zm)],
        v(1, 0, 0),
        rc.tint,
        wallTex,
      );
      wall.quad(
        [v(x0, H, z1), v(x0, H, z0), v(x0, ridgeY, zm), v(x0, ridgeY, zm)],
        v(-1, 0, 0),
        rc.tint,
        wallTex,
      );
    } else {
      const xm = (x0 + x1) / 2;
      wall.quad(
        [
          v(x1 + e, H - 0.1, z0 - e),
          v(x1 + e, H - 0.1, z1 + e),
          v(xm, ridgeY, z1 + e),
          v(xm, ridgeY, z0 - e),
        ],
        v(rise, w / 2, 0).normalize(),
        roofTint,
        shingles,
      );
      wall.quad(
        [
          v(x0 - e, H - 0.1, z1 + e),
          v(x0 - e, H - 0.1, z0 - e),
          v(xm, ridgeY, z0 - e),
          v(xm, ridgeY, z1 + e),
        ],
        v(-rise, w / 2, 0).normalize(),
        roofTint,
        shingles,
      );
      wall.quad(
        [
          v(x0 - e, H - 0.1, z1 + e),
          v(x0 - e, H - 0.1, z0 - e),
          v(x1 + e, H - 0.1, z0 - e),
          v(x1 + e, H - 0.1, z1 + e),
        ],
        v(0, -1, 0),
        rc.trimTint,
        trimTex,
      );
      wall.quad(
        [v(x0, H, z1), v(x1, H, z1), v(xm, ridgeY, z1), v(xm, ridgeY, z1)],
        v(0, 0, 1),
        rc.tint,
        wallTex,
      );
      wall.quad(
        [v(x1, H, z0), v(x0, H, z0), v(xm, ridgeY, z0), v(xm, ridgeY, z0)],
        v(0, 0, -1),
        rc.tint,
        wallTex,
      );
    }
    const cx = x0 + w * (0.25 + 0.5 * r(31)),
      cz = z0 + dpt * (0.3 + 0.4 * r(32));
    wall.box(
      v(cx - 0.4, H - 0.5, cz - 0.4),
      v(cx + 0.4, ridgeY + 0.6, cz + 0.4),
      "#ffffff",
      [layerOf("red_brick_03"), 0.45],
    );
    return merge([wall, glass, metal, paint, sign, decal]);
  }
  const gravel = r(80) < 0.4;
  wall.quad(
    [v(x0, H, z1), v(x1, H, z1), v(x1, H, z0), v(x0, H, z0)],
    UP,
    gravel ? "#b9b1a4" : "#5a5753",
    gravel ? [layerOf("tarred_gravel"), 0.5] : roofTex,
  );
  if (!tower && !beach && w > 10 && dpt > 8) {
    // stair bulkhead
    const bx = x0 + 2 + r(81) * (w - 6),
      bz = z0 + 2 + r(82) * (dpt - 5);
    wall.box(v(bx, H, bz), v(bx + 3.2, H + 2.7, bz + 2.6), rc.tint, wallTex);
    wall.quad(
      [
        v(bx - 0.1, H + 2.75, bz + 2.7),
        v(bx + 3.3, H + 2.75, bz + 2.7),
        v(bx + 3.3, H + 2.75, bz - 0.1),
        v(bx - 0.1, H + 2.75, bz - 0.1),
      ],
      UP,
      "#4a4846",
      roofTex,
    );
    // air handlers and vents
    const units = 1 + Math.floor(r(83) * 3);
    for (let i = 0; i < units; i++) {
      const ux = x0 + 1.5 + r(84 + i) * (w - 4),
        uz = z0 + 1.5 + r(90 + i) * (dpt - 4);
      metal.box(
        v(ux, H, uz),
        v(ux + 1.2 + r(96 + i), H + 0.9, uz + 1.0),
        "#9a9ea3",
        [0, 0],
      );
    }
    // water tanks are the Meshy model (MeshyStreet.tsx), placed by waterTowerSpots();
    // roof clutter (HVAC, dishes) likewise by roofSpots()
  }
  if (tower) {
    // a mechanical crown
    wall.box(
      v(x0 + w * 0.2, H, z0 + dpt * 0.2),
      v(x1 - w * 0.2, H + 3.5, z1 - dpt * 0.2),
      rc.trimTint,
      trimTex,
    );
  }

  return merge([wall, glass, metal, paint, sign, decal]);
}

/** Concatenates the per-material groups into one BufferGeometry with one draw
 * group each (group i uses material i). */
function merge(groups: readonly Group3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  const total = groups.reduce((n, g) => n + g.positions.length / 3, 0);
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const colors = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  const tex = new Float32Array(total * 3);
  const index: number[] = [];
  let start = 0;
  let vertex = 0;
  groups.forEach((g, i) => {
    // no spread pushes: a building with railings has more vertices than the
    // call stack takes as arguments
    positions.set(g.positions, vertex * 3);
    normals.set(g.normals, vertex * 3);
    colors.set(g.colors, vertex * 3);
    uvs.set(g.uvs, vertex * 2);
    tex.set(g.tex, vertex * 3);
    for (const k of g.index) index.push(k + vertex);
    geometry.addGroup(start, g.index.length, i);
    start += g.index.length;
    vertex += g.positions.length / 3;
  });
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute("aTex", new THREE.BufferAttribute(tex, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

/** Where the Meshy water tanks stand (MeshyStreet.tsx): the larger flat roofs
 * of non-tower, non-beach buildings that roll `waterTower`, at a hashed spot
 * 4 m in from the edges. `y` is the roof height less the 0.14 m the street
 * props add for the sidewalk, so the tank sits on the roof. */
export function waterTowerSpots(): {
  x: number;
  y: number;
  z: number;
  yaw: number;
}[] {
  const out: { x: number; y: number; z: number; yaw: number }[] = [];
  for (const b of BUILDINGS) {
    const rc = recipeOf(b);
    if (!rc.waterTower || rc.archetype === "tower" || rc.archetype === "beach")
      continue;
    const xs = b.footprint.map(([x]) => x);
    const zs = b.footprint.map(([, z]) => z);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs);
    const z0 = Math.min(...zs),
      z1 = Math.max(...zs);
    const w = x1 - x0,
      dpt = z1 - z0;
    if (!(w > 14 && dpt > 10)) continue;
    const r = seeded(b);
    out.push({
      x: x0 + 4 + r(97) * (w - 8),
      // the roof sits 0.14 below the chunk's y offset applied by the caller
      y: b.height - 0.14,
      z: z0 + 4 + r(98) * (dpt - 8),
      yaw: r(99) * Math.PI * 2,
    });
  }
  return out;
}

/** Rooftop clutter spots (MeshyStreet.tsx): an HVAC unit near the middle of
 * the bigger flat roofs, a dish cluster at a parapet of the walk-ups. */
export function roofSpots(): { hvac: Attach[]; dishes: Attach[] } {
  const hvac: Attach[] = [];
  const dishes: Attach[] = [];
  for (const b of BUILDINGS) {
    const rc = recipeOf(b);
    if (rc.archetype === "house" || rc.archetype === "beach") continue;
    const xs = b.footprint.map(([x]) => x);
    const zs = b.footprint.map(([, z]) => z);
    const x0 = Math.min(...xs),
      x1 = Math.max(...xs);
    const z0 = Math.min(...zs),
      z1 = Math.max(...zs);
    const w = x1 - x0,
      dpt = z1 - z0;
    const r = seeded(b);
    const y = b.height - 0.14;
    if (w > 12 && dpt > 10 && r(81) < 0.4)
      hvac.push({
        x: x0 + 3 + r(82) * (w - 6),
        y,
        z: z0 + 3 + r(83) * (dpt - 6),
        yaw: Math.floor(r(84) * 4) * (Math.PI / 2),
      });
    if (rc.archetype === "walkup" && w > 8 && r(85) < 0.45)
      dishes.push({
        x: x0 + 1 + r(86) * (w - 2),
        y,
        z: r(87) < 0.5 ? z0 + 0.6 : z1 - 0.6,
        yaw: r(88) * Math.PI * 2,
      });
  }
  return { hvac, dishes };
}

/**
 * One cornice module per meter along every exposed face whose recipe has a
 * real cornice: MeshyStreet draws art/city/trim_kit.py's profiled module
 * there (brackets, dentils, crown) over the slab cornice. Its center sits on
 * the wall plane at the cornice's base, yaw facing out; houses, beach fronts
 * and towers keep their plain eaves.
 */
export function corniceSpots(): Attach[] {
  const out: Attach[] = [];
  for (const b of BUILDINGS) {
    const rc = recipeOf(b);
    if (
      rc.cornice < 0.7 ||
      rc.archetype === "house" ||
      rc.archetype === "beach" ||
      rc.archetype === "stucco"
    )
      continue;
    for (const f of facesOf(b)) {
      if (f.blocked || f.length < 2) continue;
      const yaw = Math.atan2(f.n.x, f.n.z);
      for (let s = 0.5; s <= f.length - 0.5; s += 1) {
        const p = at(f, s, b.height - rc.cornice, 0);
        out.push({ x: p.x, y: p.y, z: p.z, yaw });
      }
    }
  }
  return out;
}

/**
 * Where art/city/trim_kit.py's doors stand (MeshyStreet draws them on the
 * high tier): a brownstone's parlor door at the top of its stoop, set into
 * the vestibule like the painted quad it covers, and a walk-up's street door
 * at the ground. Storefronts keep their glass doors, houses their porches.
 */
export function doorSpots(): { entry: Attach[]; stoop: Attach[] } {
  const entry: Attach[] = [];
  const stoop: Attach[] = [];
  for (const b of BUILDINGS) {
    const rc = recipeOf(b);
    if (rc.storefront || rc.archetype === "house" || rc.archetype === "beach")
      continue;
    const H = b.height;
    const groundH = Math.min(rc.groundHeight, H - 1);
    for (const f of facesOf(b)) {
      if (!f.front || f.blocked || f.length < 2.5) continue;
      const bays = Math.max(1, Math.round(f.length / rc.bayWidth));
      const doorS = f.door ?? (f.length / bays) * 0.5 + 0.2;
      const yaw = Math.atan2(f.n.x, f.n.z);
      const parlor = rc.archetype === "brownstone";
      const p = parlor
        ? at(f, doorS, groundH - 0.3, -0.5)
        : at(f, doorS, 0, -0.3);
      (parlor ? stoop : entry).push({ x: p.x, y: p.y, z: p.z, yaw });
    }
  }
  return { entry, stoop };
}

/** Buildings grouped into 64 m chunks so each merged mesh frustum-culls. */
export const CHUNK = 64;
/** The 64 m chunk a building belongs to ("cx,cz" cell indices), from its footprint center. */
export function chunkKey(b: Building): string {
  const xs = b.footprint.map(([x]) => x);
  const zs = b.footprint.map(([, z]) => z);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return `${Math.floor(cx / CHUNK)},${Math.floor(cz / CHUNK)}`;
}

/** The merged geometry of a chunk's buildings, with one group per material. */
export function chunkGeometry(
  buildings: readonly Building[],
  hang?: Attachments,
): THREE.BufferGeometry {
  const parts = buildings.map((b) => buildingGeometry(b, hang));
  const out = new THREE.BufferGeometry();
  const names = ["position", "normal", "color", "uv", "aTex"] as const;
  const sizes = { position: 3, normal: 3, color: 3, uv: 2, aTex: 3 } as const;
  const arrays: Record<(typeof names)[number], number[]> = {
    position: [],
    normal: [],
    color: [],
    uv: [],
    aTex: [],
  };
  const index: number[] = [];
  // gather every part's group i, in material order, so the result has one
  // group per material (six, `GROUPS`)
  let start = 0;
  for (let gi = 0; gi < GROUPS.length; gi++) {
    const groupStart = start;
    for (const p of parts) {
      const group = p.groups[gi];
      if (!group) continue;
      const offset = arrays.position.length / 3;
      const pi = p.getIndex();
      if (!pi) continue;
      // copy the vertices this group references (parts are built so each group's
      // vertices are contiguous and in order, so a range copy is exact)
      let lo = Infinity,
        hi = -Infinity;
      for (let k = group.start; k < group.start + group.count; k++) {
        const vi = pi.getX(k);
        if (vi < lo) lo = vi;
        if (vi > hi) hi = vi;
      }
      if (lo === Infinity) continue;
      for (const name of names) {
        const attr = p.getAttribute(name);
        const n = sizes[name];
        for (let vi = lo; vi <= hi; vi++)
          for (let c = 0; c < n; c++)
            arrays[name].push(attr.array[vi * n + c] ?? 0);
      }
      for (let k = group.start; k < group.start + group.count; k++)
        index.push(pi.getX(k) - lo + offset);
      start += group.count;
    }
    out.addGroup(groupStart, start - groupStart, gi);
  }
  for (const name of names)
    out.setAttribute(
      name,
      new THREE.Float32BufferAttribute(arrays[name], sizes[name]),
    );
  out.setIndex(index);
  out.computeBoundingSphere();
  for (const p of parts) p.dispose();
  return out;
}
