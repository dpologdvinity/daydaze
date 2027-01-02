// Clay Day's handcraft workshop. Gather materials in the farm, garden or
// pottery studio, then complete an assembly to keep a crafted item. A craft
// takes CRAFT_SECONDS to finish and spends its materials (and, for ceramics,
// one fired pot from the shelf) only once, at the end. Every finished craft
// leaves a receipt (id, score, the pot's fingerprint), so merging two copies of
// a save, or replaying a run after a failed save, spends and refunds the
// pantry exactly once. Pure.
import {
  MAX_MERGED_HISTORY,
  trimHistory,
  historyCheckpoint,
  expiredReceipt,
  confirmHistory,
  type HobbyReceipt,
} from "../progression/hobbyHistory.ts";
import type { CropId, FarmSave } from "../venues/outdoors/farm.ts";
import type { GardenCropId, GardenSave } from "../venues/outdoors/garden.ts";
import { cleanPot, type FiredPot } from "../minigames/pottery.ts";
import {
  antiqueRecipe,
  antiqueRecipeFor,
  isAntiqueRecipe,
  type AntiqueJournal,
} from "./antiqueCatalog.ts";
import { isRecord, typedKeys } from "../core/typed.ts";

/** What one craft needs: farm groceries and garden produce by crop, plus optionally a fired pot. */
type CraftRecipe = {
  title: string;
  farm: Partial<Record<CropId, number>>;
  garden: Partial<Record<GardenCropId, number>>;
  /** A score threshold for an existing fired piece, or null for none. */
  pot: number | null;
};
/** Every craft by id. */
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
  "antique-box-conserve": {
    title: "Conserve marquetry writing box",
    farm: { wheat: 2 },
    garden: { herb: 1 },
    pot: null,
  },
  "antique-box-refinish": {
    title: "Refinish marquetry writing box",
    farm: { wheat: 2 },
    garden: { herb: 2 },
    pot: null,
  },
  "antique-lamp-conserve": {
    title: "Conserve brass reading lamp",
    farm: { wheat: 1 },
    garden: { herb: 2 },
    pot: null,
  },
  "antique-lamp-refinish": {
    title: "Polish brass reading lamp",
    farm: { wheat: 1 },
    garden: { herb: 2, sunflower: 1 },
    pot: null,
  },
  "antique-vase-conserve": {
    title: "Conserve blue-glaze vase",
    farm: {},
    garden: { herb: 2, sunflower: 1 },
    pot: null,
  },
  "antique-vase-refinish": {
    title: "Refinish blue-glaze vase",
    farm: { wheat: 1 },
    garden: { herb: 2, sunflower: 2 },
    pot: null,
  },
} as const satisfies Record<string, CraftRecipe>;

/** One of CRAFT_RECIPES' keys. */
export type CraftId = keyof typeof CRAFT_RECIPES;
/** The craft ids in catalog order. */
export const CRAFT_IDS = typedKeys(CRAFT_RECIPES);
/** The Clay Day workshop keeps its original selection; antiques are repaired at home. */
export const WORKSHOP_CRAFT_IDS: readonly CraftId[] = CRAFT_IDS.filter(
  (id) => !isAntiqueRecipe(id),
);
/** Seconds a craft takes between begin and finish. */
export const CRAFT_SECONDS = 3;
/** Cap on times one recipe may be crafted (bounds a tampered save). */
const CAP = 10_000;

/** The player's record of one craft. */
type CraftRecord = {
  /** Times crafted (1..CAP). */
  crafted: number;
  /** Items currently kept (at most `crafted`). */
  owned: number;
  /** Best quality score, 0..100. */
  best: number;
  /** The actual glazed piece used in the player's best ceramic keepsake. */
  pot?: FiredPot;
};
/** A history receipt for one finished craft; `potKey` fingerprints the pot it used. */
type CompletedCraft = HobbyReceipt & {
  recipe: CraftId;
  score: number;
  potKey?: string;
  pot?: FiredPot;
};
/** The player's craft journal. */
export type CraftSave = {
  records: Partial<Record<CraftId, CraftRecord>>;
  /** Total crafts finished across recipes; the next run's expected `sequence`. */
  sequence: number;
  last: { id: string; recipe: CraftId; score: number } | null;
  /** Recent receipts (trimmed), used to recognize a run already counted. */
  history?: CompletedCraft[];
};
/** A journal with nothing crafted. Shared; never mutate it. */
export const EMPTY_CRAFTS: CraftSave = { records: {}, sequence: 0, last: null };
/** A run id: 1-64 letters, digits or dashes. */
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(value);
/** Type guard: a whole number within 0..maximum. */
const count = (value: unknown, maximum: number): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= maximum;
/** Type guard: a known craft id (own keys only). */
function isCraftId(value: unknown): value is CraftId {
  return typeof value === "string" && Object.hasOwn(CRAFT_RECIPES, value);
}

/**
 * A journal from untrusted data: only known recipes with valid counts, scores
 * and (for ceramics) a pot that meets the recipe's score, `sequence` recomputed
 * as the sum of crafts, and history entries kept only when they fit those
 * records (a pot receipt only when its fingerprint matches the pot).
 */
export function cleanCrafts(value: unknown): CraftSave {
  if (!isRecord(value)) return EMPTY_CRAFTS;
  const records: CraftSave["records"] = {};
  const raw = isRecord(value.records) ? value.records : {};
  let sequence = 0;
  for (const id of CRAFT_IDS) {
    const r = raw[id];
    if (
      !isRecord(r) ||
      !count(r.crafted, isAntiqueRecipe(id) ? 1 : CAP) ||
      r.crafted === 0 ||
      !count(r.owned, r.crafted) ||
      (isAntiqueRecipe(id) && r.owned !== r.crafted) ||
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
  const history: CompletedCraft[] = [];
  if (Array.isArray(value.history))
    for (const entry of value.history.slice(-MAX_MERGED_HISTORY)) {
      if (
        !isRecord(entry) ||
        !validId(entry.id) ||
        !isCraftId(entry.recipe) ||
        !records[entry.recipe] ||
        !count(entry.score, 100) ||
        !count(entry.sequence, sequence) ||
        entry.sequence < 1 ||
        history.some((prior) => prior.id === entry.id)
      )
        continue;
      const requiresPot = CRAFT_RECIPES[entry.recipe].pot !== null;
      const potKey =
        typeof entry.potKey === "string" && /^[0-9a-f]{16}$/.test(entry.potKey)
          ? entry.potKey
          : undefined;
      if (requiresPot !== (potKey !== undefined)) continue;
      const pot = cleanPot(entry.pot);
      history.push({
        id: entry.id,
        recipe: entry.recipe,
        score: entry.score,
        sequence: entry.sequence,
        ...(potKey ? { potKey } : {}),
        ...(entry.confirmed === true ? { confirmed: true } : {}),
        ...(entry.accountPending === true ? { accountPending: true } : {}),
        ...(pot && potKey === potFingerprint(pot) ? { pot } : {}),
      });
    }
  return {
    records,
    sequence,
    ...(history.length ? { history } : {}),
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

/** The slice of a save a craft draws on: groceries, produce and the pot shelf. */
type Materials = { farm: FarmSave; garden: GardenSave; pots: FiredPot[] };
/** Materials plus the craft journal and the most recent pot. */
type CraftState = Materials & {
  crafts: CraftSave;
  pottery: FiredPot | null;
  antiqueJournal?: AntiqueJournal;
};

/** Restoration receipts require the prepared salvage and a mastered conservative finish before refinishing. */
export function antiqueCraftReady(
  save: Pick<CraftState, "crafts" | "antiqueJournal">,
  id: CraftId,
): boolean {
  const project = antiqueRecipe(id);
  if (!project) return true;
  return (
    save.antiqueJournal?.stages[project.id] === "prepared" &&
    !save.crafts.records[id] &&
    (project.finish === "conserve" ||
      !!save.crafts.records[antiqueRecipeFor(project.id, "conserve")])
  );
}

/** New or changed restoration records must go through the receipt replay path. */
export function antiqueCraftsChanged(
  stored: CraftSave,
  incoming: CraftSave,
): boolean {
  return (
    CRAFT_IDS.some(
      (id) =>
        isAntiqueRecipe(id) &&
        (stored.records[id]?.crafted !== incoming.records[id]?.crafted ||
          stored.records[id]?.owned !== incoming.records[id]?.owned),
    ) ||
    (incoming.history ?? []).some(
      (entry) =>
        isAntiqueRecipe(entry.recipe) &&
        !stored.history?.some((done) => done.id === entry.id),
    )
  );
}
/** A cost table as [id, amount] pairs. */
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
/** A recipe's needs: farm and garden [crop, amount] lists and the pot score threshold (or null). */
export function craftInputs(id: CraftId) {
  const recipe: CraftRecipe = CRAFT_RECIPES[id];
  return {
    farm: requirements(recipe.farm),
    garden: requirements(recipe.garden),
    pot: recipe.pot,
  };
}

/**
 * Whether the save has the materials for `id`; a ceramic also needs the pot at
 * `potIndex` on the shelf with at least the recipe's score.
 */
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

/** A craft in progress. */
export type CraftRun = {
  /** Stable id for this attempt, so a retry or a merge counts it once. */
  id: string;
  /** Set when the run was done before the account confirmed it. */
  accountPending?: true;
  confirmed?: true;
  recipe: CraftId;
  /** Epoch ms the craft began; it finishes CRAFT_SECONDS later. */
  startedAt: number;
  /** The journal's `sequence` when the run began; stale runs are refused. */
  sequence: number;
  /** Shelf index of the pot being used, or null. */
  potIndex: number | null;
  /** The pot as it was chosen, to detect the shelf changing meanwhile. */
  pot: FiredPot | null;
};

/**
 * Starts a craft at `now` (epoch ms); null for a bad id or time, or if the
 * materials are not there yet. Spends nothing until finishCraft.
 */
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
    !canCraft(save, recipe, potIndex) ||
    !antiqueCraftReady(save, recipe)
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

/** Whether a run may complete now: current, not counted yet, timer elapsed and still affordable. */
function craftReady(save: CraftState, run: CraftRun, now: number): boolean {
  return (
    run.sequence === save.crafts.sequence &&
    !save.crafts.history?.some((entry) => entry.id === run.id) &&
    Number.isFinite(now) &&
    Number.isFinite(run.startedAt) &&
    now - run.startedAt >= CRAFT_SECONDS * 1000 &&
    validId(run.id) &&
    canCraft(save, run.recipe, run.potIndex) &&
    antiqueCraftReady(save, run.recipe)
  );
}

/**
 * Finishes a craft: re-checks the actual pantry and the selected pot before
 * spending anything, then spends the materials and the pot, and records the
 * score. Returns `save` unchanged for a run that is too early, stale, already
 * counted or unaffordable.
 */
export function finishCraft<T extends CraftState>(
  save: T,
  run: CraftRun,
  now: number,
): T {
  return settleCraft(save, run, now);
}

/**
 * Settles a run. The score is `recordedScore` when replaying a receipt, else
 * the better of the pot's score (75 with no pot) and 75 plus 5 per previous
 * craft of the recipe, capped at 100. A new best keeps that pot on the record.
 */
function settleCraft<T extends CraftState>(
  save: T,
  run: CraftRun,
  now: number,
  recordedScore?: number,
): T {
  if (!craftReady(save, run, now)) return save;
  const selected = run.potIndex === null ? null : save.pots[run.potIndex];
  if (
    selected !== run.pot &&
    (!selected ||
      !run.pot ||
      potFingerprint(selected) !== potFingerprint(run.pot))
  )
    return save;
  const previous = save.crafts.records[run.recipe];
  const crafted = previous?.crafted ?? 0;
  if (crafted >= CAP) return save;
  const antique = antiqueRecipe(run.recipe);
  const score = antique
    ? antique.finish === "conserve"
      ? 85
      : 95
    : (recordedScore ??
      Math.min(100, Math.max(selected?.score ?? 75, 75 + crafted * 5)));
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
      history: trimHistory([
        ...(save.crafts.history ?? []),
        {
          id: run.id,
          recipe: run.recipe,
          score,
          sequence: save.crafts.sequence + 1,
          ...(run.accountPending ? { accountPending: true as const } : {}),
          ...(run.confirmed ? { confirmed: true as const } : {}),
          ...(selected
            ? { potKey: potFingerprint(selected), pot: selected }
            : {}),
        },
      ]),
    },
  };
}

/**
 * Keep permanent records when another tab or device updates the pantry: each
 * recipe takes the higher crafted, owned and best, keeping the pot of whichever
 * best score is higher. Returns `base` itself when nothing is higher.
 */
export function mergeCraftRecords(
  base: CraftSave,
  incoming: CraftSave,
  allowAntiques = true,
): CraftSave {
  let records = base.records;
  let sequence = base.sequence;
  for (const id of CRAFT_IDS) {
    if (!allowAntiques && isAntiqueRecipe(id)) continue;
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

/**
 * The fired shape and glaze identify the exact ceramic used by a receipt.
 * Identical pieces are interchangeable; two independent hashes keep the
 * receipt compact without storing a full clay profile for every attempt. The
 * result is 16 hex characters (two 32-bit FNV-style hashes).
 */
function potFingerprint(pot: FiredPot): string {
  // Preserve the original receipt encoding for validated target/glaze strings
  // and finite clay values, with a fixed order independent of object keys.
  const fields = [
    `"${pot.target}"`,
    `"${pot.glaze}"`,
    pot.clay.height,
    ...pot.clay.left,
    ...pot.clay.right,
    pot.score,
  ];
  const shape = `[${fields.join(",")}]`;
  let a = 0x811c9dc5;
  let b = 0x9e3779b9;
  for (let index = 0; index < shape.length; index++) {
    const character = shape.charCodeAt(index);
    a = Math.imul(a ^ character, 0x01000193);
    b = Math.imul(b ^ character, 0x85ebca6b);
  }
  return (
    (a >>> 0).toString(16).padStart(8, "0") +
    (b >>> 0).toString(16).padStart(8, "0")
  );
}

/** Apply the local shelf's additions and removals since the upload to the
 * accepted shelf. Identical pots count separately but are interchangeable. */
export function rebaseCraftPots(
  uploaded: readonly FiredPot[],
  current: readonly FiredPot[],
  accepted: readonly FiredPot[],
): FiredPot[] {
  const remaining = [...current];
  const pots = [...accepted];
  for (const pot of uploaded) {
    const key = potFingerprint(pot);
    const localIndex = remaining.findIndex(
      (item) => potFingerprint(item) === key,
    );
    if (localIndex >= 0) remaining.splice(localIndex, 1);
    else {
      const remoteIndex = pots.findIndex(
        (item) => potFingerprint(item) === key,
      );
      if (remoteIndex >= 0) pots.splice(remoteIndex, 1);
    }
  }
  return [...pots, ...remaining];
}

/**
 * Recover independently completed crafts by replaying their receipts on the
 * current pantry (consuming the same materials and pot, with the recorded
 * score). Receipts already counted, or known to the account, are skipped, so
 * nothing is spent twice. Old saves without a history only merge records.
 */
export function mergeCraftSave<T extends CraftState>(
  base: T,
  incoming: CraftSave,
  known?: (id: string) => boolean,
): T {
  if (!incoming.history?.length) {
    const crafts = mergeCraftRecords(base.crafts, incoming, !known);
    return crafts === base.crafts ? base : { ...base, crafts };
  }
  let merged = base;
  const oldest = historyCheckpoint(base.crafts.sequence, base.crafts.history);
  for (const entry of incoming.history) {
    if (
      (known ? known(entry.id) : expiredReceipt(entry, oldest)) ||
      merged.crafts.history?.some((done) => done.id === entry.id)
    )
      continue;
    const potIndex = entry.potKey
      ? merged.pots.findIndex((pot) => potFingerprint(pot) === entry.potKey)
      : null;
    const run = beginCraft(merged, entry.recipe, potIndex, 0, entry.id);
    if (run)
      merged = settleCraft(
        merged,
        {
          ...run,
          ...(entry.accountPending ? { accountPending: true } : {}),
          ...(entry.confirmed ? { confirmed: true } : {}),
        },
        CRAFT_SECONDS * 1000,
        entry.score,
      );
  }
  const history = confirmHistory(merged.crafts.history, incoming.history);
  return history === merged.crafts.history
    ? merged
    : { ...merged, crafts: { ...merged.crafts, history } };
}

/** Detects an upload that predates a receipt the base already holds. */
export function missingCraftRuns(
  base: CraftSave,
  incoming: CraftSave,
): boolean {
  const checkpoint = historyCheckpoint(incoming.sequence, incoming.history);
  return (base.history ?? []).some(
    (entry) =>
      !expiredReceipt(entry, checkpoint) &&
      !incoming.history?.some((candidate) => candidate.id === entry.id),
  );
}

/** The incoming receipts the base has not counted yet (not in its history, not older than its checkpoint). */
function newCraftReceipts(
  base: CraftSave,
  incoming: CraftSave,
  known?: (id: string) => boolean,
): CompletedCraft[] {
  const checkpoint = historyCheckpoint(base.sequence, base.history);
  return (incoming.history ?? []).filter(
    (entry) =>
      !(known ? known(entry.id) : expiredReceipt(entry, checkpoint)) &&
      !base.history?.some((prior) => prior.id === entry.id),
  );
}

/**
 * Undo the incoming branch's unmatched crafts before a material conflict is
 * replayed: hands back each such receipt's materials and its pot.
 */
export function refundCraftRuns<T extends CraftState>(
  save: T,
  stored: CraftSave,
  incoming: CraftSave,
  known?: (id: string) => boolean,
): T {
  const groceries = { ...save.farm.groceries };
  const produce = { ...save.garden.produce };
  const pots = [...save.pots];
  for (const entry of newCraftReceipts(stored, incoming, known)) {
    const cost = craftInputs(entry.recipe);
    for (const [crop, amount] of cost.farm) groceries[crop] += amount;
    for (const [crop, amount] of cost.garden) produce[crop] += amount;
    if (entry.pot) pots.push(entry.pot);
  }
  return {
    ...save,
    farm: { ...save.farm, groceries },
    garden: { ...save.garden, produce },
    pots,
    pottery: pots.at(-1) ?? null,
  };
}

/**
 * Re-apply the cloud's unmatched crafts to the restored incoming pantry: takes
 * the materials out again (never below zero) and removes the pot each used.
 */
export function subtractCraftRuns<T extends CraftState>(
  save: T,
  stored: CraftSave,
  incoming: CraftSave,
): T {
  const groceries = { ...save.farm.groceries };
  const produce = { ...save.garden.produce };
  const pots = [...save.pots];
  for (const entry of newCraftReceipts(incoming, stored)) {
    const cost = craftInputs(entry.recipe);
    for (const [crop, amount] of cost.farm)
      groceries[crop] = Math.max(0, groceries[crop] - amount);
    for (const [crop, amount] of cost.garden)
      produce[crop] = Math.max(0, produce[crop] - amount);
    if (entry.potKey) {
      const index = pots.findIndex(
        (pot) => potFingerprint(pot) === entry.potKey,
      );
      if (index >= 0) pots.splice(index, 1);
    }
  }
  return {
    ...save,
    farm: { ...save.farm, groceries },
    garden: { ...save.garden, produce },
    pots,
    pottery: pots.at(-1) ?? null,
  };
}
