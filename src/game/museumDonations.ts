// The museum accepts discovered city objects and one certificate per rare
// catch or harvest. Donations preserve the permanent discovery history.
import { CITY_FINDS } from "./city/finds.ts";
import { CROP_IDS, CROPS } from "./farm.ts";
import { GARDEN_CROP_IDS, GARDEN_CROPS } from "./garden.ts";
import type { SaveV1 } from "./save.ts";

type DonationKind = "city" | "fish" | "harvest";
export type MuseumItem = { id: string; title: string; kind: DonationKind };

/** The rare certificate catalog is fixed so a balance change never removes a
 * certificate the museum already accepted. */
const RARE_CATCHES = [
  ["marina", "Sunset marlin"],
  ["marina", "Moonfish"],
  ["boardwalk", "Pompano"],
  ["farm", "Golden koi"],
  ["farm", "Mirror carp"],
  ["forest", "Pike"],
  ["forest", "Golden trout"],
  ["open-water", "Bluefin tuna"],
  ["open-water", "Swordfish"],
] as const;
const RARE_HARVESTS = [
  ...CROP_IDS.map((id) => ({
    venue: "farm" as const,
    crop: id,
    title: CROPS[id].name,
  })),
  ...GARDEN_CROP_IDS.map((id) => ({
    venue: "garden" as const,
    crop: id,
    title: GARDEN_CROPS[id].name,
  })),
];
const CITY_ITEMS: readonly MuseumItem[] = CITY_FINDS.map((item) => ({
  id: `city:${item.id}`,
  title: item.title,
  kind: "city",
}));
const FISH_ITEMS: readonly MuseumItem[] = RARE_CATCHES.map(([spot, fish]) => ({
  id: `fish:${spot}:${fish}`,
  title: `${fish} catch certificate`,
  kind: "fish",
}));
const HARVEST_ITEMS: readonly MuseumItem[] = RARE_HARVESTS.map(
  ({ venue, crop, title }) => ({
    id: `harvest:${venue}:${crop}`,
    title: `Rare ${title} harvest certificate (${venue})`,
    kind: "harvest",
  }),
);
export const MUSEUM_ITEMS = [...CITY_ITEMS, ...FISH_ITEMS, ...HARVEST_ITEMS];
export const DONATION_XP = 20;
const catalog = new Map(MUSEUM_ITEMS.map((item) => [item.id, item]));

export function museumItem(id: string): MuseumItem | undefined {
  return catalog.get(id);
}

export function cleanMuseumDonations(raw: unknown): string[] {
  return Array.isArray(raw)
    ? [
        ...new Set(
          raw.filter(
            (id): id is string => typeof id === "string" && catalog.has(id),
          ),
        ),
      ]
    : [];
}

export function eligibleMuseumItems(save: SaveV1): MuseumItem[] {
  const eligible: MuseumItem[] = [];
  for (const id of save.finds) {
    const item = museumItem(`city:${id}`);
    if (item) eligible.push(item);
  }
  for (const [spot, fish] of RARE_CATCHES) {
    const item = museumItem(`fish:${spot}:${fish}`);
    if (item && save.fishJournal[spot]?.[fish] !== undefined)
      eligible.push(item);
  }
  for (const { venue, crop } of RARE_HARVESTS) {
    const item = museumItem(`harvest:${venue}:${crop}`);
    const record =
      venue === "farm" ? save.farm.mastery[crop] : save.garden.mastery[crop];
    if (item && record && record.rare > 0) eligible.push(item);
  }
  return eligible;
}

export function donateItem(save: SaveV1, id: string): SaveV1 {
  if (
    save.donations.includes(id) ||
    !eligibleMuseumItems(save).some((item) => item.id === id)
  )
    return save;
  return { ...save, donations: [...save.donations, id] };
}

/** Ownership is backed by the merged discovery journals. An incoming save's
 * museum flags cannot create an eligible object by themselves. */
export function mergeMuseumDonations(base: SaveV1, incoming: SaveV1): SaveV1 {
  const eligible = new Set(eligibleMuseumItems(base).map((item) => item.id));
  const donations = [
    ...new Set([...base.donations, ...incoming.donations]),
  ].filter((id) => eligible.has(id));
  return donations.length === base.donations.length &&
    donations.every((id, index) => id === base.donations[index])
    ? base
    : { ...base, donations };
}
