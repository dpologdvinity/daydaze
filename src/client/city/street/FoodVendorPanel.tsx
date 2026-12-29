// The street-food walk-up menu panel (HUD): shown while the player is at a food
// cart or the ice-cream truck (`foodVendors.near`, set by StreetFood.tsx),
// with a handwritten greeting from game/dialogue and one button per menu item.
// Purchases go through the app's saved-wallet `onSpend` callback and re-check
// at click time that the counter is still reachable (`foodCounterOpen`).
import { Panel } from "../../ui/kit/index.ts";
import { useEffect, useRef, useState } from "react";
import {
  FOOD_MENUS,
  FOOD_NAMES,
  buyStreetFood,
} from "../../../game/city/street/vendors.ts";
import { foodCounterOpen, foodVendors } from "./foodVendors.ts";
import { consumeFood } from "../../food/store.ts";
import { playSoundFile } from "../../../audio/soundFiles.ts";
import {
  loadDialogue,
  pickLine,
  type RecentLines,
} from "../../../game/dialogue/pick.ts";
/**
 * `coins` is the current balance; `onSpend(price)` charges the wallet and
 * returns false when it cannot. A double click is ignored until the balance
 * changes.
 */
export function FoodVendorPanel({
  coins,
  onSpend,
}: {
  coins: number;
  onSpend: (price: number) => boolean;
}) {
  const { near } = foodVendors.use();
  const [receipt, setReceipt] = useState("");
  const [line, setLine] = useState("");
  const recent = useRef<RecentLines>([]);
  // a purchase is in flight: cleared when the balance changes or the spend fails
  const pending = useRef(false);
  useEffect(() => {
    pending.current = false;
  }, [coins]);
  useEffect(() => {
    setReceipt("");
    setLine("");
    let cancelled = false;
    if (near)
      void loadDialogue().then(
        () => {
          if (cancelled) return;
          const result = pickLine({
            role: "street-food-vendor",
            situation: "greeting-first",
            rng: Math.random,
            recent: recent.current,
            tier: "teen",
          });
          recent.current = result.recent;
          setLine(result.text);
        },
        () => {},
      );
    return () => {
      cancelled = true;
    };
  }, [near]);
  if (!near) return null;
  return (
    <Panel
      title={FOOD_NAMES[near]}
      className="game-panel food-vendor-panel"
      aria-label={FOOD_NAMES[near]}
      data-food-counter={near}
    >
      <p className="game-score">
        {FOOD_NAMES[near]} · {coins} coins
      </p>
      {line && <p>{line}</p>}
      <p role="status" data-food-receipt={receipt}>
        {receipt || "Choose a snack"}
      </p>
      <div className="game-row">
        {FOOD_MENUS[near].map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={coins < item.price}
            onClick={() => {
              if (pending.current || !foodCounterOpen(near)) return;
              if (buyStreetFood(coins, near, item.id) === null) return;
              pending.current = true;
              if (onSpend(item.price)) {
                consumeFood("food");
                void playSoundFile("street-register", 0.65);
                if (near !== "ice-cream")
                  void playSoundFile("street-bag", 0.45);
                setReceipt(`${item.name} purchased`);
              } else {
                pending.current = false;
                setReceipt("Not enough coins");
              }
            }}
          >
            {item.name} · {item.price} coins
          </button>
        ))}
      </div>
    </Panel>
  );
}
