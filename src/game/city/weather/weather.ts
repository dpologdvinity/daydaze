// Shared city showers and the overnight lull in ordinary street activity.
// Everything is derived from the city calendar date (cityClock.ts), so every
// player sees the same shower at the same time; the client's rain, puddle and
// crowd code reads these. Pure.
import type { CityTime } from "./cityClock.ts";
import { hash } from "../hash.ts";

/** A calendar date on the city clock. */
type CityDate = Pick<CityTime, "year" | "month" | "day">;

export type WeatherKind = "rain" | "storm" | "snow";

/** The kind of precipitation on a city date; its intensity still follows
 * rainAt. In December to February half the dates are snow and the rest rain
 * (no storms); in other months a quarter are thunderstorms and the rest rain. */
export function weatherKind({ year, month, day }: CityDate): WeatherKind {
  const pick = hash(year * 10000 + month * 100 + day, 220);
  if ((month === 12 || month <= 2) && pick < 0.5) return "snow";
  return pick < 0.25 ? "storm" : "rain";
}

/** Smoothstep of `value` clamped to 0..1. */
const smooth = (value: number): number => {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
};

/** Rain intensity 0..1 at city `hour` (0..24, minutes as a fraction) on a
 * date: one short shower on about 55% of dates. It starts between 00:10 and
 * 22:40 and lasts 35 to 65 minutes, so midnight stays clear on both sides;
 * it fades in and out over 6 minutes each. */
export function rainAt({ year, month, day }: CityDate, hour: number): number {
  const date = year * 10000 + month * 100 + day;
  if (hash(date, 217) >= 0.55) return 0;
  const start = 10 + 1350 * hash(date, 218); // minutes after midnight
  const duration = 35 + 30 * hash(date, 219); // minutes
  const elapsed = hour * 60 - start;
  return smooth(Math.min(elapsed, duration - elapsed) / 6);
}

/** Street quiet 0..1 at city `hour`: 0 by day and until 01:00, rising to 1 at
 * 04:00 (after the clubs let out), then easing back to 0 by 07:00. */
export const quietAt = (hour: number): number =>
  smooth(Math.min((hour - 1) / 3, (7 - hour) / 3));

/** The `?weather=` URL flag as a repeatable visual preview at any city hour:
 * 1 (full precipitation) for rain, storm or snow, 0 for clear, null when
 * absent or unrecognized (then the date's own weather applies). */
export function parseWeatherFlag(search: string): number | null {
  const weather = new URLSearchParams(search).get("weather");
  return weather === "rain" || weather === "storm" || weather === "snow"
    ? 1
    : weather === "clear"
      ? 0
      : null;
}

/** Explicit precipitation preview, or the date's shared weather. */
export function weatherKindFor(search: string, date: CityDate): WeatherKind {
  const value = new URLSearchParams(search).get("weather");
  return value === "rain" || value === "storm" || value === "snow"
    ? value
    : weatherKind(date);
}
