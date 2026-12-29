// Studio instruments are played from open floor and found from there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOf, isBlocked } from "../../area.ts";
import { ROOMS } from "../../rooms.ts";
import { STATIONS, isStation, stationNear } from "./studio.ts";

test("every instrument is played from open floor, and found from there", () => {
  for (const [id, s] of Object.entries(STATIONS)) {
    assert.equal(isBlocked(areaOf(ROOMS["music-studio"]), s.player), false, id);
    assert.equal(stationNear(s.player), id);
  }
  assert.equal(stationNear([7, 5]), null);
});

test("isStation accepts station ids only, not inherited object keys", () => {
  for (const id of Object.keys(STATIONS)) assert.equal(isStation(id), true, id);
  // These resolve through Object.prototype, so a bare `in` check lets them in.
  for (const id of ["toString", "constructor", "__proto__", "hasOwnProperty"])
    assert.equal(isStation(id), false, id);
});
