// Home cooking consumes harvested farm and garden groceries only after a
// complete recipe attempt. The permanent recipe journal tracks mastery.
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
import { isRecord, typedKeys } from "../core/typed.ts";

export type Ingredient =
  "carrot" | "tomato" | "corn" | "wheat" | "strawberry" | "pepper" | "herb";
export const COOK_ACTIONS = ["wash", "chop", "mix", "heat", "plate"] as const;
export type CookAction = (typeof COOK_ACTIONS)[number];
export const COOK_LABEL: Record<CookAction, string> = {
  wash: "Wash",
  chop: "Chop",
  mix: "Mix",
  heat: "Cook",
  plate: "Plate",
};

type Recipe = {
  title: string;
  ingredients: Partial<Record<Ingredient, number>>;
  steps: readonly CookAction[];
};

export const RECIPES = {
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
export type RecipeId = keyof typeof RECIPES;
export const RECIPE_IDS = typedKeys(RECIPES);

type RecipeRecord = { completed: number; best: number };
type RecipeMaterials = {
  farm: [CropId, number][];
  garden: [GardenCropId, number][];
};
type CompletedRecipe = HobbyReceipt & {
  recipe: RecipeId;
  score: number;
  materials?: RecipeMaterials;
};
export type CookingSave = {
  records: Partial<Record<RecipeId, RecipeRecord>>;
  sequence: number;
  last: { id: string; recipe: RecipeId; score: number } | null;
  history?: CompletedRecipe[];
};
export const EMPTY_COOKING: CookingSave = {
  records: {},
  sequence: 0,
  last: null,
};

const validScore = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 100 &&
  value % 25 === 0;
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
function isRecipeId(value: unknown): value is RecipeId {
  return typeof value === "string" && Object.hasOwn(RECIPES, value);
}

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
      history.push({
        id: entry.id,
        recipe: entry.recipe,
        score: entry.score,
        sequence: entry.sequence,
        ...(entry.confirmed === true ? { confirmed: true } : {}),
        ...(entry.accountPending === true ? { accountPending: true } : {}),
        ...(materials ? { materials } : {}),
      });
    }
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
        ? { id: last.id, recipe: last.recipe, score: last.score }
        : null,
  };
}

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

type Pantry = { farm: FarmSave; garden: GardenSave };
export function pantryCount(save: Pantry, ingredient: Ingredient): number {
  return (
    (isCropId(ingredient) ? save.farm.groceries[ingredient] : 0) +
    (isGardenCropId(ingredient) ? save.garden.produce[ingredient] : 0)
  );
}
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
export function canCook(save: Pantry, recipe: RecipeId): boolean {
  return recipeIngredients(recipe).every(
    ([ingredient, count]) => pantryCount(save, ingredient) >= count,
  );
}

export type CookingRun = {
  id: string;
  accountPending?: true;
  confirmed?: true;
  recipe: RecipeId;
  sequence: number;
  step: number;
  score: number;
};

export function beginRecipe(
  cooking: CookingSave,
  recipe: RecipeId,
  id = String(cooking.sequence),
): CookingRun {
  return { id, recipe, sequence: cooking.sequence, step: 0, score: 0 };
}
export function answerRecipe(run: CookingRun, action: CookAction): CookingRun {
  const expected = RECIPES[run.recipe].steps[run.step];
  if (!expected) return run;
  return {
    ...run,
    step: run.step + 1,
    score: run.score + (expected === action ? 25 : 0),
  };
}

/** Incomplete, stale or unaffordable runs never spend any produce. */
export function finishRecipe<T extends Pantry & { cooking: CookingSave }>(
  save: T,
  run: CookingRun,
): T {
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
      last: { id: run.id, recipe: run.recipe, score: run.score },
      history: trimHistory([
        ...(save.cooking.history ?? []),
        {
          id: run.id,
          recipe: run.recipe,
          score: run.score,
          sequence: save.cooking.sequence + 1,
          ...(ingredients.length ? { materials } : {}),
          ...(run.accountPending ? { accountPending: true as const } : {}),
          ...(run.confirmed ? { confirmed: true as const } : {}),
        },
      ]),
    },
  };
}

/** Completed recipes and quality records remain when another snapshot wins
 * the ordinary pantry save. Each recipe contributes its highest known count. */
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

/** Guest recipes are ready locally. Account recipes need a confirmed receipt. */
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

/** Undo only the incoming branch's unmatched recipe consumption before a
 * material conflict is replayed against the cloud journal. */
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

/** Re-apply the cloud's unmatched costs to the restored incoming pantry. */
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
