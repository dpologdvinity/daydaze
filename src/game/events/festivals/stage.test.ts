// Stage reservations supersede a weekly night only while an eligible session
// explicitly owns that venue. The two schedules retain independent clocks.
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveStage } from "./stage.ts";
import type { FestivalSession } from "./schedule.ts";

const weekly = Date.UTC(2027, 9, 31, 23, 30); // Sunday disco night
const startMs = Date.UTC(2027, 10, 1, 0); // October 31, 20:00 New York
const endMs = startMs + 60_000;
const session: FestivalSession = {
  id: "halloween-night:2027-10-31:gala:2027-10-31",
  sessionId: "gala",
  occurrenceId: "halloween-night:2027-10-31",
  title: "Gala",
  location: { kind: "room", room: "roller-rink" },
  channel: "stage",
  priority: 30,
  minimumTier: "teen",
  status: "enabled",
  verified: true,
  startMs,
  endMs,
};

test("ordinary venue and existing weekly theme win without a reservation", () => {
  assert.deepEqual(resolveStage("plaza", weekly, startMs, "teen", [session]), {
    kind: "ordinary",
  });
  const winner = resolveStage("roller-rink", weekly, startMs, "teen", []);
  assert.equal(winner.kind, "weekly");
  if (winner.kind === "weekly") assert.equal(winner.night.id, "disco-night");
});

test("stage reservation is start-inclusive, end-exclusive and restores current weekly theme", () => {
  assert.equal(
    resolveStage("roller-rink", weekly, startMs - 1, "teen", [session]).kind,
    "weekly",
  );
  assert.deepEqual(
    resolveStage("roller-rink", weekly, startMs, "teen", [session]),
    { kind: "festival", session },
  );
  assert.equal(
    resolveStage("roller-rink", weekly, endMs - 1, "teen", [session]).kind,
    "festival",
  );
  assert.equal(
    resolveStage("roller-rink", weekly, endMs, "teen", [session]).kind,
    "weekly",
  );
  const nextClock = Date.UTC(2027, 10, 1, 5); // weekly disco just ended
  assert.equal(
    resolveStage("roller-rink", nextClock, endMs, "teen", [session]).kind,
    "ordinary",
  );
  // Reverting a date preview to live re-evaluates the festival interval alone.
  assert.equal(
    resolveStage("roller-rink", weekly, Date.UTC(2027, 10, 1, 4), "teen", [
      session,
    ]).kind,
    "weekly",
  );
});

test("planned, unverified, unrelated and restricted reservations do not replace the room stage", () => {
  for (const blocked of [
    { ...session, status: "planned" },
    { ...session, verified: false },
    { ...session, minimumTier: "adult" },
    { ...session, channel: "market" },
    {
      ...session,
      location: { kind: "neighborhood", neighborhood: "beachside" },
    },
  ] as const) {
    assert.equal(
      resolveStage("roller-rink", weekly, startMs, "teen", [blocked]).kind,
      "weekly",
    );
  }
  const restricted = { ...session, minimumTier: "adult" } as const;
  assert.deepEqual(
    resolveStage("roller-rink", weekly, startMs, "adult", [restricted]),
    { kind: "festival", session: restricted },
  );
});

test("conflicting sessions use explicit priority and a stable identity tie-break", () => {
  const low = { ...session, id: "a", priority: 10 };
  const first = { ...session, id: "b" };
  const second = { ...session, id: "c" };
  assert.deepEqual(
    resolveStage("roller-rink", weekly, startMs, "teen", [second, low, first]),
    { kind: "festival", session: first },
  );
  assert.deepEqual(
    resolveStage("roller-rink", weekly, startMs, "teen", [first, second, low]),
    { kind: "festival", session: first },
  );
});
