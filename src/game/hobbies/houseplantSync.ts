// Local compare-and-commit actions and same-profile cloud reconciliation for
// houseplants. The newest inventory snapshot wins, while permanent discoveries
// and propagation receipts survive older uploads and reloads.
import {
  createDefaultHouseplants,
  HOUSEPLANT_SPECIES,
  HOUSEPLANT_SPECIES_IDS,
  PLANT_MOIST_MS,
  MAX_RECEIPTS,
  MAX_SHELF_PLANTS,
  type HouseplantSave,
} from "./houseplants.ts";

type PlantWallet = { coins: number; houseplants?: HouseplantSave };

/** Start the free default plant once when the player's own apartment opens. */
export function ensureHouseplants<T extends PlantWallet>(
  save: T,
  now: number,
): T {
  return save.houseplants
    ? save
    : { ...save, houseplants: createDefaultHouseplants(now) };
}

/** A rendered action may apply only to the collection it was computed from.
 * A second click or profile switch cannot overwrite a newer collection or
 * spend coins it no longer has. */
export function applyHouseplantChange<T extends PlantWallet>(
  save: T,
  expected: HouseplantSave,
  next: HouseplantSave,
  cost: number,
): T {
  if (
    save.houseplants !== expected ||
    !Number.isSafeInteger(cost) ||
    cost < 0 ||
    save.coins < cost
  )
    return save;
  return { ...save, houseplants: next, coins: save.coins - cost };
}

/** Same-account only: prefer the greater operation count; for concurrent
 * equal counts retain the base inventory. Discoveries and receipts are
 * monotonic, with bounded storage. The caller retains the wallet policy. */
export function mergeHouseplants(
  base: HouseplantSave | undefined,
  incoming: HouseplantSave | undefined,
): HouseplantSave | undefined {
  if (!base || !incoming || base === incoming) return base ?? incoming;
  const newest =
    (incoming.revision ?? 0) > (base.revision ?? 0) ? incoming : base;
  const older = newest === base ? incoming : base;
  // Keep the chosen snapshot's inventory and mutable placement, but never
  // regress elapsed growth or a cultivar on a plant present on both devices.
  const plants = newest.plants.map((plant) => {
    const previous = older.plants.find(
      (candidate) =>
        candidate.id === plant.id && candidate.species === plant.species,
    );
    if (!previous) return plant;
    const wateredAt = Math.max(plant.wateredAt, previous.wateredAt);
    const accrued = (p: typeof plant) =>
      p.growthMs + Math.min(PLANT_MOIST_MS, wateredAt - p.wateredAt);
    return {
      ...plant,
      plantedAt: Math.min(plant.plantedAt, previous.plantedAt),
      wateredAt,
      growthMs: Math.min(
        HOUSEPLANT_SPECIES[plant.species].growthDurationMs,
        Math.max(accrued(plant), accrued(previous)),
      ),
      waterings: Math.max(plant.waterings, previous.waterings),
      rare: plant.rare || previous.rare,
      ...(plant.propagated || previous.propagated
        ? { propagated: true as const }
        : {}),
    };
  });
  const journal = { ...newest.journal };
  for (const id of HOUSEPLANT_SPECIES_IDS) {
    const a = journal[id];
    const b = older.journal[id];
    if (!b) continue;
    if (!a) {
      journal[id] = b;
      continue;
    }
    journal[id] = {
      discovered: true,
      timesGrown: Math.max(a.timesGrown, b.timesGrown),
      ...(a.rareDiscovered || b.rareDiscovered
        ? { rareDiscovered: true as const }
        : {}),
      ...(a.propagated || b.propagated ? { propagated: true as const } : {}),
    };
  }
  const propagationReceipts = [
    ...new Set([...newest.propagationReceipts, ...older.propagationReceipts]),
  ].slice(0, MAX_RECEIPTS);
  const showEntries = [
    ...newest.showEntries,
    ...older.showEntries.filter(
      (entry) =>
        !newest.showEntries.some(
          (current) => current.plantId === entry.plantId,
        ),
    ),
  ].slice(0, MAX_SHELF_PLANTS);
  const merged = {
    ...newest,
    plants,
    journal,
    propagationReceipts,
    showEntries,
  };
  return JSON.stringify(merged) === JSON.stringify(base) ? base : merged;
}
