// Collections: a photo album of the places you've been, closet sets that pay
// a reward once you own every piece, and a sticker book of your best grade in
// each game. Places and claimed sets are save fields; stickers come straight
// from the personal bests. (Snapshot thumbnails live on the device, in
// src/client/album.ts: images are too big for the save.) Pure.

import { gradeFor, PRIZE_GAMES, PRIZE_TABLES, type Bests } from "./prizes.ts";
import type { PrizeGame } from "./prizes.ts";
import { isRoomId, ROOMS, type RoomId } from "../rooms.ts";
import { RECORD_IDS, type RecordId } from "./records.ts";
import {
  RESTORATION_IDS,
  RESTORATION_PROJECTS,
  type RestorationProjects,
} from "../hobbies/restoration.ts";
import { CRAFT_IDS, type CraftSave } from "../hobbies/crafting.ts";
import { RECIPE_IDS, type CookingSave } from "../hobbies/cooking.ts";
import { earn, type PayGrade } from "./wallet.ts";

/** Every place that gets a page in the album: every room but the jail cells. */
export const ALBUM_PLACES: readonly RoomId[] = Object.keys(ROOMS)
  .filter(isRoomId)
  .filter((id) => id !== "jail");

/** `visited` with `room` added (once), if it's an album place. */
export function visit(visited: readonly RoomId[], room: RoomId): RoomId[] {
  if (visited.includes(room) || !ALBUM_PLACES.includes(room))
    return [...visited];
  return [...visited, room];
}

/** A closet set: own every piece and claim its reward, once. */
export type ClosetSet = {
  /** Stored in `save.sets` once claimed. */
  id: string;
  label: string;
  /** Shop item ids (src/game/economy/shop.ts). */
  items: readonly string[];
  /** Coins for completing it. */
  reward: number;
};

/** Every set. Item ids are shop item ids: an outfit, a style, lips, shoes or piercing (never a free `#rrggbb` color). */
export const CLOSET_SETS: readonly ClosetSet[] = [
  {
    id: "y2k",
    label: "Y2K princess",
    items: [
      "tracksuit-y2k",
      "baby-tee-mini",
      "platforms",
      "lips-blue-raspberry-gloss",
    ],
    reward: 120,
  },
  {
    id: "red-carpet",
    label: "Red carpet",
    items: [
      "sequin-slip",
      "glam-faux-fur",
      "lips-chrome-berry",
      "diamond-stud",
    ],
    reward: 200,
  },
  {
    id: "salon-day",
    label: "Salon day",
    items: [
      "sleek-bob",
      "curl-cloud",
      "lips-chrome-berry",
      "lips-blue-raspberry-gloss",
    ],
    reward: 150,
  },
  {
    id: "pierced",
    label: "All the sparkle",
    items: ["rose-gold-stud", "rose-gold-ring", "diamond-stud", "opal-stud"],
    reward: 100,
  },
];

/** How many of a set's items the wardrobe holds (`complete` when all). */
export function setProgress(set: ClosetSet, wardrobe: readonly string[]) {
  const owned = set.items.filter((id) => wardrobe.includes(id)).length;
  return {
    owned,
    total: set.items.length,
    complete: owned === set.items.length,
  };
}

/** The result of claiming a set: the new coins and claimed list, or why not. */
export type ClaimResult =
  | { ok: true; coins: number; sets: string[] }
  | { ok: false; reason: "unknown" | "incomplete" | "claimed" };

/** Claims a complete set's reward: coins up, the set marked claimed. */
export function claimSet(
  save: { coins: number; wardrobe: readonly string[]; sets: readonly string[] },
  id: string,
): ClaimResult {
  const set = CLOSET_SETS.find((s) => s.id === id);
  if (!set) return { ok: false, reason: "unknown" };
  if (save.sets.includes(id)) return { ok: false, reason: "claimed" };
  if (!setProgress(set, save.wardrobe).complete)
    return { ok: false, reason: "incomplete" };
  return {
    ok: true,
    coins: earn(save.coins, set.reward),
    sets: [...save.sets, id],
  };
}

/** New journal goals use the same bounded set receipt list as closet sets.
 * Fixed ids are durable across save versions and do not overlap closet ids. */
export const HOBBY_SETS = [
  { id: "craft-collection", label: "Craft collection", reward: 80 },
  { id: "recipe-collection", label: "Recipe collection", reward: 80 },
  { id: "record-collection", label: "Record collection", reward: 100 },
  { id: "antique-collection", label: "Antique collection", reward: 60 },
] as const;

type HobbyState = RestorationProjects & {
  crafts: CraftSave;
  cooking: CookingSave;
  records: readonly RecordId[];
};

/** A crafted item may have been sold. The journal still proves discovery. */
export function hobbySetProgress(
  state: HobbyState,
  id: (typeof HOBBY_SETS)[number]["id"],
) {
  let records: boolean[];
  switch (id) {
    case "craft-collection":
      records = CRAFT_IDS.map(
        (craft) => (state.crafts.records[craft]?.crafted ?? 0) > 0,
      );
      break;
    case "recipe-collection":
      records = RECIPE_IDS.map(
        (recipe) => (state.cooking.records[recipe]?.completed ?? 0) > 0,
      );
      break;
    case "record-collection":
      records = RECORD_IDS.map((record) => state.records.includes(record));
      break;
    case "antique-collection":
      records = RESTORATION_IDS.map(
        (project) =>
          state[RESTORATION_PROJECTS[project].key]?.stage === "finished",
      );
      break;
  }
  const owned = records.filter(Boolean).length;
  return { owned, total: records.length, complete: owned === records.length };
}

/** Guests claim these new personal goals through their local save. Account
 * currency settlement will use authoritative ownership rather than this path. */
export function claimHobbySet(
  save: HobbyState & { coins: number; sets: readonly string[] },
  id: string,
): ClaimResult {
  const set = HOBBY_SETS.find((entry) => entry.id === id);
  if (!set) return { ok: false, reason: "unknown" };
  if (save.sets.includes(id)) return { ok: false, reason: "claimed" };
  if (!hobbySetProgress(save, set.id).complete)
    return { ok: false, reason: "incomplete" };
  return {
    ok: true,
    coins: earn(save.coins, set.reward),
    sets: [...save.sets, id],
  };
}

/** Merge only the new guest goal receipts during local tab adoption.
 * The incoming journal must prove the claim and the base wallet receives
 * each missing reward once, even when both tabs claimed the same goal. */
export function mergeHobbySetClaims<
  T extends HobbyState & { coins: number; sets: string[] },
>(base: T, incoming: T): T {
  let merged = base;
  for (const set of HOBBY_SETS) {
    if (
      !incoming.sets.includes(set.id) ||
      merged.sets.includes(set.id) ||
      !hobbySetProgress(incoming, set.id).complete
    )
      continue;
    merged = {
      ...merged,
      coins: earn(merged.coins, set.reward),
      sets: [...merged.sets, set.id],
    };
  }
  return merged;
}

/** One page of the sticker book: a game and your best grade there, if any. */
export type Sticker = {
  game: PrizeGame;
  label: string;
  grade: PayGrade | null;
};

/** A sticker per game, graded on your personal best. */
export function stickers(bests: Bests): Sticker[] {
  return PRIZE_GAMES.map((game) => {
    const best = bests[game];
    return {
      game,
      label: PRIZE_TABLES[game].label,
      grade: best === undefined ? null : gradeFor(game, best),
    };
  });
}

/** Stored visited places: known album places only, each once. */
export function cleanVisited(value: unknown): RoomId[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<RoomId>();
  const out: RoomId[] = [];
  for (const v of value) {
    if (isRoomId(v) && ALBUM_PLACES.includes(v) && !seen.has(v)) {
      seen.add(v);
      out.push(v);
      if (out.length >= ALBUM_PLACES.length) break;
    }
  }
  return out;
}

/** Stored claimed sets: known set ids only, each once. */
export function cleanSets(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of value) {
    if (
      typeof v === "string" &&
      (CLOSET_SETS.some((s) => s.id === v) ||
        HOBBY_SETS.some((s) => s.id === v)) &&
      !seen.has(v)
    ) {
      seen.add(v);
      out.push(v);
      if (out.length >= CLOSET_SETS.length + HOBBY_SETS.length) break;
    }
  }
  return out;
}
