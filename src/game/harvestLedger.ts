// Harvest receipts for the farm and community garden. Every planting has a
// stable identity (its plot and planted time), so a harvest seen by two tabs or
// devices, or retried after a failed save, is paid into the stock exactly once
// and consumes its plot exactly once.
import { isRecord } from "./typed.ts";

export type HarvestReceipt<T extends string> = {
  plot: number;
  plantedAt: number;
  crop: T;
  yield: number;
};

/** Receipts kept per venue. A full ledger treats anything planted at or before
 * its oldest receipt as already settled, so an old device cannot replay it. */
export const MAX_RECEIPTS = 32;
const MAX_YIELD = 1000;

/** The plot fields the ledger reads; the venue supplies its own plot type. */
type LedgerPlot<T extends string> = {
  crop: T | null;
  plantedAt: number;
  wateredAt: number | null;
};

/** One venue's plots, stock and receipts, as the merge sees them. */
export type LedgerSide<T extends string, P extends LedgerPlot<T>> = {
  plots: P[];
  stock: Record<T, number>;
  receipts: readonly HarvestReceipt<T>[];
};

function newest<T extends string>(
  receipts: readonly HarvestReceipt<T>[],
): HarvestReceipt<T>[] {
  return [...receipts]
    .sort((a, b) => a.plantedAt - b.plantedAt || a.plot - b.plot)
    .slice(-MAX_RECEIPTS);
}

/** Keep valid receipts for known crops, one per planting, newest 32. */
export function cleanReceipts<T extends string>(
  value: unknown,
  ids: readonly T[],
  plotCount: number,
): HarvestReceipt<T>[] {
  if (!Array.isArray(value)) return [];
  const seen = new Map<string, HarvestReceipt<T>>();
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const { plot, plantedAt, crop, yield: count } = entry;
    const known = ids.find((id) => id === crop);
    if (
      known === undefined ||
      typeof plot !== "number" ||
      !Number.isInteger(plot) ||
      plot < 0 ||
      plot >= plotCount ||
      typeof plantedAt !== "number" ||
      !Number.isSafeInteger(plantedAt) ||
      plantedAt <= 0 ||
      typeof count !== "number" ||
      !Number.isSafeInteger(count) ||
      count < 0
    )
      continue;
    const receipt = {
      plot,
      plantedAt,
      crop: known,
      yield: Math.min(MAX_YIELD, count),
    };
    const key = `${plot}:${plantedAt}`;
    const prior = seen.get(key);
    if (!prior || prior.yield < receipt.yield) seen.set(key, receipt);
  }
  return newest([...seen.values()]);
}

/** Add this harvest's receipt, replacing one for the same planting. */
export function addReceipt<T extends string>(
  receipts: readonly HarvestReceipt<T>[],
  receipt: HarvestReceipt<T>,
): HarvestReceipt<T>[] {
  return newest([
    ...receipts.filter(
      (r) => r.plot !== receipt.plot || r.plantedAt !== receipt.plantedAt,
    ),
    receipt,
  ]);
}

/** Planted times at or below this are settled when the ledger is full. */
function settledThrough<T extends string>(
  receipts: readonly HarvestReceipt<T>[],
): number {
  return receipts.length < MAX_RECEIPTS
    ? 0
    : Math.min(...receipts.map((r) => r.plantedAt));
}

/**
 * Fold `incoming` into `base`. Receipts base has not seen add their yield to
 * its stock and clear their plot; a receipt both have seen converges on the
 * larger yield; a planting base never saw fills an empty plot. Returns `base`
 * itself when nothing changed.
 */
export function mergeLedger<T extends string, P extends LedgerPlot<T>>(
  base: LedgerSide<T, P>,
  incoming: LedgerSide<T, P>,
  clear: (plot: P) => P,
): LedgerSide<T, P> {
  const settled = settledThrough(base.receipts);
  const byKey = new Map(
    base.receipts.map((r) => [`${r.plot}:${r.plantedAt}`, r]),
  );
  const stock = { ...base.stock };
  let changed = false;
  for (const receipt of incoming.receipts) {
    const key = `${receipt.plot}:${receipt.plantedAt}`;
    const prior = byKey.get(key);
    if (!prior && receipt.plantedAt <= settled) continue;
    const extra = receipt.yield - (prior?.yield ?? 0);
    if (prior && extra <= 0) continue;
    stock[receipt.crop] += extra;
    byKey.set(key, receipt);
    changed = true;
  }
  const receipts = changed ? newest([...byKey.values()]) : base.receipts;
  const floor = settledThrough(receipts);
  const done = (plot: number, plantedAt: number) =>
    byKey.has(`${plot}:${plantedAt}`) || (floor > 0 && plantedAt <= floor);
  const lastDone = (plot: number) =>
    Math.max(
      floor,
      ...receipts.filter((r) => r.plot === plot).map((r) => r.plantedAt),
    );
  const plots = base.plots.map((own, index) => {
    let plot = own;
    if (plot.crop !== null && done(index, plot.plantedAt)) plot = clear(plot);
    const other = incoming.plots[index];
    if (!other || other.crop === null) return plot;
    if (plot.crop === null) {
      return other.plantedAt > lastDone(index) && !done(index, other.plantedAt)
        ? other
        : plot;
    }
    return plot.crop === other.crop &&
      plot.plantedAt === other.plantedAt &&
      plot.wateredAt === null &&
      other.wateredAt !== null
      ? { ...plot, wateredAt: other.wateredAt }
      : plot;
  });
  const plotsChanged = plots.some((plot, index) => plot !== base.plots[index]);
  if (!changed && !plotsChanged) return base;
  return {
    plots: plotsChanged ? plots : base.plots,
    stock: changed ? stock : base.stock,
    receipts,
  };
}
