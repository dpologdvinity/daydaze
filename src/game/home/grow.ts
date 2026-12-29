// The private apartment's two-pot grow hobby and atomic pouch harvest
// transitions. Adult content: every action is gated on the "drugs" content tier
// (see ../core/age.ts), and a plot is only changed together with the wallet and
// inventory it pays into or out of, so a failure changes nothing. Pure; times
// are epoch milliseconds the caller supplies.
import { allows, type ContentTier } from "../core/age.ts";
import { BASE_STRAINS, type Strain } from "../effects/substances.ts";
import { addItem, type Inventory } from "../economy/inventory.ts";
import { spend } from "../economy/wallet.ts";

/** Coins a seed costs to plant. */
export const GROW_SEED_PRICE = 8;
/** Time from the first watering until a plant is ready, ms (90 s). */
export const GROW_WAIT_MS = 90_000;
/** A plant left this long without water (from planting if never watered) wilts, ms (24 h). */
export const GROW_WILT_MS = 24 * 60 * 60 * 1000;
/** Pouch items one harvest yields. */
export const GROW_YIELD = 2;

/**
 * One planted pot. `firstWaterAt` starts the growth timer and `wateredAt` is
 * the latest watering; both are null until watered, and then both are set with
 * plantedAt <= firstWaterAt <= wateredAt (cleanPlot enforces this on load).
 */
export type GrowPlot = {
  strain: Strain;
  plantedAt: number;
  firstWaterAt: number | null;
  wateredAt: number | null;
};
/** The two pots by index; null is an empty pot. */
export type GrowSave = (GrowPlot | null)[];
/** The slice of player state a grow action may change. */
export type GrowWallet = {
  grow: GrowSave;
  coins: number;
  inventory: Inventory;
};
/** Plant a strain in an empty pot, or water or harvest a planted one. */
export type GrowAction =
  | { kind: "plant"; plot: number; strain: Strain }
  | { kind: "water" | "harvest"; plot: number };

/** Where a pot is in its life; wilted overrides the other planted stages. */
type GrowStage = "empty" | "unwatered" | "growing" | "ready" | "wilted";

/** Two empty pots. */
export function emptyGrow(): GrowSave {
  return [null, null];
}

/** A positive whole-number epoch ms, the only form of time a save may hold. */
function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/**
 * A plot from untrusted save data, or null (an empty pot) if it is malformed:
 * unknown strain, bad times, or watering times out of order. Both watering
 * fields must be null together or set together.
 */
function cleanPlot(raw: unknown): GrowPlot | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return null;
  const fields = new Map<string, unknown>(Object.entries(raw));
  const strain = BASE_STRAINS.find((id) => id === fields.get("strain"));
  const plantedAt = fields.get("plantedAt");
  const firstWaterAt = fields.get("firstWaterAt");
  const wateredAt = fields.get("wateredAt");
  if (!strain || !isTime(plantedAt)) return null;
  if (firstWaterAt === null && wateredAt === null)
    return { strain, plantedAt, firstWaterAt, wateredAt };
  if (
    !isTime(firstWaterAt) ||
    !isTime(wateredAt) ||
    firstWaterAt < plantedAt ||
    wateredAt < firstWaterAt
  )
    return null;
  return { strain, plantedAt, firstWaterAt, wateredAt };
}

/** Always two pots. Old saves have no grow hobby yet, so anything but an array gives empty pots. */
export function cleanGrow(raw: unknown): GrowSave {
  return Array.isArray(raw)
    ? [cleanPlot(raw[0]), cleanPlot(raw[1])]
    : emptyGrow();
}

/**
 * The stage of a pot at `now`, and the ms left until it is ready: the full
 * GROW_WAIT_MS before the first watering, counting down after it, 0 once ready.
 * A pot wilts when GROW_WILT_MS passes without water (the wilted stage still
 * reports the countdown it would have had).
 */
export function growStatus(
  plot: GrowPlot | null,
  now: number,
): { stage: GrowStage; remainingMs: number } {
  if (!plot) return { stage: "empty", remainingMs: 0 };
  const remainingMs =
    plot.firstWaterAt === null
      ? GROW_WAIT_MS
      : Math.min(
          GROW_WAIT_MS,
          Math.max(0, GROW_WAIT_MS - (now - plot.firstWaterAt)),
        );
  if (now - (plot.wateredAt ?? plot.plantedAt) >= GROW_WILT_MS)
    return { stage: "wilted", remainingMs };
  if (plot.firstWaterAt === null) return { stage: "unwatered", remainingMs };
  return { stage: remainingMs === 0 ? "ready" : "growing", remainingMs };
}

/**
 * A single change of the wallet, plot and pouch, or null for no change at all:
 * wrong content tier, a bad `now` or plot index, a clock that moved backwards,
 * planting in a used pot or without the coins, harvesting before ready, or a
 * full inventory. Watering is always allowed on a planted pot and revives a
 * wilted one. Returns a new state; `state` is never mutated.
 */
export function growAction(
  tier: ContentTier,
  state: GrowWallet,
  action: GrowAction,
  now: number,
): GrowWallet | null {
  if (!allows(tier, "drugs") || !isTime(now)) return null;
  const plot = state.grow[action.plot];
  if (plot === undefined) return null;
  const grow = [...state.grow];
  if (action.kind === "plant") {
    if (plot || !BASE_STRAINS.some((strain) => strain === action.strain))
      return null;
    const coins = spend(state.coins, GROW_SEED_PRICE);
    if (coins === null) return null;
    grow[action.plot] = {
      strain: action.strain,
      plantedAt: now,
      firstWaterAt: null,
      wateredAt: null,
    };
    return { ...state, grow, coins };
  }
  if (!plot || now < (plot.wateredAt ?? plot.plantedAt)) return null;
  if (action.kind === "water") {
    grow[action.plot] = {
      ...plot,
      firstWaterAt: plot.firstWaterAt ?? now,
      wateredAt: now,
    };
    return { ...state, grow };
  }
  if (growStatus(plot, now).stage !== "ready") return null;
  // Harvest: the yield is a stack of `joint-<strain>` pouch items.
  const inventory = addItem(
    state.inventory,
    `joint-${plot.strain}`,
    GROW_YIELD,
  );
  if (!inventory) return null;
  grow[action.plot] = null;
  return { ...state, grow, inventory };
}
