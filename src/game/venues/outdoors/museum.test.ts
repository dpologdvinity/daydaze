// Museum exhibits stand in the hall with a clear spot to look from.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import { DONATION_CASE, EXIT, EXHIBITS, viewpoint } from "./museum.ts";
import { ROOMS } from "../../core/rooms.ts";

test("every exhibit stands in the hall with a clear spot to look from", () => {
  const area = areaOf(ROOMS.museum);
  assert.equal(new Set(EXHIBITS.map((e) => e.kind)).size, EXHIBITS.length);
  for (const e of EXHIBITS) {
    assert.equal(isBlocked(area, e.at), true, e.title);
    assert.equal(isBlocked(area, viewpoint(e)), false, e.title);
    assert.ok(e.plaque.length > 60, e.title);
  }
  assert.equal(isBlocked(area, ROOMS.museum.spawn.position), false);
});

test("the community collection case leaves the entrance and viewing approach clear", () => {
  const area = areaOf(ROOMS.museum);
  assert.ok(isBlocked(area, DONATION_CASE));
  assert.ok(!isBlocked(area, [DONATION_CASE[0], DONATION_CASE[1] - 1.1]));
  assert.ok(!isBlocked(area, EXIT));
  assert.ok(!isBlocked(area, [0, 5]));
});
