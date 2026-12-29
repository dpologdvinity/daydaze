// The soda menu at a vending machine: three made-up drinks for a few coins,
// paid from the saved wallet through the same onSpend the other counters use.
// A bought drink eases a hangover and thirst (`consumeFood("drink")`; it does
// not sober her up) and drops with a clunk. Loaded lazily by `VendingPanel`.

import { useEffect, useRef, useState, type JSX } from "react";
import {
  cancelVendingSounds,
  playVendingCue,
  playVendingPurchase,
} from "../../audio/vendingSounds.ts";
import { DRINKS, buyDrink } from "../../game/economy/vending.ts";
import { consumeFood } from "../food/store.ts";
import { Panel } from "../ui/kit/index.ts";
import { vendingNear } from "./vendingNear.ts";

/** The menu while `vendingNear` is set, else nothing. `coins` is the saved
 * wallet; `onSpend(price)` takes the coins and returns false when the wallet
 * refuses. `pending` blocks a second purchase until the wallet prop updates, so
 * a double click cannot spend twice. */
export function VendingMenu({
  coins,
  onSpend,
}: {
  coins: number;
  onSpend: (price: number) => boolean;
}): JSX.Element | null {
  const { near } = vendingNear.use();
  // the line under the balance: the last result, or a prompt when empty
  const [receipt, setReceipt] = useState("");
  const pending = useRef(false);
  // the wallet has moved on: the next purchase may go
  useEffect(() => {
    pending.current = false;
  }, [coins]);
  useEffect(() => {
    if (!near) {
      setReceipt("");
      cancelVendingSounds();
    }
    return () => cancelVendingSounds();
  }, [near]);
  if (!near) return null;
  return (
    <Panel
      title="Vending machine"
      className="game-panel food-vendor-panel"
      aria-label="Vending machine"
      data-vending="open"
    >
      <p className="game-score">{coins} coins</p>
      <p role="status" data-vending-receipt={receipt}>
        {receipt || "Pick a soda"}
      </p>
      <div className="game-row">
        {DRINKS.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-disabled={coins < d.price}
            onClick={() => {
              playVendingCue("button");
              if (pending.current) return;
              if (buyDrink(coins, d.id) === null) {
                playVendingCue("error");
                setReceipt("Not enough coins");
                return;
              }
              pending.current = true;
              if (onSpend(d.price)) {
                consumeFood("drink");
                playVendingPurchase();
                setReceipt(`${d.name} dropped`);
              } else {
                pending.current = false;
                playVendingCue("error");
                setReceipt("Not enough coins");
              }
            }}
          >
            {d.name} · {d.price} coins
          </button>
        ))}
      </div>
    </Panel>
  );
}
