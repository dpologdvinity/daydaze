// The walk-in venues' seats in the city: each room's seats moved by its
// placement, so a seat inside the shell is where the room's chair stands.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlocked } from "../world/area.ts";
import { seatsIn } from "../world/seats.ts";
import { CITY_AREA } from "./layout.ts";
import { WALK_IN_SEATS } from "./walkInSeats.ts";
import { WALK_INS, cityPoint, walkInVenueAt } from "./walkIns.ts";

test("every walk-in room's seats come to the city, placed and turned", () => {
  for (const w of WALK_INS) {
    const local = seatsIn(w.venue);
    const placed = WALK_IN_SEATS.filter((s) => s.room === w.venue);
    assert.equal(placed.length, local.length, w.venue);
    local.forEach((s, i) => {
      const p = placed[i];
      assert.ok(p);
      const at = cityPoint(w.floor, s.at);
      assert.ok(Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) < 1e-9);
      assert.ok(Math.abs(p.yaw - (s.yaw + w.floor.yaw)) < 1e-9);
      assert.equal(p.height, s.height);
      assert.notEqual(p.id, s.id, "city ids differ from the room's");
    });
  }
  assert.ok(WALK_IN_SEATS.length > 0);
});

test("each placed seat's approach is inside its venue, clear of walls", () => {
  for (const s of WALK_IN_SEATS) {
    assert.equal(walkInVenueAt(...s.approach), s.room, s.id);
    assert.equal(isBlocked(CITY_AREA, s.approach), false, s.id);
  }
});
