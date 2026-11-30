// The shop dialog opened through shopRequest: the day's stock with buy and wear
// buttons, plus the shoplifting flow (pocket, watchers, suspicion, walk out or
// run) for shops that have lift rules. Shoplifting rules live in
// src/game/crime/; this panel steps them and reports escapes and arrests to the
// caller.

import { useEffect, useRef, useState, type JSX } from "react";
import type { Look } from "../../game/look.ts";
import {
  itemLabel,
  itemsIn,
  wearItem,
  type PurchaseResult,
  type ShopId,
  type ShopItem,
} from "../../game/shop.ts";
import { dayOf } from "../../game/challenges.ts";
import { FURNITURE_CATALOG, type FurnitureId } from "../../game/home/decor.ts";
import {
  FURNITURE_PRICES,
  THRIFT_FURNITURE,
  ownedCount,
  type FurnitureBuy,
  type Stash,
} from "../../game/home/stash.ts";
import { liftStore, recognized, startLift } from "../../game/crime/lift.ts";
import { isBanned, type CrimeSave } from "../../game/crime/record.ts";
import {
  stepStealth,
  SUSPICION_MAX,
  watchersFacing,
  isWatching,
  type Action,
  type Stealth,
} from "../../game/crime/shoplift.ts";
import type { Caught } from "./ShopliftPanel.tsx";
import { closeShop, shopRequest } from "./shopRequest.ts";

const MOVES: readonly { action: Action; label: string }[] = [
  { action: "browse", label: "Browse a moment" },
  { action: "pocket", label: "Pocket it" },
  { action: "walk-out", label: "Walk out" },
  { action: "run", label: "Run for it" },
];

/**
 * A shop's counter: what it sells, at what price, a button to buy each and
 * to put on what you own. Where there's stock on the shelves, a Pocket button
 * starts a lift: the clerk, guards and cameras turn by turns (shoplift.ts);
 * pocket while nobody faces you, then walk out. Get away and it's yours,
 * tagged stolen; get caught and the arrest plays out. Closes on Escape.
 */
export function ShopPanel({
  coins,
  wardrobe,
  look,
  setLook,
  onBuy,
  stash,
  onBuyFurniture,
  crime,
  onSteal,
  onCaught,
}: {
  coins: number;
  wardrobe: readonly string[];
  look: Look;
  setLook: (look: Look) => void;
  onBuy: (id: string, store: ShopId, day: number) => PurchaseResult;
  stash: Stash;
  onBuyFurniture: (id: FurnitureId) => FurnitureBuy;
  crime: CrimeSave;
  onSteal: (id: string, storeId: string) => void;
  onCaught: (caught: Caught) => void;
}): JSX.Element | null {
  const { open, name } = shopRequest.use();
  const [note, setNote] = useState("");
  const [lift, setLift] = useState<{ item: ShopItem; state: Stealth } | null>(
    null,
  );
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const returnFocus =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    setNote("");
    setLift(null);
    panel.current?.querySelector("button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeShop();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [open]);
  if (!open) return null;
  const now = Date.now();
  const day = dayOf(now);
  const store = liftStore(open);
  const banned = store !== null && isBanned(crime, store.id, now);
  const known = recognized(crime, look, open, day);

  const step = (action: Action) => {
    if (!lift || !store) return;
    const state = stepStealth(store, lift.state, action);
    setLift({ ...lift, state });
    if (state.outcome === "escaped") {
      onSteal(lift.item.id, store.id);
      setLook(wearItem(look, lift.item));
      setNote(
        `You walked out with ${itemLabel(lift.item)}. Nobody stopped you.`,
      );
    } else if (state.outcome === "stopped") {
      closeShop();
      onCaught({ store, price: lift.item.price });
    } else if (state.outcome === "left") setNote("You put it back.");
  };

  const wear = (item: ShopItem) => {
    setLook(wearItem(look, item));
    setNote(`Wearing ${itemLabel(item)}.`);
  };
  const buy = (item: ShopItem) => {
    const r = onBuy(item.id, open, day);
    if (r.ok) {
      setLook(wearItem(look, item));
      setNote(`${itemLabel(item)} is yours, and you're wearing it.`);
    } else
      setNote(
        r.reason === "broke"
          ? `${itemLabel(item)} is ${item.price} coins: you have ${coins}.`
          : "You already own that.",
      );
  };
  const buyFurniture = (id: FurnitureId) => {
    const { name: label } = FURNITURE_CATALOG[id];
    const r = onBuyFurniture(id);
    if (r.ok) setNote(`${label} is yours. Place it from your apartment.`);
    else
      setNote(
        r.reason === "broke"
          ? `${label} is ${FURNITURE_PRICES[id]} coins: you have ${coins}.`
          : "You can't carry any more of those.",
      );
  };
  return (
    <div
      className="shop-backdrop"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && closeShop()}
    >
      <div ref={panel} className="shop-panel" role="dialog" aria-label={name}>
        <div className="shop-head">
          <h2>{name}</h2>
          <span className="shop-coins">{coins} coins</span>
          <button type="button" onClick={closeShop}>
            Close
          </button>
        </div>
        {banned && (
          <p className="shop-note" role="status">
            You're banned from here until tomorrow.
          </p>
        )}
        {known && !lift && (
          <p className="shop-note">
            The clerk eyes your {itemLabel(known)}: &ldquo;That looks like one
            of ours.&rdquo;
          </p>
        )}
        {lift && store && (
          <section aria-label={`Lifting ${itemLabel(lift.item)}`}>
            <p>
              {itemLabel(lift.item)}. Watching you now:{" "}
              {watchersFacing(store, lift.state.beat)} of{" "}
              {store.watchers.length}.
            </p>
            <ul className="shop-watchers" aria-label="Who's looking">
              {store.watchers.map((w, i) => {
                const looking = isWatching(w, lift.state.beat);
                return (
                  <li key={i} data-looking={looking}>
                    {looking ? "👁" : "🙈"} The {w.kind}:{" "}
                    {looking ? "looking" : "away"}
                  </li>
                );
              })}
            </ul>
            <p className="shop-note">
              Pocket it while nobody&rsquo;s watching, then walk out calmly.
            </p>
            <div
              role="meter"
              aria-label="Suspicion"
              aria-valuemin={0}
              aria-valuemax={SUSPICION_MAX}
              aria-valuenow={Math.round(lift.state.suspicion)}
              className="suspicion"
            >
              <span
                style={{ width: `${Math.min(100, lift.state.suspicion)}%` }}
              />
            </div>
            <div className="shop-lift">
              {lift.state.outcome === "playing" ? (
                MOVES.filter(
                  (m) => m.action !== "pocket" || !lift.state.pocketed,
                ).map((m) => (
                  <button
                    key={m.action}
                    type="button"
                    onClick={() => step(m.action)}
                  >
                    {m.label}
                  </button>
                ))
              ) : (
                <button type="button" onClick={() => setLift(null)}>
                  Back to the shelves
                </button>
              )}
            </div>
          </section>
        )}
        {!lift && (
          <ul className="shop-items">
            {itemsIn(open, day).map((item) => {
              const owned = wardrobe.includes(item.id);
              return (
                <li key={item.id}>
                  <span className="shop-name">{itemLabel(item)}</span>
                  <span className="shop-price">
                    {owned ? "Owned" : `${item.price} coins`}
                  </span>
                  {owned ? (
                    <button type="button" onClick={() => wear(item)}>
                      Wear
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={banned}
                        onClick={() => buy(item)}
                      >
                        Buy
                      </button>
                      {store && (
                        <button
                          type="button"
                          className="shop-pocket"
                          disabled={banned}
                          aria-label={`Pocket ${itemLabel(item)}`}
                          onClick={() => {
                            setNote("");
                            setLift({ item, state: startLift(known !== null) });
                          }}
                        >
                          Pocket
                        </button>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {!lift && open === "thrift" && (
          <ul className="shop-items" aria-label="Furniture">
            {THRIFT_FURNITURE.map((id) => (
              <li key={id}>
                <span className="shop-name">{FURNITURE_CATALOG[id].name}</span>
                <span className="shop-price">
                  {FURNITURE_PRICES[id]} coins
                  {ownedCount(stash, id) > 0
                    ? ` (own ${ownedCount(stash, id)})`
                    : ""}
                </span>
                <button
                  type="button"
                  disabled={banned}
                  aria-label={`Buy ${FURNITURE_CATALOG[id].name}`}
                  onClick={() => buyFurniture(id)}
                >
                  Buy
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="shop-note" role="status">
          {note}
        </p>
      </div>
    </div>
  );
}
