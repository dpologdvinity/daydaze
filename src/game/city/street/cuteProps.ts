// The cute tiny props: realistic street dressing (crates, barrels, bags,
// planters) and quirky findables (gnomes, statues, a treasure chest) at the
// foot of building fronts, each placed where it could really be found and
// tagged ambient or findable (a later scavenger hunt may ask players to
// photograph the findable ones; no hunt logic lives here). Pure and
// data-driven: a new prop is one row in CUTE_ROWS (plus its GLB, its
// MODEL_COST entry in budget.ts and its credits), no new code. Spots follow
// the street-prop idiom of meshyStreet.ts (a hash per building picks which
// fronts get which prop), and meshyStreet.ts lists them with the other
// STREET_PROPS so the client and the low-tier budget treat them alike.
import { pointInPolygon } from "../../core/walk.ts";
import { hash } from "../hash.ts";
import { BUILDINGS, SUBURB_LAWNS } from "../layout.ts";
import { facingOf } from "./dressing.ts";
import type { Prop } from "./streetProp.ts";
import type { Spot } from "./streetPoles.ts";

/** The folder of the cute GLBs (public/models/city-cute/). */
export const CUTE_DIR = "/models/city-cute";

export type CuteRow = {
  /** GLB stem in `dir`. */
  file: string;
  /** Folder of the GLB when it is already shipped elsewhere (default CUTE_DIR). */
  dir?: string;
  /** Standing height in meters (tiny: most are under 0.7; statues may reach about 1). */
  height: number;
  /** Neighborhoods whose building fronts may hold it (see Building.neighborhood). */
  hoods: readonly string[];
  /** Narrows the hoods to buildings whose id matches (a bistro, a gate, a yard). */
  only?: RegExp;
  /** Stand on a suburban front lawn (SUBURB_LAWNS), never on sidewalk paving. */
  lawn?: boolean;
  /** Stand beside the building's door (needs one; buildings without it get none). */
  atDoor?: boolean;
  /** Turn its face to the street (forward is +z in the GLB) instead of a random yaw. */
  faceStreet?: boolean;
  /** Meters out from the wall (default 0.8 to 1.8, off the shop base and well inside the 4 m sidewalk); lawn ornaments go deeper. */
  depth?: readonly [number, number];
  /** Chance per eligible building that it stands there (0..1). */
  odds: number;
  /**
   * ambient: ordinary realistic dressing (crates, barrels, bags, planters).
   * findable: cute or quirky, a later scavenger hunt may ask for a photo of it.
   * Data only here: the hunt itself is not built yet.
   */
  tag: "ambient" | "findable";
};

/** Every tag a row may carry (the test checks rows against it). */
export const CUTE_TAGS: readonly CuteRow["tag"][] = ["ambient", "findable"];

/**
 * One row per prop; the row's index salts the building hash so props differ.
 * Rule for every row: could you find it there in real life? Indoor things
 * (frames, vases, clocks, TVs, registers, katana stands, pillows) are not here.
 */
export const CUTE_ROWS: readonly CuteRow[] = [
  // front-yard ornaments: only on the lawns of Suburbia's houses
  {
    file: "garden_gnome",
    dir: "/models/shops",
    height: 0.6,
    hoods: ["suburbia"],
    only: /^suburb-/,
    lawn: true,
    depth: [2, 5],
    odds: 0.5,
    tag: "findable",
  },
  {
    file: "cat-statue",
    height: 0.28,
    hoods: ["suburbia"],
    only: /^suburb-/,
    lawn: true,
    depth: [1.5, 4],
    odds: 0.8,
    tag: "findable",
  },
  // clay pots by the front wall of a house (Uptown stoops leave no clear spot)
  {
    file: "planter_pot_clay",
    dir: "/models/shops",
    height: 0.22,
    hoods: ["suburbia"],
    only: /^suburb-/,
    lawn: true,
    odds: 0.5,
    tag: "ambient",
  },
  // wine barrel by the Uptown wine bar and the late-night bars
  {
    file: "wine_barrel_01",
    dir: "/models/nightlife",
    height: 0.87,
    hoods: ["uptown", "nightlife-row"],
    only: /^(wine-bar|jazz-club|speakeasy|violet-hour)$/,
    odds: 1,
    tag: "ambient",
  },
  // delivery clutter at the street fronts of the infill rows (their back alleys
  // already hold the yard dumpsters, bags and bins), spray cans by Arts District walls
  {
    file: "plastic-crate-01",
    height: 0.27,
    hoods: ["arts-district", "nightlife-row", "little-manila"],
    only: /^infill-/,
    odds: 0.08,
    tag: "ambient",
  },
  {
    file: "plastic_crate_02",
    dir: "/models/shops",
    height: 0.25,
    hoods: ["arts-district", "downtown", "chinatown-koreatown"],
    only: /^infill-/,
    odds: 0.08,
    tag: "ambient",
  },
  {
    file: "plastic-crate-03",
    height: 0.265,
    hoods: ["arts-district", "little-manila", "nightlife-row"],
    only: /^infill-/,
    odds: 0.08,
    tag: "ambient",
  },
  {
    file: "trash-bag",
    height: 0.575,
    hoods: [
      "downtown",
      "nightlife-row",
      "chinatown-koreatown",
      "little-manila",
    ],
    only: /^infill-/,
    odds: 0.06,
    tag: "ambient",
  },
  {
    file: "spray-paint-bottles",
    height: 0.23,
    hoods: ["arts-district"],
    only: /^arts-/,
    odds: 0.15,
    tag: "ambient",
  },
  // fairground gates cook and run generators on gas
  {
    file: "lpg-tank",
    height: 0.64,
    hoods: ["fairground"],
    only: /^(speedway|carnival)-gate$/,
    odds: 1,
    tag: "ambient",
  },
  // beach, boardwalk and fairground
  {
    file: "treasure_chest",
    dir: "/models/water",
    height: 0.62,
    hoods: ["beachside", "fairground"],
    only: /^(beach-|carnival-gate)/,
    odds: 0.4,
    tag: "findable",
  },
  {
    file: "rubber_duck_toy",
    dir: "/models/shops",
    height: 0.15,
    hoods: ["beachside"],
    only: /^(splash-gate|boardwalk-shop-)/,
    odds: 0.06,
    tag: "findable",
  },
  {
    file: "boombox",
    dir: "/models/shops",
    height: 0.47,
    hoods: ["beachside"],
    only: /^(boardwalk-shop-|roller-rink|skatepark-gate)/,
    odds: 0.05,
    tag: "ambient",
  },
  // statues and busts at plazas, galleries, museums and the aquarium
  {
    file: "whale-statue",
    height: 1.07,
    hoods: ["beachside", "uptown"],
    only: /^(galleria|splash-gate|aquarium)$/,
    odds: 1,
    tag: "findable",
  },
  {
    file: "marble_bust_01",
    dir: "/models/shops",
    height: 0.52,
    hoods: ["little-manila", "uptown"],
    only: /^(museum|bookshop)$/,
    atDoor: true,
    faceStreet: true,
    odds: 1,
    tag: "findable",
  },
];

/** Closest two cute props may stand, in meters. */
export const MIN_GAP = 1.5;

/** Street props for every cute row, spotted at the corner of a building front. */
export function cuteProps(rows: readonly CuteRow[] = CUTE_ROWS): Prop[] {
  /** Every spot placed so far, so no two props (of any row) stack on each other. */
  const taken: Spot[] = [];
  return rows.map((row, r) => {
    const spots: Spot[] = [];
    BUILDINGS.forEach((b, i) => {
      if (!row.hoods.includes(b.neighborhood)) return;
      if (row.only && !row.only.test(b.id)) return;
      if (hash(i * 3.7, 50 + r) > row.odds) return;
      const { front: f, yaw } = facingOf(b);
      // same safe-front rule as the curb bags: only fronts facing the +z street
      if (yaw !== 0 || f.w < 6) return;
      const [d0, d1] = row.depth ?? [0.8, 1.8];
      const z = f.faceZ + f.out1 * (d0 + hash(i, 90 + r) * (d1 - d0));
      let x = f.cx + f.w * (hash(i, 70 + r) - 0.5) * 0.9;
      if (row.atDoor) {
        // beside the door, never in front of it (the doorway stays clear)
        if (!b.door) return;
        x = b.door.position[0] + (hash(i, 70 + r) < 0.5 ? -1.4 : 1.4);
      }
      // a lawn row needs a house: a lawn holds a point just in front of its wall
      if (
        row.lawn &&
        !(
          SUBURB_LAWNS.some((l) =>
            pointInPolygon(l.polygon, [f.cx, f.faceZ + f.out1]),
          ) && SUBURB_LAWNS.some((l) => pointInPolygon(l.polygon, [x, z]))
        )
      )
        return;
      const spot: Spot = {
        x,
        y: 0,
        z,
        // a facing prop turns its front (+z in the GLB) to the street, with a small wobble
        yaw: row.faceStreet
          ? (f.out1 > 0 ? 0 : Math.PI) + (hash(i, 110 + r) - 0.5) * 0.5
          : hash(i, 110 + r) * Math.PI * 2,
      };
      // a shell inside a treasure chest is no find: keep props apart
      if (taken.some((o) => Math.hypot(o.x - spot.x, o.z - spot.z) < MIN_GAP))
        return;
      taken.push(spot);
      spots.push(spot);
    });
    // low tier draws them only inside LOW_RANGE (meshyStreet.ts); few and tiny
    return {
      file: row.file,
      dir: row.dir ?? CUTE_DIR,
      height: row.height,
      spots,
      stream: true,
      range: 40,
    };
  });
}
