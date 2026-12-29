// The shop dialog opened through shopRequest: the day's stock with buy and wear
// buttons, plus the shoplifting flow (pocket, watchers, suspicion, walk out or
// run) for shops that have lift rules. Shoplifting rules live in
// src/game/crime/; this panel steps them and reports escapes and arrests to the
// caller. Mounted by `ShopPanelGate` in `hud/Overlay.tsx`, which also owns the
// Escape key; `shopRequest` (`../state/shopRequest.ts`) says which counter is
// open and its opening-hours service. The practice shelf in the apartment is
// the separate `ShopliftPanel.tsx`.

import { useEffect, useRef, useState, type JSX } from "react";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import type { Look } from "../../../game/avatar/look.ts";
import {
  itemLabel,
  itemsIn,
  wearItem,
  type PurchaseResult,
  type ShopId,
  type ShopItem,
} from "../../../game/economy/shop.ts";
import { dayOf } from "../../../game/economy/challenges.ts";
import { liftStore, recognized, startLift } from "../../../game/crime/lift.ts";
import { isBanned, type CrimeSave } from "../../../game/crime/record.ts";
import {
  stepStealth,
  SUSPICION_MAX,
  watchersFacing,
  isWatching,
  type Action,
  type Stealth,
} from "../../../game/crime/shoplift.ts";
import type { Caught } from "./ShopliftPanel.tsx";
import {
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { closeShop, shopRequest } from "../state/shopRequest.ts";

// The moves offered during a lift, in button order ("pocket" is hidden once pocketed).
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
 * tagged stolen; get caught and the arrest plays out. `onBuy` pays and
 * records the purchase, `onSteal` records a stolen item, `onCaught` hands the
 * arrest to the caller. Closing happens through `closeShop` (backdrop click,
 * Close button, or Escape in the gate).
 */
export function ShopPanel({
  coins,
  wardrobe,
  look,
  setLook,
  onBuy,
  crime,
  onSteal,
  onCaught,
}: {
  coins: number;
  wardrobe: readonly string[];
  look: Look;
  setLook: (look: Look) => void;
  onBuy: (id: string, store: ShopId, day: number) => PurchaseResult;
  crime: CrimeSave;
  onSteal: (id: string, storeId: string) => void;
  onCaught: (caught: Caught) => void;
}): JSX.Element | null {
  // `open` is the shop id that is open (falsy when closed), `name` its title,
  // `service` its opening-hours key (null for shops that are always open).
  const { open, name, service } = shopRequest.use();
  // The closed-sign message (null while open).
  const closed = useServiceStatus(service);
  // The status line under the list.
  const [note, setNote] = useState("");
  // The lift in progress: the item and the stealth state, or null when browsing.
  const [lift, setLift] = useState<{ item: ShopItem; state: Stealth } | null>(
    null,
  );
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // On open, remember who had focus to give it back on close, reset the
    // panel's state, and focus its first button.
    const returnFocus =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : null;
    setNote("");
    setLift(null);
    panel.current?.querySelector("button")?.focus();
    return () => {
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [open, service]);
  if (!open) return null;
  const now = Date.now();
  const day = dayOf(now);
  // The shoplifting rules for this shop (null where lifting is not possible).
  const store = liftStore(open);
  // Banned from this store today after an arrest; blocks buying and lifting.
  const banned = store !== null && isBanned(crime, store.id, now);
  // An item you wear that this shop's clerk recognizes as stolen from them (or null).
  const known = recognized(crime, look, open, day);

  // Plays one beat of the lift and reacts to how it ended.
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

  // Put on an owned item (free).
  const wear = (item: ShopItem) => {
    setLook(wearItem(look, item));
    setNote(`Wearing ${itemLabel(item)}.`);
  };
  // Pay for an item and wear it; an unaffordable or duplicate buy shows why.
  const buy = (item: ShopItem) => {
    if (service && !serviceIsOpen(service)) return;
    const r = onBuy(item.id, open, day);
    if (r.ok) {
      void playSoundFile("shop-checkout", 0.75);
      setLook(wearItem(look, item));
      setNote(`${itemLabel(item)} is yours, and you're wearing it.`);
    } else
      setNote(
        r.reason === "broke"
          ? `${itemLabel(item)} is ${item.price} coins: you have ${coins}.`
          : "You already own that.",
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
        {closed && (
          <p className="shop-note" role="status">
            {closed}
          </p>
        )}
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
                        disabled={banned || !!closed}
                        onClick={() => buy(item)}
                      >
                        Buy
                      </button>
                      {store && service && (
                        <button
                          type="button"
                          className="shop-pocket"
                          disabled={banned || !!closed}
                          aria-label={`Pocket ${itemLabel(item)}`}
                          onClick={() => {
                            if (service && !serviceIsOpen(service)) return;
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
        <p className="shop-note" role="status">
          {note}
        </p>
      </div>
    </div>
  );
}
