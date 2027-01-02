// Telescope optics and celestial mastery. The stylized city sky has recurring
// windows; the journal stores bounded IDs, never image data or reward amounts.
import {
  SKY_TARGETS,
  skyAvailable,
  type SkyMoment,
} from "../events/stargazing.ts";

export const CELESTIAL_TARGETS = [
  ...SKY_TARGETS,
  { id: "venus", title: "Venus", window: "early", points: [[50, 50]] },
  {
    id: "jupiter",
    title: "Jupiter",
    window: "seasonal",
    points: [
      [50, 50],
      [27, 47],
      [73, 51],
      [86, 53],
    ],
  },
  {
    id: "lantern-nebula",
    title: "Lantern Nebula",
    window: "recurring",
    points: [
      [31, 42],
      [43, 33],
      [56, 36],
      [67, 53],
      [48, 66],
      [38, 59],
    ],
  },
] as const;

export type CelestialTarget = (typeof CELESTIAL_TARGETS)[number]["id"];
export type CelestialMoment = SkyMoment & { month: number; cycle: number };
export const MOON_PHASES = [
  "new",
  "first-quarter",
  "full",
  "last-quarter",
] as const;
export type MoonPhase = (typeof MOON_PHASES)[number];
export type Lens = "wide" | "zoom";
export type Aim = { azimuth: number; elevation: number };
export type CelestialJournal = {
  observed: readonly CelestialTarget[];
  photos: readonly CelestialTarget[];
  phases: readonly MoonPhase[];
  lens: Lens;
};
export const EMPTY_CELESTIAL: CelestialJournal = {
  observed: [],
  photos: [],
  phases: [],
  lens: "wide",
};
export const FOCUSED = 90;

function targetId(value: unknown): value is CelestialTarget {
  return CELESTIAL_TARGETS.some(({ id }) => id === value);
}
function phaseId(value: unknown): value is MoonPhase {
  return MOON_PHASES.some((phase) => phase === value);
}
function validated<T>(
  value: unknown,
  isValid: (entry: unknown) => entry is T,
): T[] {
  return Array.isArray(value) ? [...new Set(value.filter(isValid))] : [];
}

/** Extra sky objects have repeatable windows, with Jupiter switching between
 * early and late city nights by season and the fictional nebula returning
 * every fourth full city date. Existing constellation/meteor windows remain. */
export function availableCelestial(moment: CelestialMoment): CelestialTarget[] {
  if (
    !Number.isSafeInteger(moment.cycle) ||
    !Number.isInteger(moment.month) ||
    moment.month < 1 ||
    moment.month > 12 ||
    !Number.isInteger(moment.day) ||
    moment.day < 1 ||
    moment.day > 31
  )
    return [];
  const visible: CelestialTarget[] = skyAvailable(moment);
  if (!visible.length) return visible;
  if (moment.hour >= 19) visible.push("venus");
  const summer = moment.month >= 4 && moment.month <= 9;
  if (summer ? moment.hour < 6 : moment.hour >= 20) visible.push("jupiter");
  if (
    (moment.cycle % 4 === 0 && moment.hour >= 21) ||
    (moment.cycle % 4 === 1 && moment.hour < 3)
  )
    visible.push("lantern-nebula");
  return visible;
}

/** A compact 28-day stylized lunar cycle, indexed by a full city date. */
export function moonPhase(cycle: number): MoonPhase {
  const day = Number.isFinite(cycle) ? ((Math.floor(cycle) % 28) + 28) % 28 : 0;
  return MOON_PHASES[Math.floor(day / 7)];
}

/** Stable coordinates for a city date, changing across nights and seasons.
 * Units are percentages, with north/up represented by greater elevation. */
export function aimFor(target: CelestialTarget, moment: CelestialMoment): Aim {
  const index = CELESTIAL_TARGETS.findIndex(({ id }) => id === target);
  const seed = Math.abs(
    Math.floor(moment.cycle) * 7 + moment.month * 11 + index * 19,
  );
  return {
    azimuth: 25 + (seed % 11) * 5,
    elevation: 25 + ((Math.floor(seed / 11) + index * 3) % 11) * 5,
  };
}

/** Wide optics tolerate a small error; detailed zoom needs more precision. */
export function aimQuality(
  aim: Aim,
  target: CelestialTarget,
  moment: CelestialMoment,
  lens: Lens,
): number {
  if (!(
    aim.azimuth >= 0 &&
    aim.azimuth <= 100 &&
    aim.elevation >= 0 &&
    aim.elevation <= 100
  ))
    return 0;
  const center = aimFor(target, moment);
  const error = Math.hypot(
    aim.azimuth - center.azimuth,
    aim.elevation - center.elevation,
  );
  return Math.max(0, Math.round(100 - error * (lens === "wide" ? 2 : 5)));
}

/** Validate observations against the same live city date, visibility and
 * focus. A photograph also records its object; lunar phases are distinct. */
export function recordCelestial(
  journal: CelestialJournal,
  target: CelestialTarget,
  aim: Aim,
  moment: CelestialMoment,
  lens: Lens,
  photo: boolean,
): CelestialJournal {
  if (
    !availableCelestial(moment).includes(target) ||
    aimQuality(aim, target, moment, lens) < FOCUSED
  )
    return journal;
  const observed = journal.observed.includes(target)
    ? journal.observed
    : [...journal.observed, target];
  const photos =
    photo && !journal.photos.includes(target)
      ? [...journal.photos, target]
      : journal.photos;
  const phase = moonPhase(moment.cycle);
  const phases =
    target === "moon" && !journal.phases.includes(phase)
      ? [...journal.phases, phase]
      : journal.phases;
  return observed === journal.observed &&
    photos === journal.photos &&
    phases === journal.phases
    ? journal
    : { ...journal, observed, photos, phases };
}

export function constellationComplete(journal: CelestialJournal): boolean {
  return SKY_TARGETS.filter(({ id }) => id !== "moon" && id !== "meteor").every(
    ({ id }) => journal.observed.includes(id),
  );
}

/** Clean unknown saved fields and reject photographs/phases without an observation. */
export function cleanCelestialJournal(
  raw: unknown,
): CelestialJournal | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw))
    return undefined;
  const fields = new Map<string, unknown>(Object.entries(raw));
  const observed = validated(fields.get("observed"), targetId);
  const photos = validated(fields.get("photos"), targetId).filter((id) =>
    observed.includes(id),
  );
  const phases = observed.includes("moon")
    ? validated(fields.get("phases"), phaseId)
    : [];
  return {
    observed,
    photos,
    phases,
    lens: fields.get("lens") === "zoom" ? "zoom" : "wide",
  };
}

/** Merge permanent discoveries; keep the active save's equipment selection. */
export function mergeCelestialJournals(
  base: CelestialJournal | undefined,
  incoming: CelestialJournal | undefined,
): CelestialJournal | undefined {
  if (!base || !incoming) return base ?? incoming;
  const observed = [...new Set([...base.observed, ...incoming.observed])];
  const photos = [...new Set([...base.photos, ...incoming.photos])];
  const phases = [...new Set([...base.phases, ...incoming.phases])];
  return observed.length === base.observed.length &&
    photos.length === base.photos.length &&
    phases.length === base.phases.length
    ? base
    : { ...base, observed, photos, phases };
}
