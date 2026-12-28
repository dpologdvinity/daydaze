// The Thrift Temple's furniture shelf: what the shop stocks and a Buy button
// for each. Loaded on demand while you are in the shop so the price tables stay
// out of the first download. The purchase rule is
// src/game/home/furnitureShop.ts.

import { Panel } from "../kit/index.ts";
import {
  serviceIsOpen,
  useServiceStatus,
} from "../../city/weather/daylight.ts";
import { useState, type JSX } from "react";
import { FURNITURE_CATALOG } from "../../../game/home/decor.ts";
import {
  FURNITURE_PRICES,
  THRIFT_FURNITURE,
  buyFurniture,
} from "../../../game/home/furnitureShop.ts";
import { ownedCount } from "../../../game/home/placement.ts";
import type { Stash } from "../../../game/home/stash.ts";

export function FurnitureShelf({
  coins,
  stash,
  onBought,
}: {
  coins: number;
  stash: Stash;
  /** Called with the new coins and stash after a purchase. */
  onBought: (coins: number, stash: Stash) => void;
}): JSX.Element {
  const [note, setNote] = useState("");
  const closed = useServiceStatus("thrift-temple");
  return (
    <Panel
      title="Thrift Temple furniture"
      className="home-panel furniture-shelf"
      aria-label="Thrift Temple furniture"
    >
      {closed && <p role="status">{closed}</p>}
      <ul className="shop-items">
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
                aria-label={`Buy ${name}`}
                disabled={!!closed}
                onClick={() => {
                  if (!serviceIsOpen("thrift-temple")) return;
                  const r = buyFurniture(coins, stash, id);
                  if (r.ok) {
                    onBought(r.coins, r.stash);
                    setNote(`${name} is yours. Place it from your apartment.`);
                  } else
                    setNote(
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
      <p role="status" className="home-note">
        {note}
      </p>
    </Panel>
  );
}
