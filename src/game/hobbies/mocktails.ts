// Stocked alcohol-free mixology ingredients, signature book and timed contest.
// Personal records merge across saves; temporary order stock never survives reload.

export const INGREDIENTS = {
  fruit: ["citrus", "berry", "mango"],
  soda: ["sparkling", "ginger", "tonic"],
  syrup: ["honey", "vanilla", "agave"],
  garnish: ["mint", "lime", "cherry"],
  glass: ["highball", "coupe", "tumbler"],
  technique: ["stir", "shake", "layer"],
} as const;

export type MocktailRecipe = {
  [K in keyof typeof INGREDIENTS]: (typeof INGREDIENTS)[K][number];
};
export const DEFAULT_RECIPE: MocktailRecipe = {
  fruit: "citrus",
  soda: "sparkling",
  syrup: "honey",
  garnish: "mint",
  glass: "highball",
  technique: "stir",
};

function choice<T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return values.some((entry) => entry === value);
}

/** Persist only actual stocked choices, stripping unknown metadata. */
export function cleanRecipe(value: unknown): MocktailRecipe | undefined {
  if (!value || typeof value !== "object") return undefined;
  const fields = new Map<string, unknown>(Object.entries(value));
  const fruit = fields.get("fruit"),
    soda = fields.get("soda"),
    syrup = fields.get("syrup");
  const garnish = fields.get("garnish"),
    glass = fields.get("glass"),
    technique = fields.get("technique");
  if (
    !choice(INGREDIENTS.fruit, fruit) ||
    !choice(INGREDIENTS.soda, soda) ||
    !choice(INGREDIENTS.syrup, syrup) ||
    !choice(INGREDIENTS.garnish, garnish) ||
    !choice(INGREDIENTS.glass, glass) ||
    !choice(INGREDIENTS.technique, technique)
  )
    return undefined;
  return { fruit, soda, syrup, garnish, glass, technique };
}

export function recipeKey(recipe: MocktailRecipe): string {
  return [
    recipe.fruit,
    recipe.soda,
    recipe.syrup,
    recipe.garnish,
    recipe.glass,
    recipe.technique,
  ].join("-");
}

export function recipeName(recipe: MocktailRecipe): string {
  return [recipe.fruit, recipe.soda, recipe.garnish]
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

export const SIGNATURE_LIMIT = 12;
export type MocktailJournal = { recipes: MocktailRecipe[]; best: number };

/** The recipe book is bounded and the personal record is a legal contest score. */
export function cleanMocktailJournal(
  value: unknown,
): MocktailJournal | undefined {
  if (!value || typeof value !== "object") return undefined;
  const fields = new Map<string, unknown>(Object.entries(value));
  const recipes = fields.get("recipes");
  const best = fields.get("best");
  if (!Array.isArray(recipes)) return undefined;
  const unique = new Map<string, MocktailRecipe>();
  for (const raw of recipes) {
    const recipe = cleanRecipe(raw);
    if (recipe) unique.set(recipeKey(recipe), recipe);
    if (unique.size >= SIGNATURE_LIMIT) break;
  }
  return {
    recipes: [...unique.values()],
    best:
      typeof best === "number" &&
      Number.isSafeInteger(best) &&
      best >= 0 &&
      best <= 300
        ? best
        : 0,
  };
}

export function saveSignature(
  journal: MocktailJournal | undefined,
  recipe: MocktailRecipe,
): MocktailJournal {
  const book = journal ?? { recipes: [], best: 0 };
  if (
    book.recipes.length >= SIGNATURE_LIMIT ||
    book.recipes.some((saved) => recipeKey(saved) === recipeKey(recipe))
  )
    return book;
  return { ...book, recipes: [...book.recipes, recipe] };
}

/** Preserve base order, add unseen recipes up to stockbook capacity, retain the best score. */
export function mergeMocktailJournals(
  base: MocktailJournal | undefined,
  incoming: MocktailJournal | undefined,
): MocktailJournal | undefined {
  if (!base || !incoming) return base ?? incoming;
  let merged = base;
  for (const recipe of incoming.recipes) merged = saveSignature(merged, recipe);
  return incoming.best > merged.best
    ? { ...merged, best: incoming.best }
    : merged;
}

const ORDERS: readonly MocktailRecipe[] = [
  DEFAULT_RECIPE,
  {
    fruit: "berry",
    soda: "tonic",
    syrup: "vanilla",
    garnish: "cherry",
    glass: "coupe",
    technique: "shake",
  },
  {
    fruit: "mango",
    soda: "ginger",
    syrup: "agave",
    garnish: "lime",
    glass: "tumbler",
    technique: "layer",
  },
];
export const CONTEST_MS = 75_000;
export const ORDER_COUNT = ORDERS.length;
export type MixologyContest = {
  started: number;
  rotation: number;
  scores: number[];
};
export function startMixology(now: number, rotation: number): MixologyContest {
  return {
    started: now,
    rotation: Math.abs(Math.trunc(rotation)) % ORDER_COUNT,
    scores: [],
  };
}
export function orderFor(run: MixologyContest): MocktailRecipe | undefined {
  return run.scores.length < ORDER_COUNT
    ? ORDERS[(run.rotation + run.scores.length) % ORDER_COUNT]
    : undefined;
}
/** Taste balance (60) and presentation/technique (40) are equally reproducible. */
export function scoreRecipe(
  recipe: MocktailRecipe,
  order: MocktailRecipe,
): number {
  return (
    (recipe.fruit === order.fruit ? 25 : 0) +
    (recipe.soda === order.soda ? 20 : 0) +
    (recipe.syrup === order.syrup ? 15 : 0) +
    (recipe.garnish === order.garnish ? 15 : 0) +
    (recipe.glass === order.glass ? 10 : 0) +
    (recipe.technique === order.technique ? 15 : 0)
  );
}
/** One stocked serving per order, rejected after expiration or completion. */
export function serveOrder(
  run: MixologyContest,
  recipe: MocktailRecipe,
  now: number,
): MixologyContest {
  const target = orderFor(run);
  if (!target || now < run.started || now >= run.started + CONTEST_MS)
    return run;
  return { ...run, scores: [...run.scores, scoreRecipe(recipe, target)] };
}
export function recordContest(
  journal: MocktailJournal | undefined,
  run: MixologyContest,
): MocktailJournal | undefined {
  if (run.scores.length !== ORDER_COUNT) return journal;
  const best = run.scores.reduce((sum, score) => sum + score, 0);
  if (best <= (journal?.best ?? 0)) return journal;
  return { recipes: journal?.recipes ?? [], best };
}
