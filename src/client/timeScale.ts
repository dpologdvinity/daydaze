// `?timescale=0.1` slows the player's walk and every doll's animation to a
// tenth, so a frame strip recorded on a slow software renderer (a frame every
// half second) still catches each stage of a half-second move. A development
// aid for screenshots; 1 (normal time) when absent or out of range.

// The raw `?timescale=` value; NaN when the flag is absent or there is no
// `location` (Node tests), which the range check below turns into 1.
const flag = Number(
  typeof location === "undefined"
    ? Number.NaN
    : new URLSearchParams(location.search).get("timescale"),
);

/** The factor game time runs at, 0.02 to 1. */
export const TIME_SCALE = flag >= 0.02 && flag <= 1 ? flag : 1;

// Dev panel override (null = use the URL flag) and its change listeners.
let devScale: number | null = null;
const scaleListeners = new Set<() => void>();

/**
 * Active time scale: dev override in development, else URL flag (1 default).
 * Only the dev panel reads this; game code reads the constant TIME_SCALE, so
 * the dev override does not yet reach the player, dolls or traffic.
 */
export function getTimeScale(): number {
  return import.meta.env?.DEV && devScale !== null ? devScale : TIME_SCALE;
}

/** Dev panel: override the time scale (0.1 to 10), or null to reset. */
export function setDevTimeScale(value: number | null): void {
  if (!import.meta.env?.DEV) return;
  devScale =
    value !== null && Number.isFinite(value)
      ? Math.min(10, Math.max(0.1, value))
      : null;
  for (const fn of scaleListeners) fn();
}

/** Subscribes to dev time scale changes. */
export function subscribeTimeScale(fn: () => void): () => void {
  scaleListeners.add(fn);
  return () => scaleListeners.delete(fn);
}
