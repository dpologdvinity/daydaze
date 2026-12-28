// Tests for the city events that come to you: which one is live, where it is,
// and who is close enough to join.
import assert from "node:assert/strict";
import test from "node:test";
import { BANK_DOOR, HEIST_LENGTH, heistStart } from "./heist.ts";
import { CHASE_LENGTH, chaseStart } from "../traffic/chase.ts";
import { FLASHMOB_LENGTH, flashMobSpot, flashMobStart } from "./flashMob.ts";
import {
  CELEBRITY_LENGTH,
  celebrityStart,
  celebrityWhere,
} from "./celebrity.ts";
import {
  STORM_LENGTH,
  STORM_SHELTER,
  stormSlotFrom,
  stormStart,
} from "../weather/storm.ts";
import {
  BLACKOUT_LENGTH,
  SUBSTATION,
  blackoutSlotFrom,
  blackoutStart,
} from "./blackout.ts";
import {
  CITY_EVENT_KINDS,
  CITY_EVENT_LADDER,
  CITY_EVENT_XP,
} from "./cityEventKinds.ts";
import {
  CITY_EVENTS,
  JOIN_RADIUS,
  canJoin,
  cityEventAt,
  distanceTo,
  pickOffer,
  type CityEvent,
  stillJoinable,
} from "./cityEvents.ts";

test("nothing is live before a heist and the one in progress is found", () => {
  const slot = 1000;
  const start = heistStart(slot);
  assert.equal(cityEventAt("heist", start - 1), null);
  const live = cityEventAt("heist", start + 10);
  assert.ok(live);
  assert.equal(live.kind, "heist");
  assert.equal(live.slot, slot);
  assert.deepEqual(live.where, BANK_DOOR);
  assert.equal(Math.round(live.left), HEIST_LENGTH - 10);
  assert.equal(cityEventAt("heist", start + HEIST_LENGTH), null);
});

test("a chase's place follows the fleeing car", () => {
  const start = chaseStart(1000);
  const early = cityEventAt("chase", start + 1);
  const later = cityEventAt("chase", start + 8);
  assert.ok(early && later);
  assert.equal(early.slot, 1000);
  assert.notDeepEqual(early.where, later.where);
  assert.equal(cityEventAt("chase", start + CHASE_LENGTH), null);
});

test("a flash mob is live at its plaza spot, then over", () => {
  const start = flashMobStart(1000);
  assert.equal(cityEventAt("flashmob", start - 1), null);
  const live = cityEventAt("flashmob", start + 10);
  assert.ok(live);
  assert.equal(live.slot, 1000);
  assert.deepEqual(live.where, flashMobSpot(1000));
  assert.equal(Math.round(live.left), FLASHMOB_LENGTH - 10);
  assert.equal(cityEventAt("flashmob", start + FLASHMOB_LENGTH), null);
});

test("a celebrity's place follows her walk", () => {
  const start = celebrityStart(1000);
  const live = cityEventAt("celebrity", start + 20);
  assert.ok(live);
  assert.equal(live.slot, 1000);
  assert.deepEqual(live.where, celebrityWhere(1000, 20));
  assert.notDeepEqual(live.where, cityEventAt("celebrity", start + 21)?.where);
  assert.equal(cityEventAt("celebrity", start + CELEBRITY_LENGTH), null);
});

test("crowd events pay Fame and crime events pay Street", () => {
  assert.equal(CITY_EVENT_LADDER.flashmob, "fame");
  assert.equal(CITY_EVENT_LADDER.celebrity, "fame");
  assert.equal(CITY_EVENT_LADDER.heist, "street");
  assert.equal(CITY_EVENT_LADDER.chase, "street");
});

test("overlapping events: the joinable one wins over a nearer-listed far one", () => {
  const heist: CityEvent = {
    kind: "heist",
    slot: 1,
    where: BANK_DOOR,
    left: 9,
  };
  const mob: CityEvent = {
    kind: "flashmob",
    slot: 1,
    where: [-26, 30],
    left: 9,
  };
  const chase: CityEvent = {
    kind: "chase",
    slot: 1,
    where: [-26, 90],
    left: 9,
  };
  const inPlaza: [number, number] = [-24, 28];
  // the heist comes first in kind order, but only the mob is in reach
  assert.equal(pickOffer([heist, mob], inPlaza), mob);
  assert.equal(pickOffer([mob, heist], inPlaza), mob);
  // none in reach: the nearest, not the first
  assert.equal(pickOffer([heist, chase], inPlaza), chase);
  assert.equal(pickOffer([], inPlaza), null);
});

test("only someone within the join radius can join", () => {
  const live = cityEventAt("heist", heistStart(1000) + 5);
  assert.ok(live);
  const [x, z] = BANK_DOOR;
  assert.ok(canJoin(live, [x + JOIN_RADIUS - 1, z]));
  assert.ok(!canJoin(live, [x + JOIN_RADIUS + 1, z]));
  assert.equal(distanceTo(live, [x + 3, z + 4]), 5);
});

test("every kind pays Street XP and has a title", () => {
  for (const kind of CITY_EVENT_KINDS) {
    assert.ok(CITY_EVENTS[kind].title.length > 0);
    assert.ok(CITY_EVENT_XP[kind] > 0);
  }
});

test("a Join click counts only while the same event is live and you are still close", () => {
  const start = heistStart(1000);
  const live = cityEventAt("heist", start + 5);
  assert.ok(live);
  const [x, z] = BANK_DOOR;
  const near: [number, number] = [x + 3, z];
  const far: [number, number] = [x + JOIN_RADIUS + 1, z];
  assert.ok(stillJoinable(live, near, start + 5));
  assert.ok(!stillJoinable(live, far, start + 5));
  assert.ok(!stillJoinable(live, near, start + HEIST_LENGTH));
  assert.ok(!stillJoinable(live, near, heistStart(1001) + 5));
});

test("a storm and a blackout are live citywide, then over", () => {
  const slot = stormSlotFrom(1000);
  const storm = cityEventAt("storm", stormStart(slot) + 10);
  assert.ok(storm);
  assert.equal(storm.slot, slot);
  assert.deepEqual(storm.where, STORM_SHELTER);
  assert.equal(Math.round(storm.left), STORM_LENGTH - 10);
  assert.equal(cityEventAt("storm", stormStart(slot) + STORM_LENGTH), null);
  const night = blackoutSlotFrom(1000);
  const out = cityEventAt("blackout", blackoutStart(night) + 10);
  assert.ok(out);
  assert.equal(out.slot, night);
  assert.deepEqual(out.where, SUBSTATION);
  assert.equal(Math.round(out.left), BLACKOUT_LENGTH - 10);
  assert.equal(cityEventAt("blackout", blackoutStart(night) - 1), null);
});

test("storms and blackouts pay Street XP and have popup copy", () => {
  for (const kind of ["storm", "blackout"] as const) {
    assert.equal(CITY_EVENT_LADDER[kind], "street");
    assert.ok(CITY_EVENT_XP[kind] > 0);
    assert.ok(CITY_EVENTS[kind].title && CITY_EVENTS[kind].blurb);
  }
  assert.ok(CITY_EVENT_KINDS.includes("storm"));
  assert.ok(CITY_EVENT_KINDS.includes("blackout"));
});
