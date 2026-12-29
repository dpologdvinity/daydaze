// Delivery orders: a menu item, a clock and a courier timer. Pure, so the
// phone app and tests share one rule. The courier's arrival is the toast.
import { spend } from "../economy/wallet.ts";
import { menuItemById } from "./venues.ts";

/** How long the courier takes, in seconds of real time. */
export const DELIVERY_SECONDS = 20;

let nextOrderSeq = 0;

function makeOrderId(itemId: string, now: number, suffix?: string): string {
  const unique =
    suffix ??
    (typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${nextOrderSeq++}`);
  return `${itemId}@${now}-${unique}`;
}

/** A placed order; times are epoch milliseconds from the caller's clock. */
export type Order = {
  id: string;
  itemId: string;
  placedAt: number;
  dueAt: number;
};

export type OrderResult =
  | { ok: true; order: Order; coins: number }
  | { ok: false; reason: "unknown" | "funds" };

/** Starts an order for `itemId`, or returns undefined for an unknown item. */
export function placeOrder(
  itemId: string,
  now: number,
  idSuffix?: string,
): Order | undefined {
  if (!menuItemById(itemId)) return undefined;
  return {
    id: makeOrderId(itemId, now, idSuffix),
    itemId,
    placedAt: now,
    dueAt: now + DELIVERY_SECONDS * 1000,
  };
}

/** Validates the item and debits its price from `coins` using the shared wallet rule. */
export function orderWithWallet(
  coins: number,
  itemId: string,
  now: number,
  idSuffix?: string,
): OrderResult {
  const found = menuItemById(itemId);
  if (!found) return { ok: false, reason: "unknown" };
  const nextCoins = spend(coins, found.item.price);
  if (nextCoins === null) return { ok: false, reason: "funds" };
  return {
    ok: true,
    order: {
      id: makeOrderId(itemId, now, idSuffix),
      itemId,
      placedAt: now,
      dueAt: now + DELIVERY_SECONDS * 1000,
    },
    coins: nextCoins,
  };
}

/** True once the courier timer has run out. */
export function isDelivered(order: Order, now: number): boolean {
  return now >= order.dueAt;
}

/** 0 when placed, 1 once delivered, never outside that range. */
export function deliveryProgress(order: Order, now: number): number {
  const span = order.dueAt - order.placedAt;
  const done = (now - order.placedAt) / span;
  return Math.min(1, Math.max(0, done));
}
