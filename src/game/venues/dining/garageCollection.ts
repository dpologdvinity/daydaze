// Persistent per-car profiles and collection aspirations. Purchases and changes
// run against the latest save, retaining each car's visual identity and fuel.
import {
  cleanParkedCar,
  modsOf,
  parkedOrHome,
  type CarMods,
  type ParkedCar,
} from "../../city/traffic/drive.ts";
import { ROAD_CARS } from "../../driving/roster.ts";
import { buyCar, cleanGarage, priceOf, STARTER } from "./garage.ts";
import { isRecord } from "../../core/typed.ts";

export type GarageProfile = CarMods & {
  color: string;
  fuel: number;
  source: "starter" | "dealer" | "owned";
};
export type GarageProfiles = Record<string, GarageProfile>;
/** Only the fields used by the collection's save transforms. The save codec
 * depends on this module to validate profiles, so the domain does not import
 * the complete save schema back. */
type CollectionSave = {
  coins: number;
  garage: string[];
  car: ParkedCar | null;
  garageDamage?: Record<string, number>;
  garageProfiles?: GarageProfiles;
};

const sourceOf = (id: string, source: unknown): GarageProfile["source"] =>
  id === STARTER ? "starter" : source === "dealer" ? "dealer" : "owned";

/** Retain only owned road cars, using the same paint, fuel and mod validation
 * as a parked car. A profile deliberately has no position. */
export function cleanGarageProfiles(
  value: unknown,
  garage: readonly string[],
): GarageProfiles {
  if (!isRecord(value)) return {};
  const profiles: GarageProfiles = {};
  for (const id of cleanGarage(garage)) {
    const raw = value[id];
    if (!isRecord(raw)) continue;
    const car = cleanParkedCar(
      { ...raw, id, at: parkedOrHome(null).at, yaw: parkedOrHome(null).yaw },
      (candidate) => candidate === id,
    );
    if (car)
      profiles[id] = {
        color: car.color,
        fuel: car.fuel,
        ...modsOf(car),
        source: sourceOf(id, raw.source),
      };
  }
  return profiles;
}

/** The current car overrides its stored copy, including in legacy saves. */
export function garageProfile(
  save: Pick<CollectionSave, "garageProfiles" | "car"> & {
    garage: readonly string[];
  },
  id: string,
): GarageProfile | null {
  if (!save.garage.includes(id)) return null;
  const stored = save.garageProfiles?.[id];
  const car = save.car?.id === id ? save.car : undefined;
  return car
    ? {
        color: car.color,
        fuel: car.fuel,
        ...modsOf(car),
        source: sourceOf(id, stored?.source),
      }
    : (stored ?? {
        color: parkedOrHome(null).color,
        fuel: 1,
        source: sourceOf(id, undefined),
      });
}

/** Selecting an owned car remembers the old one's state, and retrieves the
 * selected car at the prior parking spot. Edits to the selected car do not
 * borrow another car's cosmetics. */
export function changeGarageCar<T extends CollectionSave>(
  save: T,
  requested: ParkedCar,
): T {
  const selected = garageProfile(save, requested.id);
  if (!selected) return save;
  const previous = parkedOrHome(save.car);
  if (previous.id === requested.id) return { ...save, car: requested };
  const garageProfiles = cleanGarageProfiles(save.garageProfiles, save.garage);
  const previousProfile = garageProfile(save, previous.id);
  if (previousProfile) garageProfiles[previous.id] = previousProfile;
  const garageDamage = { ...save.garageDamage };
  if (previous.damage) garageDamage[previous.id] = previous.damage;
  else delete garageDamage[previous.id];
  const { color, fuel } = selected;
  return {
    ...save,
    garageProfiles,
    garageDamage,
    car: {
      id: requested.id,
      at: requested.at,
      yaw: requested.yaw,
      color,
      fuel,
      ...modsOf(selected),
      damage: garageDamage[requested.id] ?? 0,
    },
  };
}

/** Buying debits the latest wallet once and takes delivery at the home curb.
 * Newly bought cars start stock, full and undamaged. */
export function purchaseGarageCar<T extends CollectionSave>(
  save: T,
  id: string,
): T {
  const result = buyCar(save.coins, save.garage, id);
  if (!result.ok) return save;
  const profiles = cleanGarageProfiles(save.garageProfiles, save.garage);
  profiles[id] = { color: parkedOrHome(null).color, fuel: 1, source: "dealer" };
  const garageDamage = { ...save.garageDamage };
  delete garageDamage[id];
  const next = {
    ...save,
    coins: result.coins,
    garage: result.garage,
    garageProfiles: profiles,
    garageDamage,
  };
  return changeGarageCar(next, { ...parkedOrHome(null), id });
}

/** Collection achievements are derived from actual ownership. Price goals are
 * repeatable views of the balance, not separately claimable rewards. */
export function garageCollection(ids: readonly string[], coins: number) {
  const garage = cleanGarage(ids);
  const owned = ROAD_CARS.filter((car) => garage.includes(car.id));
  const next = ROAD_CARS.filter((car) => !garage.includes(car.id)).sort(
    (a, b) => priceOf(a) - priceOf(b),
  )[0];
  return {
    owned: owned.length,
    total: ROAD_CARS.length,
    milestones: [
      {
        label: "First collection",
        description: "Own 3 road cars",
        earned: owned.length >= 3,
      },
      {
        label: "Grand tourer",
        description: "Own a luxury car",
        earned: owned.some((car) => car.class === "luxury"),
      },
      {
        label: "Track star",
        description: "Own a sports car",
        earned: owned.some((car) => car.class === "sports"),
      },
      {
        label: "Prestige",
        description: "Own an exotic car",
        earned: owned.some((car) => car.class === "exotic"),
      },
      {
        label: "Complete collection",
        description: "Own every road car",
        earned: owned.length === ROAD_CARS.length,
      },
    ],
    next: next
      ? {
          id: next.id,
          name: next.name,
          price: priceOf(next),
          remaining: Math.max(0, priceOf(next) - coins),
        }
      : null,
  };
}
