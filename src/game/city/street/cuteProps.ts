// The cute tiny props (public/models/city-cute/): little animals, toys and
// keepsakes tucked at the foot of building fronts around the city, each small
// and a bit hidden so a later scavenger hunt can ask players to photograph
// them. Pure and data-driven: a new prop is one row in CUTE_ROWS (plus its
// GLB, its MODEL_COST entry in budget.ts and its credits), no new code. The
// spots follow the street-prop idiom of meshyStreet.ts (a hash per building
// picks which fronts get which prop), and meshyStreet.ts lists them with the
// other STREET_PROPS so the client and the low-tier budget treat them alike.
import { hash } from "../hash.ts";
import { BUILDINGS } from "../layout.ts";
import { facingOf } from "./dressing.ts";
import type { Prop, Spot } from "./meshyStreet.ts";

/** The folder of the cute GLBs (public/models/city-cute/). */
export const CUTE_DIR = "/models/city-cute";

export type CuteRow = {
  /** GLB stem in CUTE_DIR. */
  file: string;
  /** Standing height in meters (tiny: most are under 0.4). */
  height: number;
  /** Neighborhoods whose building fronts may hold it (see Building.neighborhood). */
  hoods: readonly string[];
  /** Chance per eligible building that it stands there (0..1). */
  odds: number;
};

/** One row per prop; the row's index salts the building hash so props differ. */
export const CUTE_ROWS: readonly CuteRow[] = [
  {
    file: "rubber-duck",
    height: 0.3,
    hoods: ["beachside", "downtown", "arts-district", "little-manila"],
    odds: 0.12,
  },
];

/** Street props for every cute row, spotted at the corner of a building front. */
export function cuteProps(rows: readonly CuteRow[] = CUTE_ROWS): Prop[] {
  return rows.map((row, r) => {
    const spots: Spot[] = [];
    BUILDINGS.forEach((b, i) => {
      if (!row.hoods.includes(b.neighborhood)) return;
      if (hash(i * 3.7, 50 + r) > row.odds) return;
      const { front: f, yaw } = facingOf(b);
      // same safe-front rule as the curb bags: only fronts facing the +z street
      if (yaw !== 0 || f.w < 6) return;
      spots.push({
        x: f.cx + f.w * (hash(i, 70 + r) - 0.5) * 0.9,
        y: 0,
        z: f.faceZ + f.out1 * (0.6 + hash(i, 90 + r) * 0.5),
        yaw: hash(i, 110 + r) * Math.PI * 2,
      });
    });
    // low tier draws them only inside LOW_RANGE (meshyStreet.ts); few and tiny
    return {
      file: row.file,
      dir: CUTE_DIR,
      height: row.height,
      spots,
      stream: true,
      range: 40,
    };
  });
}
