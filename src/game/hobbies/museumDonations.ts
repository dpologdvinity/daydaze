// The museum accepts discovered city objects and one certificate per rare
// catch or harvest. Donations preserve the permanent discovery history.
// An item's id says what it is: `city:<find id>`, `fish:<spot>:<species>` or
// `harvest:<venue>:<crop>` or `gem:<variety>` (a polished specimen). A donation is only allowed (and only survives a
// merge) while the save's own discovery journals prove ownership. Pure.
import { CITY_FINDS } from "../city/events/finds.ts";
import { CROP_IDS, CROPS, type FarmSave } from "../venues/outdoors/farm.ts";
import {
  GARDEN_CROP_IDS,
  GARDEN_CROPS,
  type GardenSave,
} from "../venues/outdoors/garden.ts";
import type { FishJournal } from "./fishJournal.ts";
import {
  VARIETIES,
  VARIETY_IDS,
  polishedVarieties,
  type GemJournal,
} from "./gemProspecting.ts";

/** The slice of a save the museum reads and writes (`donations` is item ids). */
type MuseumState = {
  farm: FarmSave;
  garden: GardenSave;
  fishJournal: FishJournal;
  finds: readonly string[];
  donations: readonly string[];
  gems?: GemJournal;
};

/** What kind of thing a donation is. */
type DonationKind = "city" | "fish" | "harvest" | "gem";
/** One donatable item: its stable `id`, display `title` and kind. */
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
/** One certificate per crop at each venue that grows it. */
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
// The three item lists, built once from the catalogs above and the games' data.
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
const GEM_ITEMS: readonly MuseumItem[] = VARIETY_IDS.map((id) => ({
  id: `gem:${id}`,
  title: `Polished ${VARIETIES[id].name}`,
  kind: "gem",
}));
/** Every item the museum can ever accept. */
export const MUSEUM_ITEMS = [
  ...CITY_ITEMS,
  ...FISH_ITEMS,
  ...HARVEST_ITEMS,
  ...GEM_ITEMS,
];
/** XP a donation is worth. */
export const DONATION_XP = 20;
const catalog = new Map(MUSEUM_ITEMS.map((item) => [item.id, item]));

/** The catalog item with this id, or undefined. */
export function museumItem(id: string): MuseumItem | undefined {
  return catalog.get(id);
}

/** A donations list from untrusted data: known ids only, no repeats. */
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

/**
 * The items this save could donate right now: found city objects, any landed
 * fish of a rare species at its spot, polished gem varieties, and crops with at least one rare
 * harvest. Includes ones already donated (donateItem filters those).
 */
export function eligibleMuseumItems(save: MuseumState): MuseumItem[] {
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
  for (const variety of polishedVarieties(save.gems)) {
    const item = museumItem(`gem:${variety}`);
    if (item) eligible.push(item);
  }
  for (const { venue, crop } of RARE_HARVESTS) {
    const item = museumItem(`harvest:${venue}:${crop}`);
    const record =
      venue === "farm" ? save.farm.mastery[crop] : save.garden.mastery[crop];
    if (item && record && record.rare > 0) eligible.push(item);
  }
  return eligible;
}

/** Donates `id` once; an unknown, ineligible or repeated id returns `save` unchanged. */
export function donateItem<T extends MuseumState>(save: T, id: string): T {
  if (
    save.donations.includes(id) ||
    !eligibleMuseumItems(save).some((item) => item.id === id)
  )
    return save;
  return { ...save, donations: [...save.donations, id] };
}

/**
 * Ownership is backed by the merged discovery journals. An incoming save's
 * museum flags cannot create an eligible object by themselves: the union of
 * donations is filtered to what `base` makes eligible. Returns `base` itself
 * when nothing changes.
 */
export function mergeMuseumDonations<T extends MuseumState>(
  base: T,
  incoming: MuseumState,
): T {
  const eligible = new Set(eligibleMuseumItems(base).map((item) => item.id));
  const donations = [
    ...new Set([...base.donations, ...incoming.donations]),
  ].filter((id) => eligible.has(id));
  return donations.length === base.donations.length &&
    donations.every((id, index) => id === base.donations[index])
    ? base
    : { ...base, donations };
}
