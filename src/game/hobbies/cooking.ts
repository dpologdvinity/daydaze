// Home cooking consumes harvested farm and garden groceries only after a
// complete recipe attempt. The permanent recipe journal tracks mastery.
// A recipe is a run of timed steps (wash, chop, ...); each right step scores
// 25, so a perfect run scores 100. Every finished run leaves a receipt (its id,
// score and the exact produce it used) so merging two copies of a save, or
// replaying a run after a failed save, spends the pantry only once. Pure.
import {
  MAX_MERGED_HISTORY,
  trimHistory,
  historyCheckpoint,
  expiredReceipt,
  confirmHistory,
  type HobbyReceipt,
} from "../progression/hobbyHistory.ts";
import {
  isCropId,
  type CropId,
  type FarmSave,
} from "../venues/outdoors/farm.ts";
import {
  isGardenCropId,
  type GardenCropId,
  type GardenSave,
} from "../venues/outdoors/garden.ts";
import {
  cleanCakeDesign,
  isCakeRecipeId,
  type CakeDesign,
  type CakeRecipeId,
} from "./cakeDesign.ts";
import { isRecord, typedKeys } from "../core/typed.ts";

/** The produce a recipe can call for: the farm's groceries and the garden's produce. */
export type Ingredient =
  "carrot" | "tomato" | "corn" | "wheat" | "strawberry" | "pepper" | "herb";
/** The kitchen actions a recipe's steps are made of. */
export const COOK_ACTIONS = ["wash", "chop", "mix", "heat", "plate"] as const;
export type CookAction = (typeof COOK_ACTIONS)[number];
/** Button labels of the actions. */
export const COOK_LABEL: Record<CookAction, string> = {
  wash: "Wash",
  chop: "Chop",
  mix: "Mix",
  heat: "Cook",
  plate: "Plate",
};

/** A recipe: its title, the produce it uses up and its steps in order. */
type Recipe = {
  title: string;
  ingredients: Partial<Record<Ingredient, number>>;
  steps: readonly CookAction[];
};

/** Every recipe by id; `practice` needs no ingredients. */
const HOME_RECIPES = {
  practice: {
    title: "Practice toast",
    ingredients: {},
    steps: ["wash", "mix", "heat", "plate"],
  },
  "tomato-salad": {
    title: "Heirloom tomato salad",
    ingredients: { tomato: 2, herb: 1 },
    steps: ["wash", "chop", "mix", "plate"],
  },
  "carrot-soup": {
    title: "Carrot and corn soup",
    ingredients: { carrot: 1, corn: 1, herb: 1 },
    steps: ["wash", "chop", "heat", "plate"],
  },
  "pepper-flatbread": {
    title: "Pepper flatbread",
    ingredients: { wheat: 2, pepper: 1, tomato: 1 },
    steps: ["chop", "mix", "heat", "plate"],
  },
  "strawberry-tart": {
    title: "Strawberry tart",
    ingredients: { strawberry: 2, wheat: 1 },
    steps: ["wash", "mix", "heat", "plate"],
  },
  "roast-vegetables": {
    title: "Roasted vegetables",
    ingredients: { carrot: 2, corn: 1, pepper: 1 },
    steps: ["wash", "chop", "heat", "plate"],
  },
  "garden-salsa": {
    title: "Garden salsa",
    ingredients: { tomato: 1, pepper: 1, herb: 2 },
    steps: ["wash", "chop", "mix", "plate"],
  },
} as const satisfies Record<string, Recipe>;

/** The licensed plated models belong to the original apartment menu. Cakes
 * have their own decorating canvas in Purple Pandesal Bakery. */
export type HomeRecipeId = keyof typeof HOME_RECIPES;
export const HOME_RECIPE_IDS = typedKeys(HOME_RECIPES);

const BAKERY_RECIPES = {
  "cake-berry": {
    title: "Strawberry celebration cake",
    ingredients: { strawberry: 2 },
    steps: ["mix", "heat", "mix", "plate"],
  },
  "cake-carrot": {
    title: "Carrot spice layer cake",
    ingredients: { carrot: 2, wheat: 1 },
    steps: ["mix", "heat", "mix", "plate"],
  },
  "cake-golden": {
    title: "Golden sponge cake",
    ingredients: { corn: 1, wheat: 1 },
    steps: ["mix", "heat", "mix", "plate"],
  },
} as const satisfies Record<CakeRecipeId, Recipe>;
export const RECIPES = { ...HOME_RECIPES, ...BAKERY_RECIPES };
export type RecipeId = keyof typeof RECIPES;
/** The recipe ids, in catalog order. */
export const RECIPE_IDS = typedKeys(RECIPES);

/** Times a recipe was completed (up to 10,000) and its best score. */
type RecipeRecord = { completed: number; best: number };
/** The produce one run actually used, per source: [crop id, amount] pairs. */
type RecipeMaterials = {
  farm: [CropId, number][];
  garden: [GardenCropId, number][];
};
/** A history receipt for one finished run. */
type CompletedRecipe = HobbyReceipt & {
  recipe: RecipeId;
  score: number;
  materials?: RecipeMaterials;
  design?: CakeDesign;
};
/** The player's cooking journal. */
export type CookingSave = {
  /** Mastery per recipe; missing means never cooked. */
  records: Partial<Record<RecipeId, RecipeRecord>>;
  /** Total completed runs across recipes; the next run's expected `sequence`. */
  sequence: number;
  last: {
    id: string;
    recipe: RecipeId;
    score: number;
    design?: CakeDesign;
  } | null;
  /** Recent receipts (trimmed), used to recognize a run already counted. */
  history?: CompletedRecipe[];
};
/** A journal with no recipes cooked. Shared; never mutate it. */
export const EMPTY_COOKING: CookingSave = {
  records: {},
  sequence: 0,
  last: null,
};

/** A run score: 0..100 in steps of 25 (four right steps of 25 each). */
const validScore = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 100 &&
  value % 25 === 0;
/** A run id: 1-64 letters, digits or dashes. */
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
/** Type guard: a known recipe id (own keys only). */
function isRecipeId(value: unknown): value is RecipeId {
  return typeof value === "string" && Object.hasOwn(RECIPES, value);
}

/**
 * A journal from untrusted data: only known recipes with valid counts and
 * scores, `sequence` recomputed as the sum of completions, and history entries
 * kept only when they fit those records (valid id, score, recipe, a sequence
 * within the total, unique ids, materials matching the recipe).
 */
export function cleanCooking(value: unknown): CookingSave {
  if (!isRecord(value)) return EMPTY_COOKING;
  const records: CookingSave["records"] = {};
  const incoming = isRecord(value.records) ? value.records : {};
  let sequence = 0;
  for (const id of RECIPE_IDS) {
    const entry = incoming[id];
    if (
      !isRecord(entry) ||
      !validScore(entry.best) ||
      typeof entry.completed !== "number" ||
      !Number.isSafeInteger(entry.completed) ||
      entry.completed < 1 ||
      entry.completed > 10_000
    )
      continue;
    records[id] = { completed: entry.completed, best: entry.best };
    sequence += entry.completed;
  }
  const last = value.last;
  const history: CompletedRecipe[] = [];
  if (Array.isArray(value.history))
    for (const entry of value.history.slice(-MAX_MERGED_HISTORY)) {
      if (
        !isRecord(entry) ||
        !validId(entry.id) ||
        !isRecipeId(entry.recipe) ||
        !records[entry.recipe] ||
        !validScore(entry.score) ||
        typeof entry.sequence !== "number" ||
        !Number.isSafeInteger(entry.sequence) ||
        entry.sequence < 1 ||
        entry.sequence > sequence ||
        history.some((prior) => prior.id === entry.id)
      )
        continue;
      const materials = cleanRecipeMaterials(entry.materials, entry.recipe);
      const design = isCakeRecipeId(entry.recipe)
        ? cleanCakeDesign(entry.design)
        : undefined;
      if (isCakeRecipeId(entry.recipe) && !design) continue;
      history.push({
        id: entry.id,
        recipe: entry.recipe,
        score: entry.score,
        sequence: entry.sequence,
        ...(entry.confirmed === true ? { confirmed: true } : {}),
        ...(entry.accountPending === true ? { accountPending: true } : {}),
        ...(materials ? { materials } : {}),
        ...(design ? { design } : {}),
      });
    }
  const lastDesign =
    isRecord(last) && isCakeRecipeId(last.recipe)
      ? cleanCakeDesign(last.design)
      : undefined;
  return {
    records,
    sequence,
    ...(history.length ? { history } : {}),
    last:
      isRecord(last) &&
      validId(last.id) &&
      isRecipeId(last.recipe) &&
      !!records[last.recipe] &&
      validScore(last.score)
        ? {
            id: last.id,
            recipe: last.recipe,
            score: last.score,
            ...(lastDesign ? { design: lastDesign } : {}),
          }
        : null,
  };
}

/** A [crop id, amount] list (amounts 1..3, no repeats), or null if any entry is bad. */
function cleanCosts<T extends string>(
  value: unknown,
  isId: (value: unknown) => value is T,
): [T, number][] | null {
  if (!Array.isArray(value)) return null;
  const result: [T, number][] = [];
  for (const entry of value) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      !isId(entry[0]) ||
      typeof entry[1] !== "number" ||
      !Number.isSafeInteger(entry[1]) ||
      entry[1] <= 0 ||
      entry[1] > 3 ||
      result.some(([id]) => id === entry[0])
    )
      return null;
    result.push([entry[0], entry[1]]);
  }
  return result;
}
/**
 * The materials of a receipt, only if the farm and garden amounts together add
 * up exactly to the recipe's ingredients; else undefined.
 */
function cleanRecipeMaterials(
  value: unknown,
  recipe: RecipeId,
): RecipeMaterials | undefined {
  if (!isRecord(value)) return undefined;
  const farm = cleanCosts(value.farm, isCropId);
  const garden = cleanCosts(value.garden, isGardenCropId);
  if (!farm || !garden) return undefined;
  const expected = new Map<CropId | GardenCropId, number>(
    recipeIngredients(recipe),
  );
  for (const [ingredient, amount] of [...farm, ...garden]) {
    const left = (expected.get(ingredient) ?? 0) - amount;
    if (left < 0) return undefined;
    expected.set(ingredient, left);
  }
  return [...expected.values()].every((left) => left === 0)
    ? { farm, garden }
    : undefined;
}

/** The slice of a save holding the groceries and produce. */
type Pantry = { farm: FarmSave; garden: GardenSave };
/** How many of an ingredient the pantry holds (farm groceries plus garden produce). */
export function pantryCount(save: Pantry, ingredient: Ingredient): number {
  return (
    (isCropId(ingredient) ? save.farm.groceries[ingredient] : 0) +
    (isGardenCropId(ingredient) ? save.garden.produce[ingredient] : 0)
  );
}
/** A recipe's ingredients as [ingredient, amount] pairs. */
export function recipeIngredients(
  recipe: RecipeId,
): readonly [Ingredient, number][] {
  const ingredients: Recipe["ingredients"] = RECIPES[recipe].ingredients;
  const list: [Ingredient, number][] = [];
  for (const ingredient of typedKeys(ingredients)) {
    const amount = ingredients[ingredient];
    if (amount !== undefined) list.push([ingredient, amount]);
  }
  return list;
}
/** Whether the pantry has every ingredient of the recipe. */
export function canCook(save: Pantry, recipe: RecipeId): boolean {
  return recipeIngredients(recipe).every(
    ([ingredient, count]) => pantryCount(save, ingredient) >= count,
  );
}

/** A recipe attempt in progress. */
export type CookingRun = {
  /** Stable id for this attempt, so a retry or a merge counts it once. */
  id: string;
  /** Set when the run was done before the account confirmed it. */
  accountPending?: true;
  confirmed?: true;
  recipe: RecipeId;
  /** Cake-only bounded decoration data for the completed receipt. */
  design?: CakeDesign;
  /** The journal's `sequence` when the run began; stale runs are refused. */
  sequence: number;
  /** Index of the next step to answer. */
  step: number;
  /** Points so far (25 per right step). */
  score: number;
};

/** Starts a run of `recipe` (the id defaults to the journal's sequence number). */
export function beginRecipe(
  cooking: CookingSave,
  recipe: RecipeId,
  id = String(cooking.sequence),
): CookingRun {
  return { id, recipe, sequence: cooking.sequence, step: 0, score: 0 };
}
/** Answers the next step; a right action scores 25. Does nothing once all steps are answered. */
export function answerRecipe(run: CookingRun, action: CookAction): CookingRun {
  const expected = RECIPES[run.recipe].steps[run.step];
  if (!expected) return run;
  return {
    ...run,
    step: run.step + 1,
    score: run.score + (expected === action ? 25 : 0),
  };
}

/**
 * Completes a run: spends the ingredients (farm groceries first, the rest from
 * garden produce), records the score and adds a receipt that holds the exact
 * materials used. Incomplete, stale (wrong `sequence`), already-counted,
 * invalid or unaffordable runs return `save` unchanged and spend nothing.
 */
export function finishRecipe<T extends Pantry & { cooking: CookingSave }>(
  save: T,
  run: CookingRun,
): T {
  const design = isCakeRecipeId(run.recipe)
    ? cleanCakeDesign(run.design)
    : undefined;
  if (isCakeRecipeId(run.recipe) && !design) return save;
  if (
    run.sequence !== save.cooking.sequence ||
    save.cooking.history?.some((entry) => entry.id === run.id) ||
    run.step !== RECIPES[run.recipe].steps.length ||
    !validScore(run.score) ||
    !validId(run.id) ||
    !canCook(save, run.recipe)
  )
    return save;
  const before = save.cooking.records[run.recipe];
  const completed = before?.completed ?? 0;
  if (completed >= 10_000) return save;
  const ingredients = recipeIngredients(run.recipe);
  const groceries = { ...save.farm.groceries };
  const produce = { ...save.garden.produce };
  const materials: RecipeMaterials = { farm: [], garden: [] };
  for (const [ingredient, amount] of ingredients) {
    let left = amount;
    if (isCropId(ingredient)) {
      const used = Math.min(left, groceries[ingredient]);
      groceries[ingredient] -= used;
      if (used > 0) materials.farm.push([ingredient, used]);
      left -= used;
    }
    if (isGardenCropId(ingredient) && left > 0) {
      produce[ingredient] -= left;
      materials.garden.push([ingredient, left]);
    }
  }
  return {
    ...save,
    farm: ingredients.length ? { ...save.farm, groceries } : save.farm,
    garden: ingredients.length ? { ...save.garden, produce } : save.garden,
    cooking: {
      records: {
        ...save.cooking.records,
        [run.recipe]: {
          completed: completed + 1,
          best: Math.max(run.score, before?.best ?? 0),
        },
      },
      sequence: save.cooking.sequence + 1,
      last: {
        id: run.id,
        recipe: run.recipe,
        score: run.score,
        ...(design ? { design } : {}),
      },
      history: trimHistory([
        ...(save.cooking.history ?? []),
        {
          id: run.id,
          recipe: run.recipe,
          score: run.score,
          sequence: save.cooking.sequence + 1,
          ...(ingredients.length ? { materials } : {}),
          ...(design ? { design } : {}),
          ...(run.accountPending ? { accountPending: true as const } : {}),
          ...(run.confirmed ? { confirmed: true as const } : {}),
        },
      ]),
    },
  };
}

/**
 * Completed recipes and quality records remain when another snapshot wins the
 * ordinary pantry save. Each recipe contributes its highest known count and
 * best score; `sequence` grows by the extra completions. Returns `base` itself
 * when nothing is higher.
 */
export function mergeCookingRecords(
  base: CookingSave,
  incoming: CookingSave,
): CookingSave {
  let records = base.records;
  let sequence = base.sequence;
  for (const id of RECIPE_IDS) {
    const previous = records[id];
    const other = incoming.records[id];
    if (!other) continue;
    const completed = Math.max(previous?.completed ?? 0, other.completed);
    const best = Math.max(previous?.best ?? 0, other.best);
    if (previous?.completed === completed && previous.best === best) continue;
    records = { ...records, [id]: { completed, best } };
    sequence += completed - (previous?.completed ?? 0);
  }
  return records === base.records ? base : { ...base, records, sequence };
}

/** Recover an independently completed recipe by consuming its ingredients on
 * the current pantry. Already incorporated operations may never spend twice.
 * Old saves without operation IDs retain their earlier journal records. */
export function mergeCookingSave<T extends Pantry & { cooking: CookingSave }>(
  base: T,
  incoming: CookingSave,
  known?: (id: string) => boolean,
): T {
  if (!incoming.history?.length) {
    const cooking = mergeCookingRecords(base.cooking, incoming);
    return cooking === base.cooking ? base : { ...base, cooking };
  }
  let merged = base;
  const oldest = historyCheckpoint(base.cooking.sequence, base.cooking.history);
  for (const entry of incoming.history) {
    if (
      (known ? known(entry.id) : expiredReceipt(entry, oldest)) ||
      merged.cooking.history?.some((done) => done.id === entry.id)
    )
      continue;
    merged = finishRecipe(merged, {
      id: entry.id,
      recipe: entry.recipe,
      score: entry.score,
      ...(entry.design ? { design: entry.design } : {}),
      ...(entry.accountPending ? { accountPending: true } : {}),
      ...(entry.confirmed ? { confirmed: true } : {}),
      sequence: merged.cooking.sequence,
      step: RECIPES[entry.recipe].steps.length,
    });
  }
  const history = confirmHistory(merged.cooking.history, incoming.history);
  return history === merged.cooking.history
    ? merged
    : { ...merged, cooking: { ...merged.cooking, history } };
}

/**
 * Whether the meal for run `id` is ready to serve. Guest recipes are ready
 * locally; account recipes need a confirmed receipt.
 */
export function recipeMealReady(cooking: CookingSave, id: string): boolean {
  return (
    cooking.history?.some(
      (entry) => entry.id === id && (!entry.accountPending || entry.confirmed),
    ) ?? false
  );
}

/** Detect an upload originating before a receipt the cloud already accepted. */
export function missingCookingRuns(
  base: CookingSave,
  incoming: CookingSave,
): boolean {
  const checkpoint = historyCheckpoint(incoming.sequence, incoming.history);
  return (base.history ?? []).some(
    (entry) =>
      !expiredReceipt(entry, checkpoint) &&
      !incoming.history?.some((candidate) => candidate.id === entry.id),
  );
}

/**
 * The incoming receipts the base has not counted yet: not already in the base
 * history and not older than its checkpoint (or `known` to the account).
 */
function newRecipeReceipts(
  base: CookingSave,
  incoming: CookingSave,
  known?: (id: string) => boolean,
): CompletedRecipe[] {
  const checkpoint = historyCheckpoint(base.sequence, base.history);
  return (incoming.history ?? []).filter(
    (entry) =>
      !(known ? known(entry.id) : expiredReceipt(entry, checkpoint)) &&
      !base.history?.some((prior) => prior.id === entry.id),
  );
}

/**
 * Undo only the incoming branch's unmatched recipe consumption before a
 * material conflict is replayed against the cloud journal: the materials each
 * such receipt used are handed back to the pantry.
 */
export function refundCookingRuns<T extends Pantry>(
  save: T,
  stored: CookingSave,
  incoming: CookingSave,
  known?: (id: string) => boolean,
): T {
  const groceries = { ...save.farm.groceries };
  const produce = { ...save.garden.produce };
  for (const entry of newRecipeReceipts(stored, incoming, known)) {
    for (const [crop, amount] of entry.materials?.farm ?? [])
      groceries[crop] += amount;
    for (const [crop, amount] of entry.materials?.garden ?? [])
      produce[crop] += amount;
  }
  return {
    ...save,
    farm: { ...save.farm, groceries },
    garden: { ...save.garden, produce },
  };
}

/**
 * Re-apply the cloud's unmatched costs to the restored incoming pantry: for
 * each stored receipt the incoming side lacks, take the recipe's ingredients
 * out again (never below zero).
 */
export function subtractCookingRuns<T extends Pantry>(
  save: T,
  stored: CookingSave,
  incoming: CookingSave,
): T {
  const groceries = { ...save.farm.groceries };
  const produce = { ...save.garden.produce };
  for (const entry of newRecipeReceipts(incoming, stored))
    for (const [ingredient, amount] of recipeIngredients(entry.recipe)) {
      let left = amount;
      if (isCropId(ingredient)) {
        const used = Math.min(left, groceries[ingredient]);
        groceries[ingredient] -= used;
        left -= used;
      }
      if (isGardenCropId(ingredient))
        produce[ingredient] = Math.max(0, produce[ingredient] - left);
    }
  return {
    ...save,
    farm: { ...save.farm, groceries },
    garden: { ...save.garden, produce },
  };
}
