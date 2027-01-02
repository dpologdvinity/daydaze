// Shared New York date for the seasonal dressings, weather and annual festival
// calendar. Dev and URL previews are explicit, deterministic readings; live
// festival eligibility always needs the server-adjusted clock without a pin.
import { useEffect, useState } from "react";
import {
  dressings,
  parseDateFlag,
  type Dressing,
} from "../../../game/city/weather/season.ts";
import {
  civilDateAt,
  cityInstant,
  type CivilDate,
  type CivilTime,
} from "../../../game/events/festivals/civilDate.ts";
import { wallSeconds } from "../../../game/core/clock.ts";
import { locationSearch } from "../../flags.ts";

/** A clock reading distinguishes a live eligibility date from a preview. */
export type CityDateSnapshot = {
  nowMs: number;
  date: CivilDate;
  source: "live" | "url-preview" | "dev-preview";
};

// Dev-panel overrides are only honored in development builds.
let devDateIso: string | null = null;
let devFestivalTime: string | null = null;
const devDateListeners = new Set<() => void>();
const notify = () => {
  for (const fn of devDateListeners) fn();
};

/** Parse an optional local festival time, independent of the visual hour. */
function parseFestivalTime(value: string | null): CivilTime | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? "");
  return match ? { hour: Number(match[1]), minute: Number(match[2]) } : null;
}

const parseDevDate = (iso: string | null): Date | null =>
  iso === null ? null : parseDateFlag(`?date=${encodeURIComponent(iso)}`);

/** Dev panel: preview a YYYY-MM-DD date, or clear both date and time pins. */
export function setDevDate(iso: string | null): void {
  if (!import.meta.env?.DEV) return;
  if (iso !== null && !parseDevDate(iso)) return;
  devDateIso = iso;
  if (iso === null) devFestivalTime = null;
  notify();
}

/** The dev date override or null (production has no dev pins). */
export function getDevDate(): string | null {
  return import.meta.env?.DEV ? devDateIso : null;
}

/** An optional HH:MM local festival time on a valid dev or URL preview date. */
export function setDevFestivalTime(time: string | null): void {
  if (!import.meta.env?.DEV) return;
  if (
    time !== null &&
    (!parseFestivalTime(time) ||
      !(parseDevDate(devDateIso) || parseDateFlag(locationSearch())))
  )
    return;
  devFestivalTime = time;
  notify();
}

/** The optional dev time override; never used in production. */
export function getDevFestivalTime(): string | null {
  return import.meta.env?.DEV ? devFestivalTime : null;
}

/** Subscribe to either dev date or festival time override changes. */
export function subscribeDevDate(fn: () => void): () => void {
  devDateListeners.add(fn);
  return () => devDateListeners.delete(fn);
}

/** Resolve one snapshot deterministically. The caller only passes dev pins
 * when running in a development build; the URL's visual time is independent. */
export function resolveCityDateSnapshot(
  liveMs: number,
  search: string,
  devDate: string | null,
  festivalTime: string | null,
): CityDateSnapshot {
  const dev = parseDevDate(devDate);
  const pinned = dev ?? parseDateFlag(search);
  if (!pinned)
    return { nowMs: liveMs, date: civilDateAt(liveMs), source: "live" };
  const date = civilDateAt(pinned.getTime());
  const time = parseFestivalTime(festivalTime);
  return {
    date,
    nowMs: time ? cityInstant(date, time) : pinned.getTime(),
    source: dev || time ? "dev-preview" : "url-preview",
  };
}

/** The actual shared clock, including network clock correction, or a marked
 * preview. Neither the weekly clock nor the visual time flag is changed. */
export function readCityDateSnapshot(): CityDateSnapshot {
  return resolveCityDateSnapshot(
    wallSeconds() * 1000,
    locationSearch(),
    getDevDate(),
    getDevFestivalTime(),
  );
}

/** Re-read on a timer and immediately on a dev change. Pinned dates are
 * stable, so they don't make their callers rerender on every timer tick. */
export function useCityDateSnapshot(refreshMs = 15_000): CityDateSnapshot {
  const [snapshot, setSnapshot] = useState(readCityDateSnapshot);
  useEffect(() => {
    const refresh = () => {
      const next = readCityDateSnapshot();
      setSnapshot((current) =>
        current.nowMs === next.nowMs && current.source === next.source
          ? current
          : next,
      );
    };
    const unsubscribe = subscribeDevDate(refresh);
    const id = window.setInterval(refresh, refreshMs);
    refresh();
    return () => {
      unsubscribe();
      window.clearInterval(id);
    };
  }, [refreshMs]);
  return snapshot;
}

/** Seasonal decorations use the same city date as the festival calendar. */
export function useDressings(): Dressing[] {
  const snapshot = useCityDateSnapshot(30_000);
  return dressings(new Date(snapshot.nowMs));
}
