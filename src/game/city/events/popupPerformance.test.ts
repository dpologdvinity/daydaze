// Shared performance cue and opt-in progression tests for rotating plaza visits.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cityEventAt } from "./cityEvents.ts";
import { popupSlotFrom, popupStart, POPUP_LENGTH } from "./popups.ts";
import {
  performanceCue,
  performanceKind,
  startPerformance,
  respondToCue,
  performanceInRange,
  PERFORMANCE_CUES,
  performanceGain,
  type PerformanceKind,
} from "./popupPerformance.ts";

function live(kind: PerformanceKind) {
  const slot = popupSlotFrom(kind, 1000);
  const time = popupStart(slot) + 5;
  const event = cityEventAt(kind, time);
  assert.ok(event);
  return { event, time };
}

test("only performer and party use the same repeatable public cue sequence", () => {
  assert.equal(performanceKind("street-performer"), true);
  assert.equal(performanceKind("popup-party"), true);
  assert.equal(performanceKind("traveling-merchant"), false);
  const first = performanceCue("street-performer", 0, 0);
  assert.deepEqual(performanceCue("street-performer", 0, 3.9), first);
  assert.notEqual(performanceCue("street-performer", 0, 4).move, first.move);
  assert.notEqual(performanceCue("popup-party", 0, 0).move, first.move);
  assert.equal(performanceCue("street-performer", 0, -4).beat, -1);
  assert.ok(
    PERFORMANCE_CUES.includes(performanceCue("popup-party", 4, 999).move),
  );
});

test("four matching cues complete a run; wrong, stale, repeated and completed inputs are ignored", () => {
  const { event, time } = live("street-performer");
  let run = startPerformance(event, event.where, time);
  assert.ok(run);
  const wrong = PERFORMANCE_CUES.find(
    (move) => move !== performanceCue("street-performer", event.slot, 0).move,
  );
  assert.ok(wrong);
  assert.equal(respondToCue(run, wrong, 0), run);
  const first = respondToCue(
    run,
    performanceCue("street-performer", event.slot, 0).move,
    0,
  );
  assert.equal(first.hits, 1);
  assert.equal(
    respondToCue(
      first,
      performanceCue("street-performer", event.slot, 0).move,
      3,
    ),
    first,
  );
  assert.equal(
    respondToCue(
      first,
      performanceCue("street-performer", event.slot, -4).move,
      -4,
    ),
    first,
  );
  run = first;
  for (const now of [4, 8, 12])
    run = respondToCue(
      run,
      performanceCue("street-performer", event.slot, now).move,
      now,
    );
  assert.equal(run.hits, 4);
  assert.equal(
    respondToCue(
      run,
      performanceCue("street-performer", event.slot, 16).move,
      16,
    ),
    run,
  );
});

test("moving out, wrong event, expiry and insufficient time prevent participation", () => {
  const { event, time } = live("popup-party");
  assert.ok(startPerformance(event, event.where, time));
  assert.equal(startPerformance(event, [999, 999], time), null);
  assert.equal(
    startPerformance(
      { ...event, kind: "traveling-merchant" },
      event.where,
      time,
    ),
    null,
  );
  assert.equal(
    startPerformance(
      event,
      event.where,
      popupStart(event.slot) + POPUP_LENGTH - 10,
    ),
    null,
  );
  assert.equal(
    performanceInRange(
      event,
      event.where,
      popupStart(event.slot) + POPUP_LENGTH,
    ),
    false,
  );
  assert.equal(
    performanceInRange({ ...event, slot: event.slot + 3 }, event.where, time),
    false,
  );
  assert.equal(
    performanceInRange(event, [event.where[0] + 8, event.where[1]], time),
    true,
  );
  assert.equal(
    performanceInRange(event, [event.where[0] + 8.1, event.where[1]], time),
    false,
  );
  assert.equal(performanceGain(0), 0.3);
  assert.equal(performanceGain(36), 0);
  assert.ok(performanceGain(18) > 0);
});
