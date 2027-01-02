// Property catalog and the first playable ownership upgrade. The free rental
// stays usable; later house and penthouse layouts are concepts until built.
import {
  applyHoldingAction,
  HOLDINGS,
  type HoldingsState,
} from "../economy/holdings.ts";
import { FURNITURE_IDS } from "./decor.ts";
import type { Stash } from "./stash.ts";

/** The three home tiers in the existing property price table. */
export const PROPERTY_IDS = ["apartment", "house", "penthouse"] as const;
type PropertyId = (typeof PROPERTY_IDS)[number];

/** Purchasers receive these existing, placeable pieces as a minimum stock. */
const OWNER_FURNISHINGS = ["sofa-corner", "wall-neon", "rug-round"] as const;

type PropertyWallet = { holdings?: HoldingsState; coins: number; stash: Stash };

/** Restore the owner's starter package without stacking grants on reload. */
export function withOwnerFurnishings(
  stash: Stash,
  holdings: HoldingsState | undefined,
): Stash {
  if (!holdings?.apartment) return stash;
  let result = stash;
  for (const id of OWNER_FURNISHINGS) {
    if ((result[id] ?? 0) >= 1) continue;
    if (result === stash) result = { ...stash };
    result[id] = 1;
  }
  return result;
}

/** Reapply a newly purchased owner's furnishings to a fetched same-profile
 * stash. Carry local edits to individual items, while preserving unrelated
 * cloud stock and treating the package as one idempotent grant.
 */
export function mergePropertyFurnishings(
  base: PropertyWallet,
  current: PropertyWallet,
  cloud: PropertyWallet,
): Stash {
  const granted = withOwnerFurnishings(base.stash, current.holdings);
  const local = withOwnerFurnishings(current.stash, current.holdings);
  const remote = withOwnerFurnishings(cloud.stash, current.holdings);
  let merged = remote;
  for (const id of FURNITURE_IDS) {
    const count = local[id];
    if (count === granted[id] || count === remote[id]) continue;
    if (merged === remote) merged = { ...remote };
    if (count === undefined) delete merged[id];
    else merged[id] = count;
  }
  return merged;
}

/** Wallet comparison for a real or planned property; the latter can't be purchased yet. */
export function propertyOffer(
  id: PropertyId,
  save: Pick<PropertyWallet, "holdings" | "coins">,
) {
  const owned = !!save.holdings?.[id];
  const price = HOLDINGS[id].price;
  const remaining = owned ? 0 : Math.max(0, price - save.coins);
  return {
    price,
    remaining,
    owned,
    canBuy: id === "apartment" && !owned && remaining === 0,
  };
}

/** Buy the apartment and the owner furnishings atomically in the same save. */
export function purchaseApartment<T extends PropertyWallet>(
  save: T,
  now: number,
): T | null {
  const result = applyHoldingAction(
    save.holdings ?? {},
    save.coins,
    { type: "buy", id: "apartment" },
    now,
  );
  if (result.failure) return null;
  return {
    ...save,
    holdings: result.state,
    coins: result.coins,
    stash: withOwnerFurnishings(save.stash, result.state),
  };
}

/** Preserve a paid apartment if another same-profile snapshot predates it.
 * The older snapshot has not debited the purchase, so debit it once while
 * adopting ownership. A later retry sees ownership and preserves its balance.
 */
export function mergeApartmentOwnership<T extends PropertyWallet>(
  base: T,
  incoming: PropertyWallet,
): T {
  if (base.holdings?.apartment || !incoming.holdings?.apartment) return base;
  const holdings = { ...base.holdings, apartment: incoming.holdings.apartment };
  return {
    ...base,
    holdings,
    coins: Math.max(0, base.coins - HOLDINGS.apartment.price),
    stash: withOwnerFurnishings(base.stash, holdings),
  };
}
