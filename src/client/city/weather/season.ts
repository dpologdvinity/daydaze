// The city's New York date, with an optional preview date, refreshed while playing.
// The date picks the seasonal dressings (game/city/weather/season.ts); this file
// supplies the client clock, the `?date=YYYY-MM-DD` flag and a dev-panel override.
import { useEffect, useState } from "react";
import {
  dressings,
  parseDateFlag,
  type Dressing,
} from "../../../game/city/weather/season.ts";

// Dev-panel date override (`YYYY-MM-DD`); only honored in development builds.
let devDateIso: string | null = null;
const devDateListeners = new Set<() => void>();

/** Dev panel: preview a YYYY-MM-DD date live, or null to restore clock/URL. */
export function setDevDate(iso: string | null): void {
  if (!import.meta.env?.DEV) return;
  if (iso !== null && !parseDateFlag(`?date=${iso}`)) return;
  devDateIso = iso;
  for (const fn of devDateListeners) fn();
}

/** Returns the active dev preview date ISO string, or null if unset. */
export function getDevDate(): string | null {
  return import.meta.env?.DEV ? devDateIso : null;
}

/** Subscribes to dev date override changes. */
export function subscribeDevDate(fn: () => void): () => void {
  devDateListeners.add(fn);
  return () => devDateListeners.delete(fn);
}

// Date used for dressings: dev override, then `?date=`, then the real clock.
function activeDate(): Date {
  if (import.meta.env?.DEV && devDateIso !== null) {
    const parsed = parseDateFlag(`?date=${devDateIso}`);
    if (parsed) return parsed;
  }
  return parseDateFlag(location.search) ?? new Date();
}

/**
 * React hook: the seasonal dressings active today. Re-checks every 30 s so a
 * session that runs past midnight changes over, unless `?date=` pins the date.
 */
export function useDressings(): Dressing[] {
  const [date, setDate] = useState(activeDate);
  useEffect(() => {
    const onDev = () => setDate(activeDate());
    devDateListeners.add(onDev);
    const hasFlag = Boolean(parseDateFlag(location.search));
    const id = hasFlag
      ? null
      : window.setInterval(() => setDate(activeDate()), 30_000);
    return () => {
      devDateListeners.delete(onDev);
      if (id !== null) window.clearInterval(id);
    };
  }, []);
  return dressings(date);
}
