// Permanent city finds. Stable district/index IDs are saved, with names and
// locations supplied by the fixed catalog and all interaction checked in reach.
import type { Neighborhood } from "../buildings/buildingTypes.ts";
import type { Vec2 } from "../../core/walk.ts";
import { typedKeys } from "../../core/typed.ts";
import { FIND_LOCATIONS } from "./findLocations.ts";

export const FIND_SETS = {
  pins: ["Sunburst pin", "Bicycle pin", "Moon pin"],
  postcards: ["Skyline postcard", "Street scene postcard", "Sunset postcard"],
  charms: ["Lucky star charm", "Glass heart charm", "Tiny bell charm"],
  tokens: [
    "Brass arcade token",
    "Silver keepsake token",
    "Copper commemorative token",
  ],
  fossils: ["Shell imprint", "Leaf fossil", "Spiral fossil"],
  buttons: ["Pearl button", "Enamel button", "Flower button"],
  miniatures: ["Miniature street lamp", "Miniature camera", "Miniature teacup"],
  stamps: ["Garden stamp", "Festival stamp", "Travel stamp"],
} as const;
export type FindSet = keyof typeof FIND_SETS;
export type FindName = (typeof FIND_SETS)[FindSet][number];

export const FIND_DISTRICTS: Record<Neighborhood, string> = {
  downtown: "Downtown",
  "nightlife-row": "Nightlife Row",
  beachside: "Beachside",
  "little-manila": "Little Manila",
  "arts-district": "Arts District",
  "chinatown-koreatown": "Chinatown & Koreatown",
  uptown: "Uptown",
  suburbia: "Suburbia",
  fairground: "The Fairground",
};
export type CityFind = {
  id: string;
  title: string;
  name: FindName;
  set: FindSet;
  district: Neighborhood;
  position: Vec2;
};
const variants = typedKeys(FIND_SETS).flatMap((set) =>
  FIND_SETS[set].map((name) => ({ set, name })),
);
export const CITY_FINDS: readonly CityFind[] = typedKeys(
  FIND_LOCATIONS,
).flatMap((district) =>
  FIND_LOCATIONS[district].flatMap((position, index) => {
    const variant = variants[index];
    return variant
      ? [
          {
            id: `${district}-${index + 1}`,
            title: `${FIND_DISTRICTS[district]} ${variant.name}`,
            name: variant.name,
            set: variant.set,
            district,
            position,
          },
        ]
      : [];
  }),
);

const byId = new Map(CITY_FINDS.map((item) => [item.id, item]));
export function findById(id: string): CityFind | undefined {
  return byId.get(id);
}

/** Keep collectible geometry just above the sidewalk surface (0.14 m). */
export const FIND_GROUND_Y = 0.145;
export const FIND_REACH = 2.2;
export const FIND_XP = 10;
const distance = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function cleanFinds(raw: unknown): string[] {
  return Array.isArray(raw)
    ? [
        ...new Set(
          raw.filter(
            (id): id is string => typeof id === "string" && byId.has(id),
          ),
        ),
      ]
    : [];
}

export function mergeFinds(
  base: readonly string[],
  incoming: readonly string[],
): readonly string[] {
  const additions = incoming.filter((id) => byId.has(id) && !base.includes(id));
  return additions.length ? [...new Set([...base, ...additions])] : base;
}

export function nearestFind(
  found: readonly string[],
  position: Vec2,
): CityFind | null {
  let closest: CityFind | null = null;
  let nearest = FIND_REACH;
  for (const item of CITY_FINDS) {
    const range = distance(position, item.position);
    if (range <= nearest && !found.includes(item.id)) {
      closest = item;
      nearest = range;
    }
  }
  return closest;
}

export function collectFind(
  found: readonly string[],
  id: string,
  position: Vec2,
): readonly string[] {
  const item = byId.get(id);
  if (
    !item ||
    found.includes(id) ||
    !(distance(position, item.position) <= FIND_REACH)
  )
    return found;
  return [...found, id];
}

/** A district-relative compass clue, in the city map's north-up orientation. */
export function findClue(item: CityFind): string {
  const points = FIND_LOCATIONS[item.district];
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const midX = (Math.min(...xs) + Math.max(...xs)) / 2;
  const midZ = (Math.min(...zs) + Math.max(...zs)) / 2;
  return `${item.position[1] < midZ ? "North" : "South"}${item.position[0] < midX ? "west" : "east"} sidewalks`;
}
