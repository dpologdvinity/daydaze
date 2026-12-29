// The dealership's price list panel: shows the cars on display with prices and
// lets the player buy one. The purchase rules are in `game/venues/dining/garage.ts`.
import { serviceIsOpen, useServiceStatus } from "../weather/daylight.ts";
import { Panel } from "../../ui/kit/index.ts";
import type { JSX } from "react";
import { DISPLAY } from "../../../game/venues/dining/dealership.ts";
import { carById } from "../../../game/driving/roster.ts";
import { priceOf, repairPrice } from "../../../game/venues/dining/garage.ts";

/**
 * The showroom's price list: buy a car, and it's yours to drive. `coins` is
 * the player's balance, `garage` the ids she owns, `damage` the car's wear (for
 * the repair price). Buying is blocked while the dealership is closed.
 */
export function DealershipPanel({
  coins,
  garage,
  onBuy,
  damage,
  onRepair,
}: {
  coins: number;
  garage: readonly string[];
  onBuy: (id: string) => void;
  damage: number;
  onRepair: () => void;
}): JSX.Element {
  const repair = repairPrice(damage);
  const closed = useServiceStatus("dealership");
  return (
    <Panel
      title="Cars for sale"
      className="game-panel"
      aria-label="Cars for sale"
    >
      {closed && <p role="status">{closed}</p>}
      <p className="game-call">
        Daydaze Motors. Buy one and it waits at the curb.
      </p>
      {repair > 0 && (
        <button type="button" disabled={coins < repair} onClick={onRepair}>
          Repair your car for {repair} coins
        </button>
      )}
      <ul className="price-list">
        {DISPLAY.map(({ id }) => {
          const car = carById(id);
          if (!car) return null;
          const price = priceOf(car);
          const owned = garage.includes(id);
          return (
            <li key={id}>
              <span>
                {car.name} <small>({car.class})</small>
              </span>
              <button
                type="button"
                disabled={!!closed || owned || coins < price}
                onClick={() => {
                  if (serviceIsOpen("dealership")) onBuy(id);
                }}
                aria-label={
                  owned
                    ? `${car.name}: owned`
                    : `Buy the ${car.name} for ${price} coins`
                }
              >
                {owned ? "Owned" : `${price} coins`}
              </button>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
