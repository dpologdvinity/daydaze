// A free dealership demonstration on an existing track. It is a solo loaner
// trial and never enters the ordinary race reward or ownership paths.
import { ROAD_CARS } from "../driving/roster.ts";
import { startRace, type RaceSession } from "./session.ts";
import type { Track } from "./track.ts";

/** Road cars only. The practice flag suppresses all race payouts. */
export function startTestDrive(track: Track, id: string): RaceSession | null {
  const spec = ROAD_CARS.find((car) => car.id === id);
  if (!spec) return null;
  return { ...startRace(track, spec, 0, "easy"), practice: true };
}
