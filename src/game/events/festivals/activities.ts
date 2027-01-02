// Pure festival run admission and terminal state machine. A completion is an
// immutable candidate for the future passport transaction, which must verify
// its identity and authority before awarding anything. Preview results never
// have live authority. Nothing here writes a save or ordinary prize.
import { mayEnter, type ContentTier } from "../../core/age.ts";
import type { RoomId } from "../../core/roomTypes.ts";
import { civilDateAt, isCivilDate } from "./civilDate.ts";
import { FESTIVALS, type FestivalDefinition } from "./registry.ts";
import {
  festivalPreviewSchedule,
  festivalSchedule,
  type FestivalOccurrence,
} from "./schedule.ts";
import {
  FESTIVAL_ACTIVITIES,
  type FestivalActivityDefinition,
} from "./activityRegistry.ts";

export { FESTIVAL_ACTIVITIES } from "./activityRegistry.ts";

/** Finishing grace is bounded even for a longer round or reserved session. */
export const FESTIVAL_GRACE_MS = 180_000;
export type FestivalMode = "live" | "preview";
export type FestivalEntry = Readonly<{
  room: RoomId;
  tier: ContentTier;
  nowMs: number;
  mode: FestivalMode;
  /** Development previews may show a planned event; never live admission. */
  includePlanned: boolean;
}>;
export type FestivalActivityOffer = Readonly<{
  activity: FestivalActivityDefinition;
  occurrence: FestivalOccurrence;
  cutoffMs: number;
}>;

/** The physical room, tier, registered activity and canonical occurrence
 * must all agree. Reserved sessions may impose an earlier cutoff. */
export function activityOffer(
  id: string,
  entry: FestivalEntry,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
  activities: readonly FestivalActivityDefinition[] = FESTIVAL_ACTIVITIES,
): FestivalActivityOffer | null {
  const activity = activities.find((a) => a.id === id);
  if (
    !activity ||
    activity.room !== entry.room ||
    !mayEnter(entry.room, entry.tier === "adult") ||
    (activity.minimumTier === "adult" && entry.tier !== "adult")
  )
    return null;
  // Reject invalid epoch timestamps before calling the calendar conversion.
  if (
    !Number.isFinite(entry.nowMs) ||
    Math.abs(entry.nowMs) > 8.64e15 ||
    !isCivilDate(civilDateAt(entry.nowMs))
  )
    return null;
  const parents = definitions.filter((f) => f.id === activity.festivalId);
  const rows =
    entry.mode === "preview"
      ? festivalPreviewSchedule(
          entry.nowMs,
          entry.tier,
          entry.includePlanned,
          parents,
        )
      : festivalSchedule(entry.nowMs, entry.tier, parents);
  const row = rows.find(
    (r) => r.on && r.activities.some((a) => a.id === activity.id),
  );
  if (!row) return null;
  const session =
    activity.sessionId === undefined
      ? undefined
      : row.sessions.find(
          (s) =>
            s.sessionId === activity.sessionId &&
            entry.nowMs >= s.startMs &&
            entry.nowMs < s.endMs,
        );
  if (activity.sessionId !== undefined && !session) return null;
  return {
    activity,
    occurrence: row.occurrence,
    cutoffMs: session?.endMs ?? row.occurrence.endMs,
  };
}

/** The authority, identity and deadline of a run cannot change after entry. */
export type FestivalRunContext = Readonly<{
  occurrenceId: string;
  version: number;
  activityId: string;
  runId: string;
  entryMs: number;
  deadlineMs: number;
  mode: FestivalMode;
}>;
export type FestivalCompletion = Readonly<{
  context: FestivalRunContext;
  completedMs: number;
  score: number;
  qualified: boolean;
}>;
export type FestivalAbortReason =
  "left" | "expired" | "preview-changed" | "invalid-result" | "invalid-clock";
export type RunningFestivalRun = Readonly<{
  state: "running";
  context: FestivalRunContext;
}>;
export type FestivalRun =
  | RunningFestivalRun
  | Readonly<{
      state: "completed";
      context: FestivalRunContext;
      receipt: FestivalCompletion;
    }>
  | Readonly<{
      state: "aborted";
      context: FestivalRunContext;
      reason: FestivalAbortReason;
    }>;

/** New runs have a fresh caller-generated ID. A run admitted at the last
 * instant belongs to that occurrence throughout its bounded grace period. */
export function admitFestivalRun(
  id: string,
  entry: FestivalEntry,
  runId: string,
  definitions: readonly FestivalDefinition[] = FESTIVALS,
  activities: readonly FestivalActivityDefinition[] = FESTIVAL_ACTIVITIES,
): RunningFestivalRun | null {
  if (!/^[a-zA-Z0-9-]{1,80}$/.test(runId)) return null;
  const offer = activityOffer(id, entry, definitions, activities);
  if (!offer) return null;
  const context = Object.freeze({
    occurrenceId: offer.occurrence.id,
    version: offer.occurrence.version,
    activityId: id,
    runId,
    entryMs: entry.nowMs,
    deadlineMs: Math.min(
      entry.nowMs + offer.activity.maximumRoundMs,
      offer.cutoffMs + FESTIVAL_GRACE_MS,
    ),
    mode: entry.mode,
  });
  return Object.freeze({ state: "running", context });
}

/** Terminal state is stable, including on a repeated callback or teardown. */
export function abortFestivalRun(
  run: FestivalRun,
  reason: FestivalAbortReason,
): FestivalRun {
  return run.state === "running"
    ? Object.freeze({ state: "aborted", context: run.context, reason })
    : run;
}

/** The settlement deadline is exclusive. A completed receipt survives a
 * later expiry so the eventual ledger can retry the same outcome. */
export function expireFestivalRun(
  run: FestivalRun,
  nowMs: number,
): FestivalRun {
  if (!Number.isFinite(nowMs) || nowMs < run.context.entryMs)
    return abortFestivalRun(run, "invalid-clock");
  return nowMs >= run.context.deadlineMs
    ? abortFestivalRun(run, "expired")
    : run;
}

/** Only a complete game with a valid result produces a receipt. No score is
 * paid here; the future ledger must distinguish live, local and online authority. */
export function completeFestivalRun(
  run: FestivalRun,
  result: unknown,
  nowMs: number,
): FestivalRun {
  const current = expireFestivalRun(run, nowMs);
  if (current.state !== "running") return current;
  const activity = FESTIVAL_ACTIVITIES.find(
    (a) => a.id === current.context.activityId,
  );
  if (!activity) return abortFestivalRun(current, "invalid-result");
  const score = activity.round.validate(result);
  if (score === null) return abortFestivalRun(current, "invalid-result");
  const receipt = Object.freeze({
    context: current.context,
    completedMs: nowMs,
    score,
    qualified: score >= activity.round.target,
  });
  return Object.freeze({
    state: "completed",
    context: current.context,
    receipt,
  });
}
