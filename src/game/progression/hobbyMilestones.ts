// Fixed reward amounts for the permanent discovery journal. The same rules
// pay a guest locally and reconcile claims on the account server.
import { CITY_FINDS, FIND_XP, mergeFinds } from "../city/finds.ts";
import type { SaveV1 } from "../save.ts";

type HobbyMilestone = { id: string; xp: number };
const knownClaims = new Set(CITY_FINDS.map((item) => `find:${item.id}`));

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

export function earnedHobbyMilestones(
  save: Pick<SaveV1, "finds">,
): HobbyMilestone[] {
  return save.finds.flatMap((id) =>
    knownClaims.has(`find:${id}`) ? [{ id: `find:${id}`, xp: FIND_XP }] : [],
  );
}

export function mergeFindRecords(base: SaveV1, incoming: SaveV1): SaveV1 {
  const finds = mergeFinds(base.finds, incoming.finds);
  return finds === base.finds ? base : { ...base, finds };
}
