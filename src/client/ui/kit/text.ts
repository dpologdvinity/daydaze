// Pure text helpers for the UI kit: label truncation, count badges and class
// joining. No React, so they run under the Node test runner.

/** Longest label a kit button shows before it is cut with an ellipsis. */
export const LABEL_MAX = 22;

/** Cuts `label` to at most `max` characters, ending with an ellipsis when it was longer. */
export function truncateLabel(label: string, max: number = LABEL_MAX): string {
  const chars = Array.from(label);
  if (chars.length <= max) return label;
  return `${chars
    .slice(0, Math.max(0, max - 1))
    .join("")
    .trimEnd()}…`;
}

/** Text of a count badge: whole numbers, capped as "99+" so the badge stays small. */
export function formatCount(value: number, cap: number = 99): string {
  const whole = Math.max(0, Math.trunc(value));
  return whole > cap ? `${cap}+` : String(whole);
}

/** Joins class names, skipping the falsy ones. */
export function joinClass(
  ...parts: readonly (string | false | null | undefined)[]
): string {
  return parts.filter((part) => part).join(" ");
}
