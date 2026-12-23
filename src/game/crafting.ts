// Clay Day's handcraft workshop. Gather materials in the farm, garden or
// pottery studio, then complete an assembly to keep a crafted item.
import type { CropId, FarmSave } from "./farm.ts";
import type { GardenCropId, GardenSave } from "./garden.ts";
import { cleanPot, type FiredPot } from "./pottery.ts";
import { isRecord, typedKeys } from "./typed.ts";

type CraftRecipe = {
  title: string;
  farm: Partial<Record<CropId, number>>;
  garden: Partial<Record<GardenCropId, number>>;
  /** A score threshold for an existing fired piece, or null for none. */
  pot: number | null;
};
export const CRAFT_RECIPES = {
  "paper-star": { title: "Folded paper star", farm: {}, garden: {}, pot: null },
  "straw-charm": {
    title: "Wheat straw charm",
    farm: { wheat: 2 },
    garden: {},
    pot: null,
  },
  "woven-basket": {
    title: "Woven keepsake basket",
    farm: { wheat: 3 },
    garden: { sunflower: 1 },
    pot: null,
  },
  "flower-sachet": {
    title: "Garden flower sachet",
    farm: {},
    garden: { sunflower: 1, herb: 2 },
    pot: null,
  },
  "clay-planter": {
    title: "Handmade clay planter",
    farm: {},
    garden: { herb: 2 },
    pot: 1,
  },
  "collector-ceramic": {
    title: "Collector's ceramic",
    farm: {},
    garden: { sunflower: 1 },
    pot: 95,
  },
} as const satisfies Record<string, CraftRecipe>;

export type CraftId = keyof typeof CRAFT_RECIPES;
export const CRAFT_IDS = typedKeys(CRAFT_RECIPES);
export const CRAFT_SECONDS = 3;
const CAP = 10_000;

type CraftRecord = {
  crafted: number;
  owned: number;
  best: number;
  /** The actual glazed piece used in the player's best ceramic keepsake. */
  pot?: FiredPot;
};
export type CraftSave = {
  records: Partial<Record<CraftId, CraftRecord>>;
  sequence: number;
  last: { id: string; recipe: CraftId; score: number } | null;
};
export const EMPTY_CRAFTS: CraftSave = { records: {}, sequence: 0, last: null };
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
const count = (value: unknown, maximum: number): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= maximum;
function isCraftId(value: unknown): value is CraftId {
  return typeof value === "string" && Object.hasOwn(CRAFT_RECIPES, value);
}

export function cleanCrafts(value: unknown): CraftSave {
  if (!isRecord(value)) return EMPTY_CRAFTS;
  const records: CraftSave["records"] = {};
  const raw = isRecord(value.records) ? value.records : {};
  let sequence = 0;
  for (const id of CRAFT_IDS) {
    const r = raw[id];
    if (
      !isRecord(r) ||
      !count(r.crafted, CAP) ||
      r.crafted === 0 ||
      !count(r.owned, r.crafted) ||
      !count(r.best, 100)
    )
      continue;
    const minPot = CRAFT_RECIPES[id].pot;
    const pot = minPot === null ? null : cleanPot(r.pot);
    if (minPot !== null && (!pot || pot.score < minPot)) continue;
    records[id] = {
      crafted: r.crafted,
      owned: r.owned,
      best: r.best,
      ...(pot ? { pot } : {}),
    };
    sequence += r.crafted;
  }
  const last = value.last;
  return {
    records,
    sequence,
    last:
      isRecord(last) &&
      validId(last.id) &&
      isCraftId(last.recipe) &&
      !!records[last.recipe] &&
      count(last.score, 100)
        ? { id: last.id, recipe: last.recipe, score: last.score }
        : null,
  };
}

type Materials = { farm: FarmSave; garden: GardenSave; pots: FiredPot[] };
type CraftState = Materials & { crafts: CraftSave; pottery: FiredPot | null };
function requirements<T extends string>(
  costs: Partial<Record<T, number>>,
): [T, number][] {
  const out: [T, number][] = [];
  for (const id of typedKeys(costs)) {
    const amount = costs[id];
    if (amount !== undefined) out.push([id, amount]);
  }
  return out;
}
export function craftInputs(id: CraftId) {
  const recipe: CraftRecipe = CRAFT_RECIPES[id];
  return {
    farm: requirements(recipe.farm),
    garden: requirements(recipe.garden),
    pot: recipe.pot,
  };
}

export function canCraft(
  save: Materials,
  id: CraftId,
  potIndex: number | null = null,
): boolean {
  const inputs = craftInputs(id);
  if (inputs.pot !== null) {
    const pot = potIndex === null ? undefined : save.pots[potIndex];
    if (!pot || pot.score < inputs.pot) return false;
  }
  return (
    inputs.farm.every(
      ([material, amount]) => save.farm.groceries[material] >= amount,
    ) &&
    inputs.garden.every(
      ([material, amount]) => save.garden.produce[material] >= amount,
    )
  );
}

export type CraftRun = {
  id: string;
  recipe: CraftId;
  startedAt: number;
  sequence: number;
  potIndex: number | null;
  pot: FiredPot | null;
};

export function beginCraft(
  save: CraftState,
  recipe: CraftId,
  potIndex: number | null,
  now: number,
  id: string,
): CraftRun | null {
  if (
    !validId(id) ||
    !Number.isFinite(now) ||
    !canCraft(save, recipe, potIndex)
  )
    return null;
  const usePot = CRAFT_RECIPES[recipe].pot !== null;
  return {
    id,
    recipe,
    startedAt: now,
    sequence: save.crafts.sequence,
    potIndex: usePot ? potIndex : null,
    pot: usePot && potIndex !== null ? (save.pots[potIndex] ?? null) : null,
  };
}

function craftReady(save: CraftState, run: CraftRun, now: number): boolean {
  return (
    run.sequence === save.crafts.sequence &&
    Number.isFinite(now) &&
    Number.isFinite(run.startedAt) &&
    now - run.startedAt >= CRAFT_SECONDS * 1000 &&
    validId(run.id) &&
    canCraft(save, run.recipe, run.potIndex)
  );
}

/** Re-check actual pantry and the selected pot before spending anything. */
export function finishCraft<T extends CraftState>(
  save: T,
  run: CraftRun,
  now: number,
): T {
  if (!craftReady(save, run, now)) return save;
  const selected = run.potIndex === null ? null : save.pots[run.potIndex];
  if (JSON.stringify(selected) !== JSON.stringify(run.pot)) return save;
  const previous = save.crafts.records[run.recipe];
  const crafted = previous?.crafted ?? 0;
  if (crafted >= CAP) return save;
  const score = Math.min(
    100,
    Math.max(selected?.score ?? 75, 75 + crafted * 5),
  );
  const cost = craftInputs(run.recipe);
  const groceries = { ...save.farm.groceries };
  const produce = { ...save.garden.produce };
  for (const [id, amount] of cost.farm) groceries[id] -= amount;
  for (const [id, amount] of cost.garden) produce[id] -= amount;
  const pots =
    run.potIndex === null
      ? save.pots
      : save.pots.filter((_, i) => i !== run.potIndex);
  const best = Math.max(previous?.best ?? 0, score);
  const bestPot = score >= best && selected ? selected : previous?.pot;
  return {
    ...save,
    farm: cost.farm.length ? { ...save.farm, groceries } : save.farm,
    garden: cost.garden.length ? { ...save.garden, produce } : save.garden,
    pots,
    pottery: pots.at(-1) ?? null,
    crafts: {
      records: {
        ...save.crafts.records,
        [run.recipe]: {
          crafted: crafted + 1,
          owned: (previous?.owned ?? 0) + 1,
          best,
          ...(bestPot ? { pot: bestPot } : {}),
        },
      },
      sequence: save.crafts.sequence + 1,
      last: { id: run.id, recipe: run.recipe, score },
    },
  };
}

/** Keep permanent records when another tab or device updates the pantry. */
export function mergeCraftRecords(
  base: CraftSave,
  incoming: CraftSave,
): CraftSave {
  let records = base.records;
  let sequence = base.sequence;
  for (const id of CRAFT_IDS) {
    const previous = records[id];
    const other = incoming.records[id];
    if (!other) continue;
    const crafted = Math.max(previous?.crafted ?? 0, other.crafted);
    const owned = Math.max(previous?.owned ?? 0, other.owned);
    const best = Math.max(previous?.best ?? 0, other.best);
    if (
      previous?.crafted === crafted &&
      previous.owned === owned &&
      previous.best === best
    )
      continue;
    const pot =
      previous && previous.best >= other.best ? previous.pot : other.pot;
    records = {
      ...records,
      [id]: { crafted, owned, best, ...(pot ? { pot } : {}) },
    };
    sequence += crafted - (previous?.crafted ?? 0);
  }
  return records === base.records ? base : { ...base, records, sequence };
}
