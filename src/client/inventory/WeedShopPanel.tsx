// A weed shop's menu: a button per item with its price, paid from the saved
// wallet into the pouch. Used by the gas-station counter (hemp), the Green
// Haze dispensary (every other strain) and the street dealer (a few a day). 18+ only.
// Mounted by `GasMartPanel` and, for the dispensary, by `../ui/hud/Overlay.tsx`; prices and limits are in
// `src/game/economy/inventory.ts`, the purchase itself is `buy` in `./pouchDesk.ts`.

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

/** One shop's menu. `shop` picks the price list ("gas", "dispensary" or
 * "street"); `title` heads the panel. Renders nothing at 13+. A button is
 * disabled when the shop is closed (the dispensary keeps city-clock hours), the
 * wallet is short, the pouch is full, or she already holds the per-item limit.
 * At the dispensary the named strains sit in a collapsed list below the rest. */
export function WeedShopPanel({
  shop,
  title,
}: {
  shop: Shop;
  title: string;
}): JSX.Element | null {
  const { coins, inventory } = pouchDesk.use();
  // the "Closed · opens ..." line while the dispensary is shut, else null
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
          // re-check the hours at click time: the status above can lag a second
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
