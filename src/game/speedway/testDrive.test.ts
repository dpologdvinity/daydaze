// Free trial sessions use the actual road spec without ownership or rewards.
import assert from "node:assert/strict";
import { test } from "node:test";
import { startTestDrive } from "./testDrive.ts";
import { TRACKS } from "./track.ts";
import { hudOf } from "./session.ts";
import { carById, ROAD_CARS } from "../driving/roster.ts";

test("a road car loan creates a solo, non-reward practice race", () => {
  for (const spec of ROAD_CARS) {
    const session = startTestDrive(TRACKS[0], spec.id);
    assert.ok(session);
    assert.equal(session.practice, true);
    assert.equal(hudOf(session).practice, true);
    assert.equal(session.race.cars.length, 1);
    assert.equal(session.race.cars[0].spec, carById(spec.id));
  }
  assert.equal(startTestDrive(TRACKS[0], "zip-kart"), null);
  assert.equal(startTestDrive(TRACKS[0], "missing"), null);
});
