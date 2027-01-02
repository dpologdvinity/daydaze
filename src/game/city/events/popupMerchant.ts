// The traveling merchant's shared rotation of discounted wardrobe finds.
// Stock is personal and never depleted by other players; purchases reuse the
// existing thrift wallet/ownership rules and the live city join-radius check.
import {
  buyItem,
  thriftFind,
  type PurchaseResult,
  type Wallet,
} from "../../economy/shop.ts";
import type { Vec2 } from "../../core/walk.ts";
import { cityEventAt, canJoin } from "./cityEvents.ts";
import { POPUP_KINDS } from "./popups.ts";

/** Treat each merchant visit as its own thrift rotation, independent of date. */
export function popupStock(slot: number) {
  return thriftFind(Math.floor(slot / POPUP_KINDS.length));
}

export function buyPopupItem(
  wallet: Wallet,
  slot: number,
  id: string,
  at: Vec2,
  t: number,
): PurchaseResult {
  const live = cityEventAt("traveling-merchant", t);
  if (
    !live ||
    live.slot !== slot ||
    !canJoin(live, at) ||
    popupStock(slot).id !== id
  )
    return { ok: false, reason: "unknown" };
  return buyItem(wallet, id, "thrift", Math.floor(slot / POPUP_KINDS.length));
}
