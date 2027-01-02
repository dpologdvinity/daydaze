// The city's day and night in the client: the hour (shared New York time,
// or `?time=HH:MM`), its light from src/game/city/weather/daylight.ts, and the shared
// uniforms the sky dome reads. CityScene applies the rest (fog, lights, how
// lit the neon is) whenever the light changes, about every half minute.

import { useCallback, useEffect, useState } from "react";
import * as THREE from "three";
import {
  nextOpening,
  serviceOpen,
  type ServiceId,
} from "../../../game/city/crowd/schedules.ts";
import { parseDateFlag } from "../../../game/city/weather/season.ts";
import { timeOfDayAt } from "../../../game/dialogue/timeOfDay.ts";
import type { TimeOfDay } from "../../../game/dialogue/types.ts";
import { cityTime } from "../../../game/city/weather/cityClock.ts";
import {
  parseWeatherFlag,
  quietAt,
  rainAt,
  weatherKindFor,
  type WeatherKind,
} from "../../../game/city/weather/weather.ts";
import { stormStrength } from "../../../game/city/weather/storm.ts";
import { blackoutPower } from "../../../game/city/events/blackout.ts";
import { blackoutClock, stormClock } from "../events/eventClocks.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import {
  colorGradeAt,
  daylightAt,
  hourOf,
  parseTimeFlag,
  type Daylight,
} from "../../../game/city/weather/daylight.ts";
import { locationSearch } from "../../flags.ts";
import { readCityDateSnapshot, subscribeDevDate } from "./season.ts";

/** A live pin from the dev panel (development only), and when it was set. */
let devHour: number | null = null;
let devSetAt = 0;
const devListeners = new Set<() => void>();

/** Dev panel: pin the hour live, or null to let go; the sky follows at once. */
export function setDevHour(hour: number | null): void {
  devHour = hour;
  devSetAt = Date.now();
  for (const fn of devListeners) fn();
}

/** Seconds into the day from the dev pin, running on from it; null if unset. */
export function devDaySeconds(): number | null {
  return devHour === null
    ? null
    : devHour * 3600 + (Date.now() - devSetAt) / 1000;
}

/** Shared wall-clock now as a Date (the same instant for every player). */
export const cityDate = () => new Date(wallSeconds() * 1000);

/** The hour now (fractional, 0 to 24): the dev pin, else `?time=`, else shared city time. */
export const cityHour = (date?: Date) =>
  devHour ?? parseTimeFlag(locationSearch()) ?? hourOf(date ?? cityDate());

/** The part of the day now, for dialogue lines limited to a time of day. */
export const cityTimeOfDay = (): TimeOfDay => timeOfDayAt(cityHour());

/** Live weather override from the dev panel (development only); null is auto. */
export type DevWeather = "clear" | WeatherKind | null;
let devWeather: DevWeather = null;
/** Dev panel: pin the weather live (only dev-only modules call this), or null to follow the clock / URL flag. */
export function setDevWeather(weather: DevWeather): void {
  devWeather = weather;
  for (const fn of devListeners) fn();
}

/** Computes the weather override reading for a non-null dev weather pin. */
export function devWeatherReading(
  weather: Exclude<DevWeather, null>,
  hour: number,
  fallbackKind: WeatherKind,
) {
  return {
    rain: weather === "clear" ? 0 : 1,
    kind: weather === "clear" ? fallbackKind : weather,
    quiet: quietAt(hour),
    storm: weather === "storm" ? 1 : 0,
  };
}

/**
 * The weather now, as `{ rain 0..1, kind, quiet 0..1, storm 0..1 }`: a dev pin
 * wins, then `?weather=`, then the date's own weather with any live storm
 * event layered on top. Read on a timer, never per frame.
 */
export function readWeather() {
  const date = readCityDateSnapshot().date;
  const hour = cityHour();
  if (devWeather !== null) {
    return devWeatherReading(
      devWeather,
      hour,
      weatherKindFor(locationSearch(), date),
    );
  }
  const flag = parseWeatherFlag(locationSearch());
  const base = flag ?? rainAt(date, hour);
  // a storm event (storm.ts) forces storm weather while it is live, building
  // and clearing with its strength, over the date's own weather; an explicit
  // `?weather=` preview wins, so a screenshot can still pin the weather
  const storm =
    flag === null ? Math.round(stormStrength(stormClock()) * 20) / 20 : 0;
  return {
    rain: base + (1 - base) * storm,
    kind:
      storm > 0 ? ("storm" as const) : weatherKindFor(locationSearch(), date),
    quiet: quietAt(hour),
    storm,
  };
}

type Weather = ReturnType<typeof readWeather>;

/** Whether two readings are close enough to skip a re-render of the city. */
const sameWeather = (a: Weather, b: Weather) =>
  a.kind === b.kind &&
  a.storm === b.storm &&
  Math.abs(a.rain - b.rain) < 0.05 &&
  Math.abs(a.quiet - b.quiet) < 0.05;

/** Outdoor weather and street activity follow the same hour as the sky;
 * checked every 5 s so a storm event shows up promptly, and only a real
 * change re-renders. */
export const useCityWeather = () =>
  useCityClockReading(readWeather, 5000, sameWeather, subscribeDevDate);

/** The share of the city's power now, 0..1 (blackout.ts), in 0.05 steps so a
 * sag or recovery re-renders the city a few times, not every second. */
const readPower = () => Math.round(blackoutPower(blackoutClock()) * 20) / 20;

/** The grid's power: 1 except during a blackout. Scales only lit things. */
export const useCityPower = () => useCityClockReading(readPower, 1000);

/** Sky colors, shared by the dome's shader (CitySky.tsx) and Ocean.tsx. */
export const SKY_UNIFORMS = {
  uZenith: { value: new THREE.Color() },
  uHorizon: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() },
  uNeon: { value: 1 },
  uStorm: { value: 0 },
  uLightning: { value: 0 },
};

// Re-reads `read()` every `everyMs` (never when null) and whenever the dev
// panel pins the hour or weather; only a value `same` says changed re-renders.
// The dev-pin listener is added only for timed readings, so pass a number for
// anything the dev panel should move. `read`, and `same` if given, must be
// stable (module-level or memoized) or the effect restarts each render.
function useCityClockReading<T>(
  read: () => T,
  everyMs: number | null = 30_000,
  same: (a: T, b: T) => boolean = Object.is,
  subscribeDate?: (refresh: () => void) => () => void,
): T {
  const [value, setValue] = useState(read);
  useEffect(() => {
    const refresh = () => {
      const next = read();
      setValue((prev) => (same(prev, next) ? prev : next));
    };
    refresh();
    if (everyMs === null) return;
    const id = window.setInterval(refresh, everyMs);
    devListeners.add(refresh);
    const unsubscribe = subscribeDate?.(refresh);
    return () => {
      unsubscribe?.();
      window.clearInterval(id);
      devListeners.delete(refresh);
    };
  }, [read, everyMs, same, subscribeDate]);
  return value;
}

const readDaylight = () => daylightAt(cityHour());

const readCityHour = () => cityHour();
/** The city hour, re-read every second. */
export const useCityHour = () => useCityClockReading(readCityHour, 1000);

/** The light now, refreshed every 30 s and whenever the dev pin moves. */
export function useDaylight(): Daylight {
  const light = useCityClockReading(readDaylight);
  useEffect(() => {
    SKY_UNIFORMS.uZenith.value.setRGB(...light.zenith);
    SKY_UNIFORMS.uHorizon.value.setRGB(...light.horizon);
    SKY_UNIFORMS.uGlow.value.setRGB(...light.glow);
    SKY_UNIFORMS.uNeon.value = light.neon;
  }, [light]);
  return light;
}

const readColorGrade = () => colorGradeAt(cityHour());

/** The Realistic-look per-hour color grade, refreshed with the city clock. */
export const useColorGrade = () => useCityClockReading(readColorGrade);

/** Staffed service availability follows the same clock as the street. */
/** Whether the staffed service `id` is open now (see game/city/crowd/schedules.ts). */
export function serviceIsOpen(id: ServiceId): boolean {
  const date = cityDate();
  const day = cityTime(parseDateFlag(locationSearch()) ?? date).weekday;
  return serviceOpen(id, day, cityHour(date));
}

/** Formats a 24-hour clock hour on a 12-hour clock ("12 AM", "12 PM", "5 PM"). */
export function formatServiceHour(hour: number): string {
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** A counter's status, with its next opening when closed. */
export function serviceStatus(id: ServiceId): string | null {
  const date = cityDate();
  const day = cityTime(parseDateFlag(locationSearch()) ?? date).weekday;
  const hour = cityHour(date);
  if (serviceOpen(id, day, hour)) return null;
  const next = nextOpening(id, day, hour);
  const time = formatServiceHour(next.hour);
  return `Closed · opens ${next.weekday === day ? "today" : DAYS[next.weekday]} at ${time}`;
}

/** React hook: `serviceStatus(id)`, refreshed every second; null for a null id. */
export function useServiceStatus(id: ServiceId | null): string | null {
  const read = useCallback(() => (id ? serviceStatus(id) : null), [id]);
  return useCityClockReading(read, id === null ? null : 1000);
}
