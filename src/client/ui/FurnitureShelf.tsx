// The Thrift Temple's furniture shelf: what the shop stocks and a Buy button
// for each. Loaded on demand by ShopPanel so the price tables stay out of the
// first download. The purchase rule is src/game/home/furnitureShop.ts.

import type { JSX } from "react";
import { FURNITURE_CATALOG } from "../../game/home/decor.ts";
import {
  FURNITURE_PRICES,
  THRIFT_FURNITURE,
  buyFurniture,
} from "../../game/home/furnitureShop.ts";
import { ownedCount, type Stash } from "../../game/home/stash.ts";

export function FurnitureShelf({
  coins,
  stash,
  disabled,
  onBought,
  onNote,
}: {
  coins: number;
  stash: Stash;
  /** The clerk will not serve you (banned from the shop). */
  disabled: boolean;
  /** Called with the new coins and stash after a purchase. */
  onBought: (coins: number, stash: Stash) => void;
  onNote: (note: string) => void;
}): JSX.Element {
  return (
    <ul className="shop-items" aria-label="Furniture">
      {THRIFT_FURNITURE.map((id) => {
        const { name } = FURNITURE_CATALOG[id];
        const own = ownedCount(stash, id);
        return (
          <li key={id}>
            <span className="shop-name">{name}</span>
            <span className="shop-price">
              {FURNITURE_PRICES[id]} coins{own > 0 ? ` (own ${own})` : ""}
            </span>
            <button
              type="button"
              disabled={disabled}
              aria-label={`Buy ${name}`}
              onClick={() => {
                const r = buyFurniture(coins, stash, id);
                if (r.ok) {
                  onBought(r.coins, r.stash);
                  onNote(`${name} is yours. Place it from your apartment.`);
                } else
                  onNote(
                    r.reason === "broke"
                      ? `${name} is ${FURNITURE_PRICES[id]} coins: you have ${coins}.`
                      : "You can't carry any more of those.",
                  );
              }}
            >
              Buy
            </button>
          </li>
        );
      })}
    </ul>
  );
}
