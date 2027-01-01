// Pure formatting and classification helpers for the dev panel: hour display,
// FPS/budget status tones, and editable-target detection for the toggle key.
// Development only.

/** A status color the panel styles: good (green) to bad (red), neutral for no data. */
export type Tone = "good" | "warn" | "bad" | "neutral";

/** 21.5 as "21:30". */
export function formatHour(h: number): string {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Color tone for a frame-rate readout: 55+ good, 30+ warn, below that bad; 0 (unmeasured) neutral. */
export function fpsTone(fps: number): Tone {
  if (fps <= 0) return "neutral";
  if (fps >= 55) return "good";
  if (fps >= 30) return "warn";
  return "bad";
}

/** Color tone against a budget `limit`: over it warns (at it too when not `inclusive`), over 125% of it is bad; 0 is neutral. */
export function budgetTone(
  value: number,
  limit: number,
  inclusive = true,
): Tone {
  if (value <= 0) return "neutral";
  if (value > limit * 1.25) return "bad";
  if (inclusive ? value > limit : value >= limit) return "warn";
  return "good";
}

/** Whether a keyboard event target should capture the backquote key. */
export function isEditableTarget(
  target: { tagName?: string; isContentEditable?: boolean } | null,
): boolean {
  if (!target) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    Boolean(target.isContentEditable)
  );
}

/** Appends `value` to a rolling buffer capped at `max` entries. */
export function pushSample(
  samples: readonly number[],
  value: number,
  max = 60,
): number[] {
  if (max <= 0 || !Number.isFinite(value)) return [...samples];
  const next = [...samples, value];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Min, average, and max of a numeric sample buffer (zeros when empty). */
export function sampleStats(samples: readonly number[]): {
  min: number;
  avg: number;
  max: number;
} {
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  let count = 0;
  for (const s of samples) {
    if (!Number.isFinite(s)) continue;
    if (s < min) min = s;
    if (s > max) max = s;
    sum += s;
    count++;
  }
  if (count === 0) return { min: 0, avg: 0, max: 0 };
  return { min, avg: sum / count, max };
}

/** Parses a dev-panel seconds field: blank or non-numeric text is null (no override), never 0. */
export function parseSecondsInput(text: string): number | null {
  if (text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}
