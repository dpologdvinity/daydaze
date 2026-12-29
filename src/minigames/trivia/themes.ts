// Trivia night's weekly themes: each week of the night draws its questions
// from one theme of the bank (questions.ts), so a Tuesday has a flavor and the
// next one a different one. The week is UTC and starts on a Thursday, which
// keeps a night (it runs past midnight UTC) inside one week. Pure.

/** The three weekly themes; `id` tags each question in `questions.ts`. */
export const THEMES = [
  { id: "music", label: "Pop Music" },
  { id: "screens", label: "Screens and Streaming" },
  { id: "tech", label: "Tech and Games" },
] as const;
export type ThemeId = (typeof THEMES)[number]["id"];

/** One week in milliseconds (7 days, no DST since the clock is UTC). */
const WEEK = 7 * 24 * 3_600_000;

/** The theme of the week `ms` (epoch milliseconds) falls in. Week 0 starts at
 * the epoch, which was a Thursday, so weeks run Thursday 00:00 UTC to the next
 * Thursday; themes cycle in `THEMES` order. Negative times wrap correctly. */
export function themeOfWeek(ms: number): (typeof THEMES)[number] {
  const week = Math.floor(ms / WEEK);
  const n = THEMES.length;
  return THEMES[((week % n) + n) % n] ?? THEMES[0];
}
