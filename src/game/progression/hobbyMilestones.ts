// Fixed reward amounts for the permanent discovery journal. The same rules
// pay a guest locally and reconcile claims on the account server.
import { CITY_FINDS, FIND_XP, mergeFinds } from "../city/finds.ts";
import {
  DONATION_XP,
  MUSEUM_ITEMS,
  eligibleMuseumItems,
  mergeMuseumDonations,
} from "../museumDonations.ts";
import type { Ladder } from "./progression.ts";
import type { SaveV1 } from "../save.ts";

type HobbyMilestone = { id: string; xp: number; ladder: Ladder };
const knownClaims = new Set([
  ...CITY_FINDS.map((item) => `find:${item.id}`),
  ...MUSEUM_ITEMS.map((item) => `donation:${item.id}`),
]);

export function cleanHobbyClaims(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (id): id is string => typeof id === "string" && knownClaims.has(id),
      ),
    ),
  ];
}

export function earnedHobbyMilestones(save: SaveV1): HobbyMilestone[] {
  const eligible = new Set(eligibleMuseumItems(save).map((item) => item.id));
  return [
    ...save.finds.flatMap((id): HobbyMilestone[] =>
      knownClaims.has(`find:${id}`)
        ? [{ id: `find:${id}`, xp: FIND_XP, ladder: "hustle" }]
        : [],
    ),
    ...save.donations.flatMap((id): HobbyMilestone[] =>
      eligible.has(id)
        ? [{ id: `donation:${id}`, xp: DONATION_XP, ladder: "fame" }]
        : [],
    ),
  ];
}

export function mergeFindRecords(base: SaveV1, incoming: SaveV1): SaveV1 {
  const finds = mergeFinds(base.finds, incoming.finds);
  const merged = finds === base.finds ? base : { ...base, finds };
  return mergeMuseumDonations(merged, incoming);
}
