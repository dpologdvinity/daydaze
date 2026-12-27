// The private apartment's two-pot hobby and atomic pouch harvest transitions.
import { allows, type ContentTier } from "../core/age.ts";
import { BASE_STRAINS, type Strain } from "../effects/substances.ts";
import { addItem, type Inventory } from "../economy/inventory.ts";
import { spend } from "../economy/wallet.ts";

export const GROW_SEED_PRICE = 8;
export const GROW_WAIT_MS = 90_000;
export const GROW_WILT_MS = 24 * 60 * 60 * 1000;
export const GROW_YIELD = 2;

export type GrowPlot = {
  strain: Strain;
  plantedAt: number;
  firstWaterAt: number | null;
  wateredAt: number | null;
};
export type GrowSave = (GrowPlot | null)[];
export type GrowWallet = {
  grow: GrowSave;
  coins: number;
  inventory: Inventory;
};
export type GrowAction =
  | { kind: "plant"; plot: number; strain: Strain }
  | { kind: "water" | "harvest"; plot: number };

type GrowStage = "empty" | "unwatered" | "growing" | "ready" | "wilted";

export function emptyGrow(): GrowSave {
  return [null, null];
}

function isTime(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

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

/** Always two pots. Old saves have no grow hobby yet. */
export function cleanGrow(raw: unknown): GrowSave {
  return Array.isArray(raw)
    ? [cleanPlot(raw[0]), cleanPlot(raw[1])]
    : emptyGrow();
}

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

/** A single change of the wallet, plot and pouch, or no change at all. */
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
  const inventory = addItem(
    state.inventory,
    `joint-${plot.strain}`,
    GROW_YIELD,
  );
  if (!inventory) return null;
  grow[action.plot] = null;
  return { ...state, grow, inventory };
}
