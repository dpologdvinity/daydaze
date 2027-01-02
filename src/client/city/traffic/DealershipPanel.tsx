// The dealership's price list panel: shows the cars on display with prices and
// lets the player buy one. The purchase rules are in `game/venues/dining/garage.ts`.
import { serviceIsOpen, useServiceStatus } from "../weather/daylight.ts";
import { Panel } from "../../ui/kit/index.ts";
import { useState, type JSX } from "react";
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
  onTestDrive,
  damage,
  onRepair,
}: {
  coins: number;
  garage: readonly string[];
  onBuy: (id: string) => void;
  onTestDrive: (id: string) => void;
  damage: number;
  onRepair: () => void;
}): JSX.Element {
  const [selectedId, setSelectedId] = useState(DISPLAY[0].id);
  const selected = carById(selectedId);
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
      <div className="garage-preview">
        <label>
          Inspect a model{" "}
          <select
            value={selectedId}
            onChange={(event) => setSelectedId(event.target.value)}
          >
            {DISPLAY.map(({ id }) => (
              <option key={id} value={id}>
                {carById(id)?.name}
              </option>
            ))}
          </select>
        </label>
        {selected && (
          <>
            <p>
              <strong>{selected.name}</strong> · {selected.class} ·{" "}
              {priceOf(selected).toLocaleString()} coins
            </p>
            <p>
              {Math.round(selected.topSpeed * 3.6)} km/h top speed ·{" "}
              {selected.seats} seats · {selected.accel.toFixed(1)} m/s²
              acceleration · {Math.round(selected.grip * 100)}% grip
            </p>
            <p>
              {garage.includes(selected.id)
                ? "Already in your garage"
                : coins >= priceOf(selected)
                  ? "Ready to buy"
                  : `${(priceOf(selected) - coins).toLocaleString()} coins to go`}
            </p>
            <button type="button" onClick={() => onTestDrive(selected.id)}>
              Test drive at Speedway
            </button>
          </>
        )}
      </div>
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
