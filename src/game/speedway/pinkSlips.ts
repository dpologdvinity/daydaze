// Rules for wagering cars in a Speedway pink-slip race.
import { ROAD_CARS } from "../driving/roster.ts";
import { STARTER } from "../garage.ts";

export type PinkSlip = { garage: string[]; stake: string; prize: string };

/** Removes the stake before a race begins; invalid wagers do nothing. */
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

/** Awards the rival's car only if the player wins. */
export function settlePinkSlip(race: PinkSlip | null, won: boolean): string[] {
  if (!race) return [];
  return won ? [...race.garage, race.stake, race.prize] : race.garage;
}
