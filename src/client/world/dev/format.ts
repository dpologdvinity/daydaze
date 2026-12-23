// Pure formatting and classification helpers for the dev panel: hour display,
// FPS/budget status tones, and editable-target detection for the toggle key.
// Development only.

export type Tone = "good" | "warn" | "bad" | "neutral";

/** 21.5 as "21:30". */
export function formatHour(h: number): string {
  const m = Math.round(h * 60);
  return `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Color tone for a frame-rate readout. */
export function fpsTone(fps: number): Tone {
  if (fps <= 0) return "neutral";
  if (fps >= 55) return "good";
  if (fps >= 30) return "warn";
  return "bad";
}

/** Color tone for a readout against the low-tier performance budget. */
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
