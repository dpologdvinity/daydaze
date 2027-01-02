// Pure occurrence and session expansion, calendar rows and tier-safe selectors.
// Preview is a distinct read path; only enabled, verified definitions can be
// used by live consumers. A theme version never changes an occurrence ID.
import { mayEnter, type ContentTier } from "../../core/age.ts";
import {
  addCivilDays,
  civilDateAt,
  civilDateId,
  cityInstant,
  isCivilDate,
  isCivilYear,
  type CivilDate,
} from "./civilDate.ts";
import {
  resolveDateBoundary,
  resolveDateRule,
  type DateWindow,
} from "./dateRules.ts";
import {
  FESTIVALS,
  type FestivalDefinition,
  type FestivalId,
  type FestivalLocation,
  type FestivalReference,
  type FestivalDecor,
  type FestivalResource,
  type FestivalSessionDefinition,
  type FestivalStatus,
} from "./registry.ts";

/** Stable annual identity, start year, and the half-open city-time window. */
export type FestivalOccurrence = DateWindow & {
  id: string;
  definitionId: FestivalId;
  version: number;
};

/** A concrete resource reservation; recurring sessions include the opening
 * date in their identity, including overnight reservations. */
export type FestivalSession = {
  id: string;
  sessionId: string;
  occurrenceId: string;
  title: string;
  location: FestivalLocation;
  channel: FestivalResource;
  priority: number;
  minimumTier: ContentTier;
  status: FestivalStatus;
  verified: boolean;
  startMs: number;
  endMs: number;
};

/** A calendar row contains only metadata available at the requested tier. */
export type FestivalScheduleRow = {
  occurrence: FestivalOccurrence;
  label: string;
  status: FestivalStatus;
  locations: readonly FestivalLocation[];
  decor: readonly FestivalDecor[];
  activities: readonly FestivalReference[];
  vendors: readonly FestivalReference[];
  sessions: readonly FestivalSession[];
  on: boolean;
  inMs: number;
  leftMs: number;
};

/** The year's occurrences, including multiple quarterly windows. */
export function occurrencesForYear(
  definition: FestivalDefinition,
  startYear: number,
): readonly FestivalOccurrence[] {
  return resolveDateRule(definition.rule, startYear).map((window) => ({
    ...window,
    id: `${definition.id}:${civilDateId(window.startDate)}`,
    definitionId: definition.id,
    version: definition.version,
  }));
}

const tierAllows = (minimum: ContentTier, tier: ContentTier) =>
  minimum === "teen" || tier === "adult";
const locationAllowed = (location: FestivalLocation, tier: ContentTier) =>
  location.kind === "neighborhood" || mayEnter(location.room, tier === "adult");
const isActive = (occurrence: FestivalOccurrence, nowMs: number) =>
  nowMs >= occurrence.startMs && nowMs < occurrence.endMs;
const sortOccurrences = (a: FestivalOccurrence, b: FestivalOccurrence) =>
  a.startMs - b.startMs || a.id.localeCompare(b.id);

function windowsNear(
  definition: FestivalDefinition,
  year: number,
): FestivalOccurrence[] {
  // Previous year catches December/January continuations. The next year
  // finds the next occurrence after an event's final window. At the upper
  // calendar limit there is no further complete annual span to display.
  return [year - 1, year, year + 1]
    .filter((y) => isCivilYear(y) && y < 9999)
    .flatMap((y) => occurrencesForYear(definition, y));
}

function sessionDays(
  session: FestivalSessionDefinition,
  occurrence: FestivalOccurrence,
): CivilDate[] {
  if (session.day.kind === "date")
    return [
      resolveDateBoundary(session.day.boundary, occurrence.startDate.year),
    ];
  const days: CivilDate[] = [];
  const last = civilDateId(occurrence.lastDate);
  for (
    let day = occurrence.startDate;
    civilDateId(day) <= last;
    day = addCivilDays(day, 1)
  )
    days.push(day);
  return days;
}

// Session reservations never escape their parent's window. In particular the
// final midnight market closes at 02:00 on the next civil day.
function sessionsOf(
  definition: FestivalDefinition,
  occurrence: FestivalOccurrence,
  tier: ContentTier,
): FestivalSession[] {
  return definition.sessions
    .filter(
      (s) =>
        tierAllows(s.minimumTier, tier) && locationAllowed(s.location, tier),
    )
    .flatMap((session) =>
      sessionDays(session, occurrence).flatMap((day) => {
        const startMs = cityInstant(day, session.startTime);
        const endMs =
          "durationMs" in session.end
            ? startMs + session.end.durationMs
            : cityInstant(
                addCivilDays(day, session.end.dayOffset),
                session.end.time,
              );
        if (
          startMs < occurrence.startMs ||
          endMs > occurrence.endMs ||
          endMs <= startMs
        )
          return [];
        return [
          {
            id: `${occurrence.id}:${session.id}:${civilDateId(day)}`,
            sessionId: session.id,
            occurrenceId: occurrence.id,
            title: session.title,
            location: session.location,
            channel: session.channel,
            priority: session.priority,
            minimumTier: session.minimumTier,
            status: definition.status,
            verified: occurrence.verified,
            startMs,
            endMs,
          },
        ];
      }),
    )
    .sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
}

/** Resolve live references against the canonical definition, not preview rows. */
function liveDefinition(
  occurrence: FestivalOccurrence,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[],
): FestivalDefinition | undefined {
  if (
    !occurrence.verified ||
    !isCivilDate(occurrence.startDate) ||
    !isCivilDate(occurrence.lastDate)
  )
    return undefined;
  const definition = definitions.find(
    (d) =>
      d.id === occurrence.definitionId &&
      d.status === "enabled" &&
      d.version === occurrence.version &&
      tierAllows(d.minimumTier, tier) &&
      d.locations.some((location) => locationAllowed(location, tier)),
  );
  if (!definition) return undefined;
  // An occurrence's status or timestamps might have come from a preview, a
  // stale theme, or a caller-supplied record. Resolve its canonical window
  // before returning metadata that could be used for live admission.
  const canonical = windowsNear(definition, occurrence.startDate.year).some(
    (window) =>
      window.verified &&
      window.id === occurrence.id &&
      window.startMs === occurrence.startMs &&
      window.endMs === occurrence.endMs &&
      civilDateId(window.startDate) === civilDateId(occurrence.startDate) &&
      civilDateId(window.lastDate) === civilDateId(occurrence.lastDate),
  );
  return canonical ? definition : undefined;
}

/** Tier-filtered sessions for a verified enabled occurrence. The caller still
 * checks the current live instant before offering admission. */
export function eligibleSessions(
  occurrence: FestivalOccurrence,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): FestivalSession[] {
  const definition = liveDefinition(occurrence, tier, definitions);
  return definition ? sessionsOf(definition, occurrence, tier) : [];
}

/** The live occurrence's activity metadata; match against the actual registry. */
export function eligibleActivities(
  occurrence: FestivalOccurrence,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): readonly FestivalReference[] {
  return (
    liveDefinition(occurrence, tier, definitions)?.activities.filter((a) =>
      tierAllows(a.minimumTier, tier),
    ) ?? []
  );
}

/** The live occurrence's individually tier-gated vendor metadata. */
export function eligibleVendors(
  occurrence: FestivalOccurrence,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): readonly FestivalReference[] {
  return (
    liveDefinition(occurrence, tier, definitions)?.vendors.filter((v) =>
      tierAllows(v.minimumTier, tier),
    ) ?? []
  );
}

function calendarRows(
  nowMs: number,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[],
  preview: boolean,
  includePlanned: boolean,
): FestivalScheduleRow[] {
  const { year } = civilDateAt(nowMs);
  const rows: FestivalScheduleRow[] = [];
  for (const definition of definitions) {
    if (
      !tierAllows(definition.minimumTier, tier) ||
      (definition.status === "planned" && !includePlanned)
    )
      continue;
    const locations = definition.locations.filter((location) =>
      locationAllowed(location, tier),
    );
    if (locations.length === 0) continue;
    const windows = windowsNear(definition, year)
      .filter((o) => o.endMs > nowMs && (preview || o.verified))
      .sort(sortOccurrences);
    const active = windows.filter((o) => isActive(o, nowMs));
    // Show all active windows; when none is active show the soonest future
    // window. A long festival and its next year's repeat aren't two rows.
    const visible = active.length > 0 ? active : windows.slice(0, 1);
    for (const occurrence of visible) {
      const on = isActive(occurrence, nowMs);
      rows.push({
        occurrence,
        label: definition.title,
        status: definition.status,
        locations,
        decor: definition.decor.filter((d) => tierAllows(d.minimumTier, tier)),
        activities: definition.activities.filter((a) =>
          tierAllows(a.minimumTier, tier),
        ),
        vendors: definition.vendors.filter((v) =>
          tierAllows(v.minimumTier, tier),
        ),
        sessions: sessionsOf(definition, occurrence, tier),
        on,
        inMs: on ? 0 : occurrence.startMs - nowMs,
        leftMs: on ? occurrence.endMs - nowMs : 0,
      });
    }
  }
  return rows.sort(
    (a, b) =>
      Number(b.on) - Number(a.on) ||
      sortOccurrences(a.occurrence, b.occurrence),
  );
}

/** Enabled and verified festivals, active ones first then forthcoming dates. */
export function festivalSchedule(
  nowMs: number,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): FestivalScheduleRow[] {
  return calendarRows(nowMs, tier, definitions, false, false);
}

/** All enabled live occurrences currently in their city-date interval. */
export function activeFestivals(
  nowMs: number,
  tier: ContentTier,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): FestivalOccurrence[] {
  return festivalSchedule(nowMs, tier, definitions)
    .filter((row) => row.on)
    .map((row) => row.occurrence);
}

/** Read-only preview. Dev builds may include planned entries; URL previews
 * in public builds only show enabled entries, including provisional dates. */
export function festivalPreviewSchedule(
  nowMs: number,
  tier: ContentTier,
  includePlanned: boolean,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
): FestivalScheduleRow[] {
  return calendarRows(nowMs, tier, definitions, true, includePlanned);
}
