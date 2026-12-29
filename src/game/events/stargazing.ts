// Rooftop stargazing: the sky targets a player can find on a rooftop night, the
// weather and hour rules for when each is visible, and the sky journal that
// records what she has observed. A stylized, rotating city sky. Pure; the
// journal is persisted by the save, which validates it with cleanSkyJournal.

/** The things to spot. `points` are the pattern's stars as [x, y] percents of
 * the sky view (0 to 100, y down); `window` says when it can be seen:
 * `early` evening (from 19:00), `late` night (until 06:00), `any` night hour,
 * or `meteor` (every third day, 22:00 to 02:00). */
export const SKY_TARGETS = [
  {
    id: "orion",
    title: "Orion",
    window: "early",
    points: [
      [23, 20],
      [70, 18],
      [39, 45],
      [49, 50],
      [58, 55],
      [25, 79],
      [76, 81],
    ],
  },
  {
    id: "cassiopeia",
    title: "Cassiopeia",
    window: "early",
    points: [
      [14, 61],
      [31, 31],
      [47, 64],
      [65, 25],
      [84, 48],
    ],
  },
  {
    id: "taurus",
    title: "Taurus",
    window: "early",
    points: [
      [15, 31],
      [34, 49],
      [52, 64],
      [64, 43],
      [84, 19],
    ],
  },
  {
    id: "lyra",
    title: "Lyra",
    window: "late",
    points: [
      [42, 13],
      [35, 39],
      [62, 40],
      [69, 76],
      [41, 73],
    ],
  },
  {
    id: "cygnus",
    title: "Cygnus",
    window: "late",
    points: [
      [52, 12],
      [47, 45],
      [46, 82],
      [14, 35],
      [86, 52],
    ],
  },
  {
    id: "ursa",
    title: "Ursa Major",
    window: "any",
    points: [
      [15, 30],
      [29, 39],
      [43, 52],
      [55, 66],
      [75, 67],
      [82, 37],
      [58, 37],
    ],
  },
  { id: "moon", title: "The Moon", window: "any", points: [[50, 50]] },
  {
    id: "meteor",
    title: "Meteor Trail",
    window: "meteor",
    points: [
      [18, 81],
      [37, 60],
      [55, 40],
      [72, 19],
    ],
  },
] as const;

/** The id of one sky target. */
export type SkyTarget = (typeof SKY_TARGETS)[number]["id"];
/** The sky right now: `hour` 0 to 24, `rain` 0 to 1, `day` the day count. */
export type SkyMoment = { hour: number; rain: number; day: number };

// Type guard for a journal entry read from the save.
function isSkyTarget(value: unknown): value is SkyTarget {
  return (
    typeof value === "string" && SKY_TARGETS.some(({ id }) => id === value)
  );
}

/** Validates a stored journal: drops unknown ids and duplicates, and gives an
 * empty journal for anything that is not an array. */
export function cleanSkyJournal(value: unknown): SkyTarget[] {
  return Array.isArray(value) ? [...new Set(value.filter(isSkyTarget))] : [];
}

/** The targets visible at `moment`: none unless it is night (19:00 to 06:00)
 * and nearly dry (rain under 0.3), then those whose window is open. A
 * non-finite hour or rain counts as none. */
export function skyAvailable({ hour, rain, day }: SkyMoment): SkyTarget[] {
  if (
    !(rain >= 0 && rain < 0.3) ||
    !(hour >= 0 && hour < 24) ||
    !(hour >= 19 || hour < 6)
  )
    return [];
  return SKY_TARGETS.filter(({ window }) => {
    if (window === "early") return hour >= 19;
    if (window === "late") return hour < 6;
    if (window === "meteor") return day % 3 === 0 && (hour >= 22 || hour < 2);
    return true;
  }).map(({ id }) => id);
}

/** The journal with `target` added when it is visible at `moment` and not
 * already in it; otherwise the same journal. */
export function observeSky(
  journal: SkyTarget[],
  target: SkyTarget,
  moment: SkyMoment,
): SkyTarget[] {
  return journal.includes(target) || !skyAvailable(moment).includes(target)
    ? journal
    : [...journal, target];
}

/** Whether every target has been observed. */
export function skyComplete(journal: readonly SkyTarget[]): boolean {
  return SKY_TARGETS.every(({ id }) => journal.includes(id));
}
