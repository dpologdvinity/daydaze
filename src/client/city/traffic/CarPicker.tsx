// The game menu's car section: pick one of your garage cars, its paint, and
// the custom-shop rims, tint, wrap and underglow.
import { useState, type JSX } from "react";
import {
  CAR_PAINTS,
  RIMS,
  TINTS,
  WRAPS,
  UNDERGLOWS,
  type ParkedCar,
} from "../../../game/city/traffic/drive.ts";
import {
  garageCollection,
  garageProfile,
  type GarageProfiles,
} from "../../../game/venues/dining/garageCollection.ts";
import { ROAD_CARS } from "../../../game/driving/roster.ts";

/** Your car's options in the city, in the game menu: which car and its
 * paint, and the custom shop. (Drive your car stays in the dock.) */
export function CarPicker({
  car,
  garage,
  garageProfiles,
  coins,
  onChange,
}: {
  car: ParkedCar;
  /** The cars you own: only these are on the list. */
  garage: readonly string[];
  garageProfiles?: GarageProfiles | undefined;
  coins: number;
  onChange: (car: ParkedCar) => void;
}): JSX.Element {
  // the custom-shop picks stay tucked away until asked for
  const [shop, setShop] = useState(false);
  const collection = garageCollection(garage, coins);
  const selected = garageProfile(
    { garage, car, ...(garageProfiles ? { garageProfiles } : {}) },
    car.id,
  );
  return (
    <div className="car-picker" role="group" aria-label="Your car">
      <select
        aria-label="Car"
        value={car.id}
        onChange={(e) => onChange({ ...car, id: e.target.value })}
      >
        {ROAD_CARS.filter((c) => garage.includes(c.id)).map((c) => (
          <option key={c.id} value={c.id}>
            {c.name} ({c.class})
          </option>
        ))}
      </select>
      <select
        aria-label="Paint"
        value={car.color}
        onChange={(e) => onChange({ ...car, color: e.target.value })}
      >
        {CAR_PAINTS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="drink"
        aria-expanded={shop}
        onClick={() => setShop(!shop)}
      >
        Customize
      </button>
      {shop && (
        <>
          <select
            aria-label="Rims"
            value={car.rims ?? RIMS[0].id}
            onChange={(e) => onChange({ ...car, rims: e.target.value })}
          >
            {RIMS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Underglow"
            value={car.glow ?? UNDERGLOWS[0].id}
            onChange={(e) => onChange({ ...car, glow: e.target.value })}
          >
            {UNDERGLOWS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Window tint"
            value={car.tint ?? TINTS[0].id}
            onChange={(e) => onChange({ ...car, tint: e.target.value })}
          >
            {TINTS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <select
            aria-label="Wrap"
            value={car.wrap ?? WRAPS[0].id}
            onChange={(e) => onChange({ ...car, wrap: e.target.value })}
          >
            {WRAPS.map((w) => (
              <option key={w.id} value={w.id}>
                {w.label}
              </option>
            ))}
          </select>
        </>
      )}
      <details className="garage-collection">
        <summary>
          Garage collection · {collection.owned}/{collection.total} cars
        </summary>
        {selected && (
          <p>
            Current car:{" "}
            {selected.source === "dealer"
              ? "Purchased at Daydaze Motors"
              : selected.source === "starter"
                ? "Your starter car"
                : "From your collection"}{" "}
            · Fuel {Math.round(selected.fuel * 100)}%
          </p>
        )}
        <ul aria-label="Collection milestones">
          {collection.milestones.map((goal) => (
            <li key={goal.label}>
              <strong>{goal.label}</strong> ·{" "}
              {goal.earned ? "Earned" : goal.description}
            </li>
          ))}
        </ul>
        {collection.next ? (
          <p>
            Next car: <strong>{collection.next.name}</strong> ·{" "}
            {collection.next.price.toLocaleString()} coins ·{" "}
            {collection.next.remaining
              ? `${collection.next.remaining.toLocaleString()} more to save`
              : "Ready to buy"}
          </p>
        ) : (
          <p>Every road car is yours!</p>
        )}
        <ul aria-label="Owned vehicles">
          {ROAD_CARS.filter((spec) => garage.includes(spec.id)).map((spec) => {
            const profile = garageProfile(
              { garage, car, ...(garageProfiles ? { garageProfiles } : {}) },
              spec.id,
            );
            return (
              <li key={spec.id}>
                <span
                  className="garage-paint"
                  style={{ backgroundColor: profile?.color }}
                  aria-hidden="true"
                />
                <span>
                  {spec.name} · {spec.class}
                </span>
                <button
                  type="button"
                  disabled={car.id === spec.id}
                  onClick={() => onChange({ ...car, id: spec.id })}
                >
                  {car.id === spec.id ? "Active" : `Retrieve ${spec.name}`}
                </button>
              </li>
            );
          })}
        </ul>
      </details>
    </div>
  );
}
