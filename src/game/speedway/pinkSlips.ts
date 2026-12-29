// Rules for wagering cars in a Speedway pink-slip race: stake one of your road
// cars against a rival's; win and you keep both, lose and the stake is gone.
// Pure garage-list bookkeeping (car ids); the client runs the race itself.
import { ROAD_CARS } from "../driving/roster.ts";
import { STARTER } from "../venues/dining/garage.ts";

/** A wager in flight: the garage minus the stake, and the two car ids. */
export type PinkSlip = { garage: string[]; stake: string; prize: string };

/**
 * Removes the stake before a race begins. Returns null (no wager) when the
 * stake is the starter car, not owned, or the prize is already owned, or
 * either is not a road car.
 */
export function beginPinkSlip(
  garage: readonly string[],
  stake: string,
  prize: string,
): PinkSlip | null {
  if (
    stake === STARTER ||
    !garage.includes(stake) ||
    garage.includes(prize) ||
    !ROAD_CARS.some((car) => car.id === stake) ||
    !ROAD_CARS.some((car) => car.id === prize)
  )
    return null;
  return { garage: garage.filter((id) => id !== stake), stake, prize };
}

/**
 * Settles the wager: a win returns the garage plus the stake and the prize
 * (deduplicated); a loss returns the garage without the stake. `garage`
 * defaults to the slip's own (stake already removed); with no slip (null) it
 * returns an unchanged copy.
 */
export function settlePinkSlip(
  race: PinkSlip | null,
  won: boolean,
  garage: readonly string[] = race?.garage ?? [],
): string[] {
  if (!race) return [...garage];
  if (!won) return garage.filter((id) => id !== race.stake);
  return [...new Set([...garage, race.stake, race.prize])];
}
