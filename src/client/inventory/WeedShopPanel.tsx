// A weed shop's menu: a button per item with its price, paid from the saved
// wallet into the pouch. Used by the gas-station counter (hemp), the Green
// Haze dispensary (every other strain) and the street dealer (a few a day). 18+ only.

import { serviceIsOpen, useServiceStatus } from "../city/weather/daylight.ts";
import { Panel } from "../ui/kit/index.ts";
import type { JSX } from "react";
import { activeTier, allows } from "../../game/core/age.ts";
import { isNamedStrain } from "../../game/effects/substances.ts";
import { dayOf } from "../../game/economy/challenges.ts";
import {
  itemOf,
  MAX_PER_ITEM,
  MAX_TOTAL,
  menuFor,
  totalOf,
  type Shop,
} from "../../game/economy/inventory.ts";
import { buy, pouchDesk } from "./pouchDesk.ts";

export function WeedShopPanel({
  shop,
  title,
}: {
  shop: Shop;
  title: string;
}): JSX.Element | null {
  const { coins, inventory } = pouchDesk.use();
  const closed = useServiceStatus(shop === "dispensary" ? "green-haze" : null);
  if (!allows(activeTier(), "drugs")) return null;
  const full = totalOf(inventory) >= MAX_TOTAL;
  const menu = menuFor(shop, dayOf(Date.now()));
  const renderItems = (entries: typeof menu) =>
    entries.map(({ id, price }) => (
      <button
        key={id}
        type="button"
        disabled={
          !!closed ||
          coins < price ||
          full ||
          (inventory[id] ?? 0) >= MAX_PER_ITEM
        }
        onClick={() => {
          if (shop !== "dispensary" || serviceIsOpen("green-haze"))
            buy(shop, id);
        }}
      >
        Buy {itemOf(id)?.name} · {price} coins
      </button>
    ));
  return (
    <Panel
      title={title}
      className="game-panel"
      aria-label={title}
      data-shop={shop}
    >
      <p className="game-score">
        {title} · {coins} coins
      </p>
      {closed && <p role="status">{closed}</p>}
      {full && <p role="status">Your pouch is full</p>}
      <div className="game-row">
        {renderItems(
          shop === "dispensary"
            ? menu.filter(({ id }) => !isNamedStrain(itemOf(id)?.strain))
            : menu,
        )}
      </div>
      {shop === "dispensary" && (
        <details>
          <summary>Named strains</summary>
          <div className="game-row">
            {renderItems(
              menu.filter(({ id }) => isNamedStrain(itemOf(id)?.strain)),
            )}
          </div>
        </details>
      )}
    </Panel>
  );
}
