// Tests for danceOffClock: reads wall time, advances to a dance-off start via
// devStartDanceOff, and tolerates release when no preview hold is active.
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { danceOffAt } from "../../../../game/events/danceOff.ts";
import {
  danceOffClock,
  devStartDanceOff,
  releaseDanceOffClock,
} from "./danceOffClock.ts";

describe("danceOffClock", () => {
  test("advances to a dance-off start and tolerates release when unheld", () => {
    const before = danceOffClock();
    devStartDanceOff();
    const after = danceOffClock();
    assert.ok(after >= before);
    assert.equal(danceOffAt(after).on, true);
    releaseDanceOffClock();
  });
});
