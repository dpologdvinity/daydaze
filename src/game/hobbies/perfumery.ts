// Perfumery: blend garden botanicals into signature fragrances at the Blowout
// Bar. A blend is three notes (top, heart, base) plus a balance; eight hidden
// recipes are found by trying the right botanical in each slot. Brewing a known
// recipe spends one of each note from the garden's produce, collects a bottle
// (original color and preset name) and raises mastery; a fragrance can be worn
// as a cosmetic profile choice and shown to a themed commission. Pure: the
// journal is saved with the player (`SaveV1.perfumery`), cleaned on load by
// cleanPerfumery, merged across tabs by mergePerfumerySave, and its XP is paid by
// the shared hobby milestone ledger (progression/hobbyMilestones.ts), never
// from stored amounts. No free text is ever accepted: every label is built
// from the preset word lists below, so nothing unsafe can be saved or shown.
import { isRecord, isOneOf, typedKeys } from "../core/typed.ts";
import {
  isGardenCropId,
  type GardenCropId,
  type GardenSave,
} from "../venues/outdoors/garden.ts";

/** The three slots of a blend, in order. */
export const NOTE_SLOTS = ["top", "heart", "base"] as const;
/** How the three notes are weighted: bright top, even, or deep base. */
export const BALANCES = ["light", "even", "deep"] as const;
/** One balance preset. */
export type Balance = (typeof BALANCES)[number];

/** What each garden crop smells like, shown in the blending panel. */
export const NOTE_FAMILY: Record<GardenCropId, string> = {
  rose: "rose petal",
  daisy: "powdery daisy",
  sunflower: "warm sunflower seed",
  herb: "green basil",
  strawberry: "ripe strawberry",
  tomato: "tomato vine",
  pepper: "crisp pepper leaf",
};

/** The commission themes a recipe can satisfy. */
export const THEMES = ["floral", "fresh", "warm", "sweet"] as const;
/** One commission theme. */
export type Theme = (typeof THEMES)[number];

/** The bottle silhouettes, one per recipe (drawn by the panel). */
export const BOTTLE_SHAPES = [
  "round",
  "tall",
  "square",
  "teardrop",
  "flask",
  "hex",
  "slim",
  "urn",
] as const;
/** One bottle silhouette. */
export type BottleShape = (typeof BOTTLE_SHAPES)[number];

/** The bottle colors a player can choose (original names, no brands). */
export const BOTTLE_COLORS = [
  { id: "rose-quartz", label: "Rose quartz", hex: "#f4b6c8" },
  { id: "sea-glass", label: "Sea glass", hex: "#8fd3c0" },
  { id: "amber-honey", label: "Amber honey", hex: "#e8a33d" },
  { id: "lilac-dusk", label: "Lilac dusk", hex: "#b79be0" },
  { id: "midnight-ink", label: "Midnight ink", hex: "#2f3a6b" },
  { id: "peach-fizz", label: "Peach fizz", hex: "#ffb38a" },
  { id: "moss-green", label: "Moss green", hex: "#6f9b5c" },
  { id: "clear-glass", label: "Clear glass", hex: "#dcecf2" },
] as const;

/** Safe preset words for a bottle's name: one of each makes "Velvet Hour". */
export const NAME_FIRST = [
  "Velvet",
  "Golden",
  "Quiet",
  "Wild",
  "Soft",
  "Bright",
  "Moonlit",
  "Sunday",
] as const;
/** The second word of a bottle's name. */
export const NAME_SECOND = [
  "Hour",
  "Bloom",
  "Morning",
  "Letter",
  "Garden",
  "Secret",
  "Promise",
  "Parade",
] as const;

/** A recipe: its slot notes, ideal balance, themes, bottle silhouette and the
 * line shown once it is discovered. */
type Recipe = {
  name: string;
  notes: readonly [GardenCropId, GardenCropId, GardenCropId];
  balance: Balance;
  themes: readonly Theme[];
  shape: BottleShape;
  note: string;
};

/** The recipes by id. Saved ids must not change; add rows for new seasons. */
export const RECIPES = {
  dewdrop: {
    name: "Morning Dewdrop",
    notes: ["strawberry", "daisy", "rose"],
    balance: "light",
    themes: ["sweet", "floral"],
    shape: "round",
    note: "Berry sparkle over soft daisy, settling on rose.",
  },
  "garden-gate": {
    name: "Garden Gate",
    notes: ["tomato", "herb", "rose"],
    balance: "even",
    themes: ["fresh", "floral"],
    shape: "tall",
    note: "Crushed vine and basil at the gate, roses beyond.",
  },
  sunroom: {
    name: "Sunroom",
    notes: ["sunflower", "daisy", "herb"],
    balance: "light",
    themes: ["warm", "fresh"],
    shape: "square",
    note: "Warm seeds and daisies drying by a bright window.",
  },
  "ember-rose": {
    name: "Ember Rose",
    notes: ["pepper", "rose", "sunflower"],
    balance: "deep",
    themes: ["warm", "floral"],
    shape: "teardrop",
    note: "A spark of pepper leaf around a glowing rose.",
  },
  "berry-patch": {
    name: "Berry Patch",
    notes: ["strawberry", "herb", "sunflower"],
    balance: "even",
    themes: ["sweet", "fresh"],
    shape: "flask",
    note: "Warm berries picked beside a row of basil.",
  },
  "midnight-vine": {
    name: "Midnight Vine",
    notes: ["tomato", "pepper", "rose"],
    balance: "deep",
    themes: ["warm"],
    shape: "hex",
    note: "Green vine and pepper leaf turning dark and velvety.",
  },
  "picnic-linen": {
    name: "Picnic Linen",
    notes: ["daisy", "strawberry", "herb"],
    balance: "light",
    themes: ["fresh", "sweet"],
    shape: "slim",
    note: "Clean cotton, a strawberry, and a sprig of basil.",
  },
  "harvest-moon": {
    name: "Harvest Moon",
    notes: ["pepper", "sunflower", "herb"],
    balance: "even",
    themes: ["warm", "fresh"],
    shape: "urn",
    note: "Late-summer seeds and leaves under a low moon.",
  },
} as const satisfies Record<string, Recipe>;
/** One of the RECIPES keys. */
export type RecipeId = keyof typeof RECIPES;
/** The recipe ids in a fixed order. */
export const RECIPE_IDS = typedKeys(RECIPES);

/** The themes a recipe satisfies, as a plain list (the recipe table keeps literal tuples). */
export function themesOf(id: RecipeId): readonly Theme[] {
  return RECIPES[id].themes;
}

/** A themed commission from a regular: the theme, and the fewest stars the
 * bottle needs. Handwritten copy; saved ids must not change. */
type Commission = {
  id: string;
  client: string;
  title: string;
  ask: string;
  theme: Theme;
  minStars: 1 | 2 | 3;
};

/** The commissions, easiest first. */
export const COMMISSIONS = [
  {
    id: "garden-wedding",
    client: "Marisol",
    title: "Garden wedding favors",
    ask: "Something floral for my sister's garden wedding. Any bottle you are proud of will do.",
    theme: "floral",
    minStars: 1,
  },
  {
    id: "market-stall",
    client: "Tomas",
    title: "Market stall sample",
    ask: "I need a fresh, clean scent for my flower stall. Make it balanced, please.",
    theme: "fresh",
    minStars: 2,
  },
  {
    id: "velvet-evening",
    client: "Ingrid",
    title: "A velvet evening",
    ask: "Warm and a little mysterious, for the lounge on Friday nights. Well balanced.",
    theme: "warm",
    minStars: 2,
  },
  {
    id: "sweet-shop",
    client: "Bao",
    title: "The sweet shop window",
    ask: "My candy counter wants a scent that smells like a treat. Only a perfect blend will do.",
    theme: "sweet",
    minStars: 3,
  },
] as const satisfies readonly Commission[];

/** Brews at which a recipe reaches mastery level 2 and 3 (signature). */
export const MASTER_BREWS = 6;
/** The most brews counted per recipe; more would only waste produce. */
export const MAX_BREWS = 9;

/** One collected bottle: how often it was brewed, its best balance stars and
 * the player's bottle choices (preset color id and name word indices). */
export type BottleEntry = {
  brews: number;
  stars: 1 | 2 | 3;
  color: string;
  first: number;
  second: number;
};
/** One immutable action ID and its validated recipe and balance. */
export type BrewReceipt = Omit<BottleEntry, "brews" | "stars"> & {
  id: string;
  recipe: RecipeId;
  balance: Balance;
};

/** The saved perfumery: at most 72 receipts, 8 derived bottles and 4 commissions. */
export type PerfumeryJournal = {
  /** Every accepted brew, bounded by the recipe mastery caps. */
  receipts?: BrewReceipt[];
  recipes: Partial<Record<RecipeId, BottleEntry>>;
  equipped: RecipeId | null;
  commissions: string[];
};

/** A blending request; untrusted, so every field is validated. */
export type BrewRequest = {
  notes: readonly string[];
  balance: string;
  color: string;
  first: number;
  second: number;
};

/** Type guard for a recipe id (own keys only). */
export function isRecipeId(value: unknown): value is RecipeId {
  return isOneOf(RECIPE_IDS, value);
}

const isBalance = (value: unknown): value is Balance =>
  isOneOf(BALANCES, value);
const isColorId = (value: unknown): value is string =>
  BOTTLE_COLORS.some((c) => c.id === value);
const isWordIndex = (
  value: unknown,
  list: readonly string[],
): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value < list.length;
const isReceiptId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value);

/** "Velvet Hour": the preset name for two word indices, or null when either is out of range. */
export function bottleName(first: number, second: number): string | null {
  if (!isWordIndex(first, NAME_FIRST) || !isWordIndex(second, NAME_SECOND))
    return null;
  return `${NAME_FIRST[first]} ${NAME_SECOND[second]}`;
}

/** The recipe whose slots exactly match `notes`, or null. */
export function recipeFor(notes: unknown): RecipeId | null {
  if (!Array.isArray(notes) || notes.length !== NOTE_SLOTS.length) return null;
  return (
    RECIPE_IDS.find((id) =>
      RECIPES[id].notes.every((note, slot) => notes[slot] === note),
    ) ?? null
  );
}

/** Stars for a balance: 3 exact, 2 one step off, 1 opposite. */
export function balanceStars(chosen: Balance, ideal: Balance): 1 | 2 | 3 {
  const gap = Math.abs(BALANCES.indexOf(chosen) - BALANCES.indexOf(ideal));
  return gap === 0 ? 3 : gap === 1 ? 2 : 1;
}

/** Mastery level 0-3 for a brew count: 1 on the first brew, 2 at 3, 3 at MASTER_BREWS. */
export function masteryLevel(brews: number): 0 | 1 | 2 | 3 {
  if (brews >= MASTER_BREWS) return 3;
  if (brews >= 3) return 2;
  return brews >= 1 ? 1 : 0;
}

/** The journal line for a recipe: its description once collected, else a hint naming only the top note's family. */
export function hintFor(
  id: RecipeId,
  journal: PerfumeryJournal | undefined,
): string {
  if (journal?.recipes[id]) return RECIPES[id].note;
  return `A ${NOTE_FAMILY[RECIPES[id].notes[0]]} top note opens this one.`;
}

/** How a brew ended: stored, or refused with why. `near` is how many slots of
 * the closest recipe an unknown blend matched; `missing` the crop to grow. */
export type BrewResult<T> =
  | {
      ok: true;
      save: T;
      recipe: RecipeId;
      stars: 1 | 2 | 3;
      discovered: boolean;
      improved: boolean;
    }
  | { ok: false; reason: "invalid" }
  | { ok: false; reason: "unknown"; near: number }
  | { ok: false; reason: "short"; missing: GardenCropId }
  | { ok: false; reason: "mastered" };

/** Reads a request from untrusted input, or null when any field is invalid. */
function readRequest(request: unknown): {
  notes: GardenCropId[];
  balance: Balance;
  entry: Omit<BottleEntry, "brews" | "stars">;
} | null {
  if (!isRecord(request) || !Array.isArray(request.notes)) return null;
  const { notes, balance, color, first, second } = request;
  if (notes.length !== NOTE_SLOTS.length || !isBalance(balance)) return null;
  if (!isColorId(color) || !isWordIndex(first, NAME_FIRST)) return null;
  if (!isWordIndex(second, NAME_SECOND)) return null;
  const clean: GardenCropId[] = [];
  for (const note of notes) {
    if (!isGardenCropId(note)) return null;
    clean.push(note);
  }
  return { notes: clean, balance, entry: { color, first, second } };
}

/** The most slots of any recipe that `notes` matches in place. */
function nearestMatch(notes: readonly GardenCropId[]): number {
  return Math.max(
    ...RECIPE_IDS.map(
      (id) =>
        RECIPES[id].notes.filter((note, slot) => notes[slot] === note).length,
    ),
  );
}

/**
 * Brews a blend from the garden's produce. An unknown blend is only a test
 * sniff (nothing is spent); a known recipe spends one of each slot's crop,
 * collects or improves its bottle (stars only rise) and counts one brew.
 * Returns a new save; the input is never changed.
 */
export function brewFragrance<
  T extends { garden: GardenSave; perfumery?: PerfumeryJournal | undefined },
>(save: T, request: unknown, id: unknown): BrewResult<T> {
  const read = readRequest(request);
  if (!read || !isReceiptId(id)) return { ok: false, reason: "invalid" };
  const recipe = recipeFor(read.notes);
  if (!recipe)
    return { ok: false, reason: "unknown", near: nearestMatch(read.notes) };
  const journal = save.perfumery ?? blank();
  if (journal.receipts?.some((entry) => entry.id === id))
    return { ok: false, reason: "invalid" };
  const before = journal.recipes[recipe];
  if (before && before.brews >= MAX_BREWS)
    return { ok: false, reason: "mastered" };
  const produce = { ...save.garden.produce };
  for (const crop of read.notes) {
    if (produce[crop] < 1) return { ok: false, reason: "short", missing: crop };
    produce[crop] -= 1;
  }
  const stars = balanceStars(read.balance, RECIPES[recipe].balance);
  const best = Math.max(stars, before?.stars ?? 1);
  const entry: BottleEntry = {
    ...read.entry,
    brews: (before?.brews ?? 0) + 1,
    stars: best === 3 ? 3 : best === 2 ? 2 : 1,
  };
  return {
    ok: true,
    save: {
      ...save,
      garden: { ...save.garden, produce },
      perfumery: {
        ...journal,
        receipts: [
          ...(journal.receipts ?? []),
          { id, recipe, balance: read.balance, ...read.entry },
        ],
        recipes: { ...journal.recipes, [recipe]: entry },
      },
    },
    recipe,
    stars,
    discovered: !before,
    improved: !!before && entry.stars > before.stars,
  };
}

/** An empty journal. */
const blank = (): PerfumeryJournal => ({
  recipes: {},
  equipped: null,
  commissions: [],
});

/** Restyles a collected bottle's color and name for free; null when the recipe is not collected or a choice is invalid. */
export function restyleBottle<
  T extends { perfumery?: PerfumeryJournal | undefined },
>(
  save: T,
  id: unknown,
  color: unknown,
  first: unknown,
  second: unknown,
): T | null {
  if (!isRecipeId(id) || !isColorId(color)) return null;
  if (!isWordIndex(first, NAME_FIRST) || !isWordIndex(second, NAME_SECOND))
    return null;
  const journal = save.perfumery;
  const entry = journal?.recipes[id];
  if (!journal || !entry) return null;
  return {
    ...save,
    perfumery: {
      ...journal,
      recipes: { ...journal.recipes, [id]: { ...entry, color, first, second } },
    },
  };
}

/** Wears a collected fragrance (or none with null). Null when the recipe is not collected; the same save when nothing changes. */
export function equipFragrance<
  T extends { perfumery?: PerfumeryJournal | undefined },
>(save: T, id: unknown): T | null {
  if (id === null) {
    if (!save.perfumery || save.perfumery.equipped === null) return save;
    return { ...save, perfumery: { ...save.perfumery, equipped: null } };
  }
  if (!isRecipeId(id) || !save.perfumery?.recipes[id]) return null;
  if (save.perfumery.equipped === id) return save;
  return { ...save, perfumery: { ...save.perfumery, equipped: id } };
}

/** Whether a collected bottle of the commission's theme has enough stars. */
export function commissionReady(
  journal: PerfumeryJournal | undefined,
  id: string,
): boolean {
  const commission = COMMISSIONS.find((c) => c.id === id);
  if (!commission || !journal) return false;
  return RECIPE_IDS.some((recipe) => {
    const entry = journal.recipes[recipe];
    return (
      !!entry &&
      entry.stars >= commission.minStars &&
      themesOf(recipe).includes(commission.theme)
    );
  });
}

/** Hands in a commission once; null when unknown, already done or no bottle qualifies. XP is paid by the hobby ledger. */
export function fulfillCommission<
  T extends { perfumery?: PerfumeryJournal | undefined },
>(save: T, id: unknown): T | null {
  const journal = save.perfumery;
  if (typeof id !== "string" || !journal) return null;
  if (journal.commissions.includes(id) || !commissionReady(journal, id))
    return null;
  return {
    ...save,
    perfumery: { ...journal, commissions: [...journal.commissions, id] },
  };
}

/** Reads an immutable brew receipt; counts and stars are derived from its recipe and balance. */
function cleanReceipt(value: unknown): BrewReceipt | null {
  if (!isRecord(value) || !isReceiptId(value.id) || !isRecipeId(value.recipe))
    return null;
  const read = readRequest({ ...value, notes: RECIPES[value.recipe].notes });
  return read
    ? {
        id: value.id,
        recipe: value.recipe,
        balance: read.balance,
        ...read.entry,
      }
    : null;
}

/** Keep valid appearance and commission choices for bottles actually collected. */
function applyIntent(
  journal: PerfumeryJournal,
  source: Record<string, unknown>,
): PerfumeryJournal {
  const entries = isRecord(source.recipes) ? source.recipes : {};
  const recipes = { ...journal.recipes };
  for (const id of RECIPE_IDS) {
    const entry = recipes[id];
    const style = entries[id];
    if (!entry || !isRecord(style)) continue;
    const { color, first, second } = style;
    if (
      isColorId(color) &&
      isWordIndex(first, NAME_FIRST) &&
      isWordIndex(second, NAME_SECOND)
    )
      recipes[id] = { ...entry, color, first, second };
  }
  const equipped =
    source.equipped === null
      ? null
      : isRecipeId(source.equipped) && recipes[source.equipped]
        ? source.equipped
        : journal.equipped;
  const merged = { ...journal, recipes, equipped };
  const claimed = Array.isArray(source.commissions) ? source.commissions : [];
  const commissions = COMMISSIONS.map((c) => c.id).filter(
    (id) =>
      (journal.commissions.includes(id) || claimed.includes(id)) &&
      commissionReady(merged, id),
  );
  return { ...merged, commissions };
}

/** Validate the bounded ledger, reconstructing mastery from its distinct receipts. */
export function cleanPerfumery(value: unknown): PerfumeryJournal | undefined {
  if (!isRecord(value)) return undefined;
  const journal = blank();
  const receipts: BrewReceipt[] = [];
  const seen = new Set<string>();
  if (Array.isArray(value.receipts)) {
    // Eight recipes have at most nine brews each, so the entire ledger fits.
    for (const raw of value.receipts.slice(0, RECIPE_IDS.length * MAX_BREWS)) {
      const receipt = cleanReceipt(raw);
      if (!receipt || seen.has(receipt.id)) continue;
      const prior = journal.recipes[receipt.recipe];
      if (prior && prior.brews >= MAX_BREWS) continue;
      const { color, first, second, balance, recipe } = receipt;
      const stars = balanceStars(balance, RECIPES[recipe].balance);
      journal.recipes[recipe] = {
        color,
        first,
        second,
        brews: (prior?.brews ?? 0) + 1,
        stars: prior && prior.stars > stars ? prior.stars : stars,
      };
      seen.add(receipt.id);
      receipts.push(receipt);
    }
  }
  return applyIntent(
    { ...journal, ...(receipts.length ? { receipts } : {}) },
    value,
  );
}

/** Replay unseen receipts against the base's actual inventory. A refused brew
 * never changes the journal or stock. `handled` skips receipts already sent
 * in an upload when replaying later edits over an account response. */
export function mergePerfumerySave<
  T extends { garden: GardenSave; perfumery?: PerfumeryJournal | undefined },
>(
  base: T,
  incoming?: PerfumeryJournal,
  handled: ReadonlySet<string> = new Set(),
): T {
  if (!incoming) return base;
  let result = base;
  for (const receipt of incoming.receipts ?? []) {
    if (handled.has(receipt.id)) continue;
    const brewed = brewFragrance(
      result,
      { ...receipt, notes: RECIPES[receipt.recipe].notes },
      receipt.id,
    );
    if (brewed.ok) result = brewed.save;
  }
  if (!result.perfumery) return result;
  const journal = applyIntent(result.perfumery, incoming);
  return JSON.stringify(journal) === JSON.stringify(result.perfumery)
    ? result
    : { ...result, perfumery: journal };
}

/** Compare ledgers by immutable brew ID. */
export function missingPerfumeryRuns(
  source?: PerfumeryJournal,
  target?: PerfumeryJournal,
): boolean {
  const ids = new Set(target?.receipts?.map((entry) => entry.id));
  return source?.receipts?.some((entry) => !ids.has(entry.id)) ?? false;
}

/** Undo only local debits for recipes absent from the comparison baseline,
 * so later edits can be replayed against confirmed garden stock. */
export function refundPerfumeryRuns<
  T extends { garden: GardenSave; perfumery?: PerfumeryJournal | undefined },
>(save: T, before?: PerfumeryJournal): T {
  const ids = new Set(before?.receipts?.map((entry) => entry.id));
  const novel = save.perfumery?.receipts?.filter((entry) => !ids.has(entry.id));
  if (!novel?.length) return save;
  const produce = { ...save.garden.produce };
  for (const receipt of novel)
    for (const crop of RECIPES[receipt.recipe].notes) produce[crop] += 1;
  return { ...save, garden: { ...save.garden, produce } };
}
