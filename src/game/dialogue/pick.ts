// Picks an NPC line for a role and situation: falls back to tapped, then idle,
// when a situation has no lines; filters by venue, neighborhood and time;
// avoids the last few lines said; fills {name}-style placeholders. Pure and
// deterministic given the rng. The line banks (~200 KB) are a separate chunk:
// loadDialogue() fetches them, and until then every NPC says "...".

import { activeTier, type ContentTier } from "../core/age.ts";
import {
  PLACEHOLDER_IDS,
  type DialogueContext,
  type DialogueRole,
  type DialogueSituation,
  type Line,
  type LineConditions,
  type LineEntry,
  type PlaceholderId,
  type RoleBank,
} from "./types.ts";
import { isOneOf } from "../core/typed.ts";

/**
 * How many recently said line keys pickLine remembers, and so avoids repeating.
 */
export const RECENT_WINDOW = 6;

// A missing situation falls back to these, in order.
const FALLBACK_SITUATIONS = [
  "tapped",
  "idle",
] as const satisfies readonly DialogueSituation[];

// A role with no lines for a warmer greeting says its colder one instead.
const COLDER_GREETING: Partial<Record<DialogueSituation, DialogueSituation>> = {
  "greeting-returning": "greeting-regular",
  "greeting-regular": "greeting-first",
};

// Neutral words that still read naturally in any placeholder slot.
const PLACEHOLDER_FALLBACKS: Record<PlaceholderId, string> = {
  name: "friend",
  item: "fit",
  place: "the place",
  drink: "drink",
  theme: "the theme",
};

/** A random source returning numbers in [0, 1), like Math.random. */
export type Rng = () => number;

// Keys of recently used lines, oldest first. Pass the returned list back in.
export type RecentLines = readonly string[];

// Every role's lines once loadDialogue() has fetched them.
// Null until the chunk arrives; pickLine then answers "...".
let banks: Record<DialogueRole, RoleBank> | null = null;
// The in-flight or finished fetch, so concurrent callers share one import.
let loading: Promise<void> | null = null;

// The shape of the lazily imported ./index.ts module.
type Banks = { LINE_BANKS: Record<DialogueRole, RoleBank> };

/**
 * Fetches the NPC line banks (a separate chunk); safe to call repeatedly. A
 * failed fetch is not cached, so the next call tries again. `load` swaps the
 * fetch, for tests.
 */
export function loadDialogue(
  load: () => Promise<Banks> = () => import("./index.ts"),
): Promise<void> {
  loading ??= load().then(
    ({ LINE_BANKS }) => {
      banks = LINE_BANKS;
    },
    (error: unknown) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

/**
 * Inputs to pickLine. `bank` overrides the role's bank from LINE_BANKS (for
 * tests); `recent` is the list returned by the previous pick.
 */
export type PickArgs = {
  role: DialogueRole;
  situation: DialogueSituation;
  /** Optional situations tried after `situation` (and colder greetings) before `tapped`/`idle`. */
  fallback?: readonly DialogueSituation[] | undefined;
  context?: DialogueContext;
  rng: Rng;
  recent?: RecentLines;
  bank?: RoleBank;
  /** Defaults to the client's active tier. */
  tier?: ContentTier;
};

/** The filled-in line and the updated recent list to pass to the next pick. */
export type PickResult = {
  text: string;
  recent: RecentLines;
};

// Small seeded generator (mulberry32) so tests and replays are deterministic.
export function seededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks a weighted random line nobody heard recently, or the one heard longest
 * ago when all were; returns "..." when the role has no eligible line at all.
 * Never mutates `recent`.
 */
export function pickLine({
  role,
  situation,
  fallback = [],
  context = {},
  rng,
  recent = [],
  bank = banks?.[role],
  tier = activeTier(),
}: PickArgs): PickResult {
  if (!bank) return { text: "...", recent };
  const lines = eligibleLines(bank, situation, fallback, context, tier);
  if (lines.length === 0) return { text: "...", recent };

  const key = (line: Line) => `${role}:${line.text}`;
  const fresh = lines.filter((line) => !recent.includes(key(line)));
  // When everything was used recently, take the one used longest ago.
  const chosen =
    fresh.length > 0
      ? weightedPick(fresh, rng)
      : lines.reduce((oldest, line) =>
          recent.lastIndexOf(key(line)) < recent.lastIndexOf(key(oldest))
            ? line
            : oldest,
        );

  const text = fillPlaceholders(chosen.text, context);
  return { text, recent: [...recent, key(chosen)].slice(-RECENT_WINDOW) };
}

// Replaces {name}, {item}, {place}, {drink} and {theme}. Unknown tokens vanish, so no raw brace shows.
export function fillPlaceholders(
  text: string,
  context: DialogueContext,
): string {
  return text.replace(/\{(\w+)\}/g, (_, id: string) => {
    if (!isPlaceholderId(id)) return "";
    const value = context[id]?.replace(/[{}]/g, "").trim();
    return value ? value : PLACEHOLDER_FALLBACKS[id];
  });
}

// The first non-empty list of lines whose conditions match, trying the asked
// situation, its colder greetings, any caller fallback, then tapped and idle.
function eligibleLines(
  bank: RoleBank,
  situation: DialogueSituation,
  fallback: readonly DialogueSituation[],
  context: DialogueContext,
  tier: ContentTier,
): Line[] {
  const greetings: DialogueSituation[] = [];
  for (let id = COLDER_GREETING[situation]; id; id = COLDER_GREETING[id])
    greetings.push(id);
  for (const id of [
    situation,
    ...greetings,
    ...fallback,
    ...FALLBACK_SITUATIONS,
  ]) {
    const lines = (bank[id] ?? [])
      .map(normalize)
      .filter((line) => matches(line.when, context, tier));
    if (lines.length > 0) return lines;
  }
  return [];
}

// Lifts a bare string to the object form.
function normalize(entry: LineEntry): Line {
  return typeof entry === "string" ? { text: entry } : entry;
}

// True when every condition a line sets matches the context and tier.
function matches(
  when: LineConditions | undefined,
  context: DialogueContext,
  tier: ContentTier,
): boolean {
  if (!when) return true;
  return (
    (when.tier === undefined || when.tier === tier) &&
    allowed(when.neighborhood, context.neighborhood) &&
    allowed(when.venue, context.venue) &&
    allowed(when.time, context.time)
  );
}

// One condition: unset always passes; set but with no context value fails.
function allowed<T extends string>(
  want: T | readonly T[] | undefined,
  have: T | undefined,
): boolean {
  if (want === undefined) return true;
  if (have === undefined) return false;
  return typeof want === "string" ? want === have : want.includes(have);
}

// Roulette-wheel pick by weight; bad weights count as 1. The last-line return
// only guards floating-point drift when roll lands on the total.
function weightedPick(lines: readonly Line[], rng: Rng): Line {
  const weight = (line: Line) =>
    line.weight !== undefined && Number.isFinite(line.weight) && line.weight > 0
      ? line.weight
      : 1;
  const total = lines.reduce((sum, line) => sum + weight(line), 0);
  let roll = rng() * total;
  for (const line of lines) {
    roll -= weight(line);
    if (roll < 0) return line;
  }
  return lines[lines.length - 1];
}

// Type guard for the known placeholder ids.
function isPlaceholderId(id: string): id is PlaceholderId {
  return isOneOf(PLACEHOLDER_IDS, id);
}
