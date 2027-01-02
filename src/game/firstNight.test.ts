// Tests for the first-session night out (firstNight.ts): the three paths, the
// validated save field, choosing and switching a path, and one-time completion.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  NIGHT_PATHS,
  type FirstNight,
  cleanFirstNight,
  completeNight,
  pathFor,
  pickNightPath,
  withNightDone,
} from "./firstNight.ts";
import { ROOMS } from "./rooms.ts";
import { PRIZE_GAMES } from "./economy/prizes.ts";
import { GAME_LADDERS } from "./progression/prizeRewards.ts";
import { VENUE_PLACES } from "./city/places.ts";
import { ADULT_ROOMS } from "./core/age.ts";
import { BUILDINGS, CITY_AREA, CITY_SPAWN } from "./city/layout.ts";
import { isBlocked } from "./area.ts";
import { walkInArrival } from "./city/buildings/walkIns.ts";
import { isServiceId } from "./city/crowd/schedules.ts";
import { WALK_INS } from "./city/buildings/walkIns.ts";

test("one path per ladder, each a 13+ room with a prize game on that ladder", () => {
  assert.deepEqual(NIGHT_PATHS.map((p) => p.ladder).sort(), [
    "fame",
    "hustle",
    "street",
  ]);
  for (const p of NIGHT_PATHS) {
    assert.ok(PRIZE_GAMES.includes(p.game), p.game);
    assert.equal(GAME_LADDERS[p.game], p.ladder);
    assert.ok(ROOMS[p.room], p.room);
    assert.ok(!ADULT_ROOMS.has(p.room), `${p.room} is 13+`);
    assert.ok(!isServiceId(p.room), `${p.room} is always open`);
    assert.ok(p.action.length > 0 && p.controls.length > 0);
  }
});

test("each path's venue has a city door and a sidewalk landing near the spawn", () => {
  for (const p of NIGHT_PATHS) {
    const place = VENUE_PLACES.find((v) => v.room === p.room);
    assert.ok(place, `${p.room} has a map door`);
    const [x, z] = place.spawn.position;
    const [sx, sz] = CITY_SPAWN.position;
    // open street, a few steps from the building's door
    assert.equal(isBlocked(CITY_AREA, place.spawn.position), false, p.room);
    // a city door within a few steps, or (a walk-in venue) its open doorway
    const door = BUILDINGS.find((b) => b.door?.target === p.room)?.door;
    const walkIn = WALK_INS.find((w) => w.venue === p.room);
    assert.ok(
      door || walkIn,
      `${p.room} has a door or a walk-in on the street`,
    );
    const near = door
      ? [door.position]
      : (walkIn?.footprint ?? []).map((v): [number, number] => [v[0], v[1]]);
    assert.ok(
      near.some(([dx, dz]) => Math.hypot(x - dx, z - dz) < 25),
      `${p.room} landing by its entrance`,
    );
    // a short walk from where a new player starts
    assert.ok(Math.hypot(x - sx, z - sz) < 300, p.room);
  }
});

test("cleanFirstNight keeps a valid record and drops everything else", () => {
  assert.deepEqual(cleanFirstNight({ path: "fame", done: false }), {
    path: "fame",
    done: false,
  });
  assert.deepEqual(cleanFirstNight({ path: null, done: true }), {
    path: null,
    done: true,
  });
  for (const bad of [
    undefined,
    null,
    "x",
    [],
    {},
    { path: "nope", done: false },
    { path: "fame" },
    { path: "fame", done: "yes" },
  ])
    assert.equal(cleanFirstNight(bad), undefined);
});

test("choosing, switching and dismissing a path", () => {
  const a = pickNightPath(undefined, "street");
  assert.deepEqual(a, { path: "street", done: false });
  const b = pickNightPath(a, "hustle");
  assert.deepEqual(b, { path: "hustle", done: false });
  assert.deepEqual(pickNightPath(b, null), { path: null, done: false });
  // picking after finishing never reopens the night
  const done = { path: "fame", done: true } as const;
  assert.equal(pickNightPath(done, "street"), done);
});

test("completing any path's game finishes the night once", () => {
  const start = pickNightPath(undefined, "fame");
  const end = completeNight(start, "paintball");
  assert.deepEqual(end, { path: "street", done: true });
  // a second finish changes nothing (same object, so no save write)
  assert.equal(completeNight(end, "karaoke"), end);
});

test("other games, and players who never chose a path, are untouched", () => {
  const start = pickNightPath(undefined, "fame");
  assert.equal(completeNight(start, "hoops"), start);
  assert.equal(completeNight(undefined, "karaoke"), undefined);
  const dismissed = pickNightPath(start, null);
  assert.equal(completeNight(dismissed, "karaoke"), dismissed);
});

test("pathFor finds a path by ladder", () => {
  assert.equal(pathFor("fame")?.game, "karaoke");
  assert.equal(pathFor(null), undefined);
});

test("withNightDone updates a save-shaped object only when the night finishes", () => {
  const picked = { coins: 5, firstNight: pickNightPath(undefined, "hustle") };
  const paid = withNightDone(picked, "sushi");
  assert.deepEqual(paid, {
    coins: 5,
    firstNight: { path: "hustle", done: true },
  });
  assert.equal(withNightDone(picked, "hoops"), picked);
  const none: { coins: number; firstNight?: FirstNight } = { coins: 5 };
  assert.equal(withNightDone(none, "karaoke"), none);
});
