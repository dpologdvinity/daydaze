// Shared bits of the El's client side: the clock the timetable runs on and
// the foot of each station's stairs.
import { stairsFoot, type ElStation } from "../../../game/city/traffic/el.ts";

let devElSpeed: number | null = null;
let devElFrozenAt: number | null = null;
const devElListeners = new Set<() => void>();

/** Dev panel: override the El timetable speed (0.1–60), or null for default. */
export function setDevElSpeed(speed: number | null): void {
  if (!import.meta.env?.DEV) return;
  devElSpeed =
    speed !== null && Number.isFinite(speed)
      ? Math.min(60, Math.max(0.1, speed))
      : null;
  for (const fn of devElListeners) fn();
}

/** Current dev El speed override, or null. */
export function getDevElSpeed(): number | null {
  return import.meta.env?.DEV ? devElSpeed : null;
}

/** Dev panel: freeze the El at its current second, or unfreeze. */
export function setDevElFrozen(frozen: boolean): void {
  if (!import.meta.env?.DEV) return;
  devElFrozenAt = frozen ? elClock() : null;
  for (const fn of devElListeners) fn();
}

/** Whether the El timetable is currently frozen by the dev panel. */
export function getDevElFrozen(): boolean {
  return import.meta.env?.DEV ? devElFrozenAt !== null : false;
}

/** Subscribes to dev El clock override changes. */
export function subscribeDevEl(fn: () => void): () => void {
  devElListeners.add(fn);
  return () => devElListeners.delete(fn);
}

/**
 * The timetable's clock: wall-clock seconds times the dev speed, so every
 * player sees the train in the same place. In development `?elat=` pins it and
 * the dev panel can freeze it.
 */
export const elClock = (): number => {
  if (import.meta.env?.DEV && devElFrozenAt !== null) return devElFrozenAt;
  const speed =
    import.meta.env?.DEV && devElSpeed !== null ? devElSpeed : SPEED;
  return PINNED ?? (Date.now() / 1000) * speed;
};

/** `?elspeed=10` runs the timetable ten times faster, for tests and
 * screenshots. Development builds only. */
const SPEED = (() => {
  if (!import.meta.env.DEV) return 1;
  try {
    const v = Number(new URLSearchParams(location.search).get("elspeed"));
    return v > 0 && v <= 60 ? v : 1;
  } catch {
    return 1;
  }
})();

/** The ground point at the foot of a station's stairs, `[x, z]`. */
export const STAIRS_FOOT = (station: ElStation): [number, number] =>
  stairsFoot(station);

/** `?elat=69` freezes the timetable at that second (screenshots).
 * Development builds only. */
const PINNED = (() => {
  if (!import.meta.env.DEV) return null;
  try {
    const v = new URLSearchParams(location.search).get("elat");
    return v === null || !Number.isFinite(Number(v)) ? null : Number(v);
  } catch {
    return null;
  }
})();
