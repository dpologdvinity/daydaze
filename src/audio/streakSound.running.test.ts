// The streak chime with a running fake context: longer for a bigger
// milestone, clamps out-of-range levels, and stops everything it starts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withRunningAudio } from "./recordingContext.ts";
import { playStreakMilestone } from "./streakSound.ts";

test("a bigger streak milestone plays more notes", () => {
  withRunningAudio((rec) => {
    assert.equal(playStreakMilestone(0), true);
    const small = rec.started;
    rec.started = 0;
    assert.equal(playStreakMilestone(1), true);
    assert.ok(rec.started > small);
  });
});

test("out-of-range levels clamp to the smallest and biggest chime", () => {
  withRunningAudio((rec) => {
    playStreakMilestone(-5);
    const low = rec.started;
    rec.started = 0;
    playStreakMilestone(0);
    assert.equal(rec.started, low);
    rec.started = 0;
    playStreakMilestone(9);
    const high = rec.started;
    rec.started = 0;
    playStreakMilestone(1);
    assert.equal(rec.started, high);
  });
});

test("every started source is stopped", () => {
  withRunningAudio((rec) => {
    playStreakMilestone(0.5);
    assert.equal(rec.stopped, rec.started);
  });
});
