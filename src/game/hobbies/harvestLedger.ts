// Harvest receipts for the farm and community garden. Every planting has a
// stable identity (its plot and planted time), so a harvest seen by two tabs or
// devices, or retried after a failed save, is paid into the stock exactly once
// and consumes its plot exactly once. Generic over the venue's crop ids and plot
// type, so the farm and the garden share it. Pure; receipts come from saves and
// are cleaned by cleanReceipts.
import { isRecord } from "../core/typed.ts";

/**
 * Proof of one harvest. `plot` and `plantedAt` (epoch ms) together identify the
 * planting; `yield` is how much stock it paid.
 */
export type HarvestReceipt<T extends string> = {
  plot: number;
  plantedAt: number;
  crop: T;
  yield: number;
};

/** Receipts kept per venue. Each plot always keeps its latest receipt, and
 * anything planted at or before it is settled, so an old device cannot replay
 * a harvest after older receipts are dropped. */
export const MAX_RECEIPTS = 32;
/** Largest yield a receipt may claim (bounds a tampered save). */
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

/**
 * Trims receipts to MAX_RECEIPTS: each plot's latest is always kept (even past
 * the cap), then the newest others fill the rest. Returned oldest first.
 */
function newest<T extends string>(
  receipts: readonly HarvestReceipt<T>[],
): HarvestReceipt<T>[] {
  const byAge = [...receipts].sort(
    (a, b) => b.plantedAt - a.plantedAt || b.plot - a.plot,
  );
  const latest = new Set<HarvestReceipt<T>>();
  const seenPlots = new Set<number>();
  for (const receipt of byAge)
    if (!seenPlots.has(receipt.plot)) {
      seenPlots.add(receipt.plot);
      latest.add(receipt);
    }
  const kept = new Set(latest);
  for (const receipt of byAge) {
    if (kept.size >= MAX_RECEIPTS) break;
    kept.add(receipt);
  }
  return [...kept].sort((a, b) => a.plantedAt - b.plantedAt || a.plot - b.plot);
}

/**
 * Keep valid receipts for known crops (`ids`) and plots below `plotCount`, one
 * per planting (the larger yield wins a duplicate; yields capped at MAX_YIELD),
 * newest 32.
 */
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

/**
 * The `plantedAt` of the latest harvested planting on a plot (0 if none);
 * plantings on one plot are sequential, so everything planted at or before it
 * is settled.
 */
function lastDone<T extends string>(
  receipts: readonly HarvestReceipt<T>[],
  plot: number,
): number {
  return Math.max(
    0,
    ...receipts.filter((r) => r.plot === plot).map((r) => r.plantedAt),
  );
}

/**
 * Fold `incoming` into `base`. Receipts base has not seen add their yield to
 * its stock and clear their plot; a receipt both have seen converges on the
 * larger yield; a planting base never saw fills an empty plot. Returns `base`
 * itself when nothing changed. Stock added is capped by what `incoming` still
 * holds. `clear` empties a plot (supplied by the venue). A plot both sides
 * have planted keeps base's but takes the incoming watering time if base's
 * is unwatered.
 */
export function mergeLedger<T extends string, P extends LedgerPlot<T>>(
  base: LedgerSide<T, P>,
  incoming: LedgerSide<T, P>,
  clear: (plot: P) => P,
): LedgerSide<T, P> {
  const byKey = new Map(
    base.receipts.map((r) => [`${r.plot}:${r.plantedAt}`, r]),
  );
  const extra = new Map<T, number>();
  let changed = false;
  for (const receipt of incoming.receipts) {
    const key = `${receipt.plot}:${receipt.plantedAt}`;
    const prior = byKey.get(key);
    if (!prior && receipt.plantedAt <= lastDone(base.receipts, receipt.plot))
      continue;
    const more = receipt.yield - (prior?.yield ?? 0);
    if (prior && more <= 0) continue;
    extra.set(receipt.crop, (extra.get(receipt.crop) ?? 0) + more);
    byKey.set(key, receipt);
    changed = true;
  }
  const receipts = changed ? newest([...byKey.values()]) : base.receipts;
  // Credit no more than the incoming side still holds: produce it sold or
  // cooked before this merge must not come back, and its coins are merged
  // separately.
  const stock = { ...base.stock };
  for (const [crop, more] of extra)
    stock[crop] += Math.min(more, incoming.stock[crop]);
  const done = (plot: number, plantedAt: number) =>
    byKey.has(`${plot}:${plantedAt}`) || plantedAt <= lastDone(receipts, plot);
  const plots = base.plots.map((own, index) => {
    let plot = own;
    if (plot.crop !== null && byKey.has(`${index}:${plot.plantedAt}`))
      plot = clear(plot);
    const other = incoming.plots[index];
    if (!other || other.crop === null) return plot;
    if (plot.crop === null) return done(index, other.plantedAt) ? plot : other;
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
