// Three offline interior design briefs, inventory-safe submission and a bounded
// portfolio of the player's own validated before/after floor plans.
import {
  FURNITURE_IDS,
  validateFurniture,
  type Furniture,
  type FurnitureId,
} from "./decor.ts";
import type { HomeSave } from "./home.ts";
import type { Stash } from "./stash.ts";
import { isRecord } from "../core/typed.ts";

export const DESIGN_IDS = ["lounge", "retreat", "studio"] as const;
export type DesignId = (typeof DESIGN_IDS)[number];
type Brief = {
  title: string;
  requirements: readonly [string, string, string];
  feature: readonly FurnitureId[];
  accessory: readonly FurnitureId[];
  tint: number;
};
export const DESIGN_BRIEFS: Record<DesignId, Brief> = {
  lounge: {
    title: "Rose-hour lounge",
    requirements: ["Seating", "A floor or desk lamp", "Pink velvet seating"],
    feature: ["sofa", "sofa-small", "sofa-corner", "armchair"],
    accessory: ["lamp", "lamp-desk"],
    tint: 1,
  },
  retreat: {
    title: "Quiet cream retreat",
    requirements: ["A bed", "A living plant", "Cream bedding"],
    feature: ["bed", "bed-single"],
    accessory: ["plant", "plant-tall"],
    tint: 2,
  },
  studio: {
    title: "Teal creative studio",
    requirements: ["A table or desk", "A record shelf", "Teal table or desk"],
    feature: ["table", "table-small", "desk"],
    accessory: ["bookshelf"],
    tint: 3,
  },
};
export type DesignDraft = {
  id: DesignId;
  before: readonly Furniture[];
  after: readonly Furniture[];
};
export type DesignPortfolio = Partial<Record<DesignId, DesignDraft>>;

/** Each brief has three independent, legible criteria, with no purchase requirement. */
export function designFeedback(
  id: DesignId,
  pieces: readonly Furniture[],
): readonly [boolean, boolean, boolean] {
  const brief = DESIGN_BRIEFS[id];
  return [
    pieces.some((p) => brief.feature.includes(p.id)),
    pieces.some((p) => brief.accessory.includes(p.id)),
    pieces.some(
      (p) => brief.feature.includes(p.id) && p.variant === brief.tint,
    ),
  ];
}

/** The grid's validator drops collisions, unknown ids and invalid cells.
 * Reject the entire submission if any requested piece was dropped. */
function cleanPlan(value: unknown): Furniture[] | null {
  if (!Array.isArray(value) || value.length > 48 + 8) return null;
  const plan = validateFurniture(value);
  return plan.length === value.length ? plan : null;
}

/** Compare layout content independently of placement order and omitted zero looks. */
export function sameDesign(
  a: readonly Furniture[],
  b: readonly Furniture[],
): boolean {
  const keys = (pieces: readonly Furniture[]) =>
    pieces
      .map((p) => JSON.stringify([p.id, ...p.cell, p.rotation, p.variant ?? 0]))
      .sort();
  return JSON.stringify(keys(a)) === JSON.stringify(keys(b));
}

/** Only completed plans with actual changes and all criteria belong in the portfolio. */
export function cleanDesignPortfolio(
  value: unknown,
): DesignPortfolio | undefined {
  if (!isRecord(value)) return undefined;
  const book: DesignPortfolio = {};
  for (const id of DESIGN_IDS) {
    const entry = value[id];
    if (!isRecord(entry) || entry.id !== id) continue;
    const before = cleanPlan(entry.before),
      after = cleanPlan(entry.after);
    if (
      !before ||
      !after ||
      sameDesign(before, after) ||
      !designFeedback(id, after).every(Boolean)
    )
      continue;
    book[id] = { id, before, after };
  }
  return DESIGN_IDS.some((id) => book[id]) ? book : undefined;
}

/** Keep the first accepted plan per brief, merging missing records from the same profile. */
export function mergeDesignPortfolios(
  base: DesignPortfolio | undefined,
  incoming: DesignPortfolio | undefined,
): DesignPortfolio | undefined {
  if (!base) return incoming;
  if (!incoming) return base;
  const additions = DESIGN_IDS.filter((id) => !base[id] && incoming[id]);
  if (!additions.length) return base;
  return { ...incoming, ...base };
}

/** A portfolio claim must be possible with the player's current owned pieces.
 * Inventory is client-owned for ordinary furnishing, but the server checks
 * this criterion before granting the account's once-only Fame milestone. */
export function ownsDesign(
  stash: Stash,
  pieces: readonly Furniture[],
): boolean {
  return FURNITURE_IDS.every(
    (id) => pieces.filter((p) => p.id === id).length <= (stash[id] ?? 0),
  );
}

/** Acceptance is atomic: the owner must still have the exact original layout
 * and sufficient current inventory. Only an explicit accepted draft changes home. */
export function submitDesign(
  home: HomeSave,
  stash: Stash,
  portfolio: DesignPortfolio | undefined,
  draft: DesignDraft,
): { home: HomeSave; portfolio: DesignPortfolio } | null {
  const plan = cleanDesignPortfolio({ [draft.id]: draft })?.[draft.id];
  if (!plan || !sameDesign(home.furniture, plan.before)) return null;
  if (!ownsDesign(stash, plan.after)) return null;
  return {
    home: { ...home, furniture: [...plan.after] },
    portfolio: { ...portfolio, [draft.id]: portfolio?.[draft.id] ?? plan },
  };
}
