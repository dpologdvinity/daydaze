// The festival adapter admits only eligible rounds and produces immutable,
// validated terminal results independently of the ordinary minigame prizes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FESTIVALS } from "./registry.ts";
import { cityInstant } from "./civilDate.ts";
import {
  FESTIVAL_ACTIVITIES,
  activityOffer,
  admitFestivalRun,
  abortFestivalRun,
  expireFestivalRun,
  completeFestivalRun,
  type FestivalEntry,
} from "./activities.ts";

const activity = "fair-skee-ball";
const start = cityInstant({ year: 2027, month: 7, day: 1 });
const end = cityInstant({ year: 2027, month: 8, day: 1 });
const live = FESTIVALS.map((f) =>
  f.id === "boardwalk-fair" ? { ...f, status: "enabled" as const } : f,
);
const entry: FestivalEntry = {
  room: "boardwalk-arcade",
  tier: "teen",
  nowMs: start,
  mode: "live",
  includePlanned: false,
};
const completeGame = { rolls: [20, 20, 20, 20, 20, 20, 20, 20, 20] };

const admit = (options: Partial<FestivalEntry> = {}) =>
  admitFestivalRun(activity, { ...entry, ...options }, "run-1", live);

test("activity metadata links the real lane to its festival and only enabled live rounds are offered", () => {
  const definition = FESTIVALS.find((f) => f.id === "boardwalk-fair");
  assert.ok(definition?.activities.some((a) => a.id === activity));
  assert.equal(activityOffer(activity, entry), null);
  assert.equal(
    activityOffer(activity, { ...entry, includePlanned: true }),
    null,
  );
  assert.equal(activityOffer(activity, { ...entry, mode: "preview" }), null);
  assert.ok(
    activityOffer(activity, {
      ...entry,
      mode: "preview",
      includePlanned: true,
    }),
  );
  assert.ok(activityOffer(activity, entry, live));
  assert.equal(activityOffer("unknown", entry, live), null);
  assert.equal(
    activityOffer(activity, { ...entry, room: "plaza" }, live),
    null,
  );
  assert.equal(
    activityOffer(activity, { ...entry, nowMs: start - 1 }, live),
    null,
  );
  assert.equal(activityOffer(activity, { ...entry, nowMs: end }, live), null);
  assert.equal(activityOffer(activity, { ...entry, nowMs: NaN }, live), null);
  assert.equal(activityOffer(activity, { ...entry, nowMs: 9e15 }, live), null);
  assert.equal(activityOffer(activity, { ...entry, nowMs: -8e15 }, live), null);
  assert.equal(activityOffer(activity, entry, []), null);
  const gated = live.map((f) =>
    f.id === "boardwalk-fair"
      ? { ...f, activities: [{ id: activity, minimumTier: "adult" as const }] }
      : f,
  );
  assert.equal(activityOffer(activity, entry, gated), null);
  assert.ok(activityOffer(activity, { ...entry, tier: "adult" }, gated));
  assert.equal(admitFestivalRun(activity, entry, "", live), null);
});

test("run identity, occurrence version and deadline are fixed on admission, including cutoff grace", () => {
  const early = admit();
  assert.ok(early);
  assert.equal(early.context.deadlineMs, start + 120_000);
  assert.equal(early.context.occurrenceId, "boardwalk-fair:2027-07-01");
  assert.equal(early.context.activityId, activity);
  assert.equal(early.context.version, 1);
  assert.equal(early.context.runId, "run-1");
  assert.ok(Object.isFrozen(early.context));
  const late = admit({ nowMs: end - 1 });
  assert.ok(late);
  assert.equal(late.context.entryMs, end - 1);
  assert.equal(late.context.deadlineMs, end - 1 + 120_000);
  assert.equal(admit({ nowMs: end }), null);
  const afterCutoff = completeFestivalRun(late, completeGame, end + 1);
  assert.equal(afterCutoff.state, "completed");
  assert.equal(afterCutoff.context.occurrenceId, late.context.occurrenceId);
  assert.equal(
    completeFestivalRun(late, completeGame, late.context.deadlineMs).state,
    "aborted",
  );
});

test("completion validates full terminal game, threshold, preview, duplicate callbacks and aborts", () => {
  const run = admit();
  assert.ok(run);
  const result = completeFestivalRun(run, completeGame, start + 30_000);
  assert.equal(result.state, "completed");
  if (result.state !== "completed") assert.fail();
  assert.deepEqual(result.receipt, {
    context: run.context,
    completedMs: start + 30_000,
    score: 180,
    qualified: true,
  });
  assert.ok(Object.isFrozen(result.receipt));
  assert.equal(completeFestivalRun(result, { rolls: [] }, end), result);
  assert.equal(abortFestivalRun(result, "left"), result);
  assert.equal(expireFestivalRun(result, end), result);
  const low = completeFestivalRun(
    run,
    { rolls: Array.from({ length: 9 }, () => 10) },
    start + 30_000,
  );
  assert.equal(low.state === "completed" && low.receipt.qualified, false);
  for (const malformed of [
    null,
    1,
    {},
    { rolls: null },
    { rolls: [20] },
    { rolls: [...completeGame.rolls, 20] },
    { rolls: [...completeGame.rolls.slice(1), 99] },
  ]) {
    assert.deepEqual(
      completeFestivalRun(run, malformed, start + 10),
      abortFestivalRun(run, "invalid-result"),
    );
  }
  const retired = {
    ...run,
    context: { ...run.context, activityId: "retired-activity" },
  };
  assert.deepEqual(
    completeFestivalRun(retired, completeGame, start + 10),
    abortFestivalRun(retired, "invalid-result"),
  );
  const abandoned = abortFestivalRun(run, "left");
  assert.equal(
    completeFestivalRun(abandoned, completeGame, start + 10),
    abandoned,
  );
  assert.equal(expireFestivalRun(run, start), run);
  assert.deepEqual(
    expireFestivalRun(run, start - 1),
    abortFestivalRun(run, "invalid-clock"),
  );
  assert.deepEqual(
    expireFestivalRun(run, NaN),
    abortFestivalRun(run, "invalid-clock"),
  );
  assert.deepEqual(
    expireFestivalRun(run, run.context.deadlineMs),
    abortFestivalRun(run, "expired"),
  );
  const preview = admitFestivalRun(
    activity,
    { ...entry, mode: "preview", includePlanned: true },
    "preview-1",
  );
  assert.ok(preview);
  const previewResult = completeFestivalRun(preview, completeGame, start + 10);
  assert.equal(
    previewResult.state === "completed" && previewResult.receipt.context.mode,
    "preview",
  );
});

test("longer declared runs and reserved sessions cannot exceed cutoff grace", () => {
  const original = FESTIVAL_ACTIVITIES[0];
  assert.ok(original);
  const long = [{ ...original, maximumRoundMs: 600_000 }];
  const late = admitFestivalRun(
    activity,
    { ...entry, nowMs: end - 1 },
    "long",
    live,
    long,
  );
  assert.ok(late);
  assert.equal(late.context.deadlineMs, end + 180_000);
  const reserved = [{ ...original, sessionId: "skee-heat" }];
  const sessionDefs = live.map((f) =>
    f.id === "boardwalk-fair"
      ? {
          ...f,
          sessions: [
            {
              id: "skee-heat",
              title: "Skee heat",
              location: {
                kind: "room" as const,
                room: "boardwalk-arcade" as const,
              },
              channel: "stage" as const,
              priority: 1,
              minimumTier: "teen" as const,
              day: { kind: "each-day" as const },
              startTime: { hour: 12, minute: 0 },
              end: { durationMs: 60_000 },
            },
          ],
        }
      : f,
  );
  const noon = cityInstant(
    { year: 2027, month: 7, day: 1 },
    { hour: 12, minute: 0 },
  );
  assert.equal(activityOffer(activity, entry, sessionDefs, reserved), null);
  const heat = admitFestivalRun(
    activity,
    { ...entry, nowMs: noon + 59_999 },
    "heat",
    sessionDefs,
    reserved,
  );
  assert.ok(heat);
  assert.equal(heat.context.deadlineMs, noon + 59_999 + 120_000);
  const adult = [{ ...original, minimumTier: "adult" as const }];
  assert.equal(activityOffer(activity, entry, live, adult), null);
  assert.ok(activityOffer(activity, { ...entry, tier: "adult" }, live, adult));
  const restrictedRoom = [{ ...original, room: "green-haze" as const }];
  assert.equal(
    activityOffer(
      activity,
      { ...entry, room: "green-haze" },
      live,
      restrictedRoom,
    ),
    null,
  );
});
