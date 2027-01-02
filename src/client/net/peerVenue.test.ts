// Tests physical local and server-reported peer venue resolution, including
// absent or malformed remote poses and standalone room coordinates.
import assert from "node:assert/strict";
import { test } from "node:test";
import { walkInArrival } from "../../game/city/buildings/walkIns.ts";
import {
  bothInVenue,
  localVenue,
  peerVenue,
  type VenueSession,
} from "./peerVenue.ts";

test("city peer venue needs a valid pose, including when the local player is inside", () => {
  const remotePlayers = new Map<string, unknown>();
  const session: VenueSession = {
    room: () => ({ roomId: "city" }),
    remotePlayers,
  };
  assert.equal(localVenue(session, "karaoke"), "karaoke");
  assert.equal(localVenue(session, null), "city");
  for (const value of [
    undefined,
    null,
    3,
    {},
    { next: null },
    { next: 2 },
    { next: { x: 1 } },
    { next: { x: "1", z: 2 } },
  ]) {
    remotePlayers.set("a", value);
    assert.equal(peerVenue(session, "a"), null);
    assert.equal(bothInVenue(session, "a", "karaoke", "karaoke"), false);
  }
  const arrival = walkInArrival("city", "karaoke");
  assert.ok(arrival);
  const [x, z] = arrival.position;
  remotePlayers.set("a", { next: { x, z } });
  assert.equal(peerVenue(session, "a"), "karaoke");
  assert.equal(bothInVenue(session, "a", "karaoke", "karaoke"), true);
  assert.equal(bothInVenue(session, "a", "karaoke", null), false);
  remotePlayers.set("a", { next: { x: 128, z: 66 } });
  assert.equal(peerVenue(session, "a"), "city");
});

test("standalone rooms ignore city coordinates and absent rooms resolve to null", () => {
  const remotePlayers = new Map<string, unknown>([["a", { name: "Alice" }]]);
  const session: VenueSession = {
    room: () => ({ roomId: "speedway" }),
    remotePlayers,
  };
  assert.equal(localVenue(session, "karaoke"), "speedway");
  assert.equal(peerVenue(session, "a"), "speedway");
  assert.equal(bothInVenue(session, "a", "speedway", "karaoke"), true);
  for (const missing of [
    null,
    undefined,
    { room: () => null, remotePlayers },
  ]) {
    assert.equal(localVenue(missing), null);
    assert.equal(peerVenue(missing, "a"), null);
    assert.equal(bothInVenue(missing, "a", "speedway"), false);
  }
});
