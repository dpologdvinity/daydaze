// Hidden nightlife doors: recurring local hours, physical approach, safe
// ordinary venue arrival, and a bounded cosmetic discovery journal.
import assert from "node:assert/strict";
import { test } from "node:test";
import { portalAt } from "../../portals.ts";
import { mayEnter } from "../../core/age.ts";
import type { Vec2 } from "../../core/walk.ts";
import { CITY_AREA } from "../../city/layout.ts";
import { isBlocked, clampToArea, roomArea } from "../../area.ts";
import { ROOMS } from "../../rooms.ts";
import {
  adoptStoredSave,
  createDefaultSave,
  loadSave,
  serializeSave,
} from "../../save.ts";
import {
  AFTER_HOURS,
  afterHoursStatus,
  canEnterAfterHours,
  discoverAfterHours,
  cleanAfterHoursVisits,
  mergeAfterHoursVisits,
} from "./afterHours.ts";

test("nightly windows rotate at the transition and wrap safely across midnight", () => {
  assert.equal(afterHoursStatus("amber-door", 18.99).open, false);
  assert.equal(
    afterHoursStatus("amber-door", 19).theme?.label,
    "Amber card lounge",
  );
  assert.equal(
    afterHoursStatus("amber-door", 21).theme?.label,
    "Violet card lounge",
  );
  assert.equal(afterHoursStatus("amber-door", 23).open, false);
  assert.equal(afterHoursStatus("steel-door", 21.99).open, false);
  assert.equal(
    afterHoursStatus("steel-door", 22).theme?.label,
    "Cyan deck session",
  );
  assert.equal(
    afterHoursStatus("steel-door", 0).theme?.label,
    "Magenta deck session",
  );
  assert.equal(afterHoursStatus("steel-door", 2).open, false);
  assert.equal(afterHoursStatus("steel-door", NaN).open, false);
  assert.equal(afterHoursStatus("steel-door", 24).open, false);
});

test("both physical approach points, ordinary interior spawns and return landings are reachable", () => {
  for (const route of Object.values(AFTER_HOURS)) {
    assert.deepEqual(clampToArea(CITY_AREA, route.approach), route.approach);
    assert.equal(isBlocked(CITY_AREA, route.approach), false);
    assert.equal(
      isBlocked(roomArea(ROOMS[route.room]), route.spawn.position),
      false,
    );
    const exit = ROOMS[route.room].portals.find((p) => p.target === "city");
    assert.ok(exit);
    assert.equal(isBlocked(CITY_AREA, exit.targetSpawn.position), false);
    const position = { x: route.approach[0], y: 0, z: route.approach[1] };
    assert.equal(
      canEnterAfterHours(route.id, "city", "city", position, 22, true),
      true,
    );
    assert.equal(
      canEnterAfterHours(route.id, "city", "city", position, 12, true),
      false,
    );
    assert.equal(
      canEnterAfterHours(
        route.id,
        "city",
        "city",
        { ...position, x: position.x + 3 },
        22,
        true,
      ),
      false,
    );
    assert.equal(
      canEnterAfterHours(
        route.id,
        "city",
        "city",
        { ...position, y: 2 },
        22,
        true,
      ),
      false,
    );
    assert.equal(
      canEnterAfterHours(route.id, "city", route.room, position, 22, true),
      false,
    );
    assert.equal(
      canEnterAfterHours(route.id, route.room, route.room, position, 22, true),
      false,
    );
    assert.equal(
      canEnterAfterHours(route.id, "city", "city", position, 22, false),
      false,
    );
  }
});

test("legacy saves omit the optional discovery list and malformed or repeated IDs cannot create rewards", () => {
  const base = createDefaultSave("Kai");
  assert.equal(base.afterHoursVisits, undefined);
  const found = discoverAfterHours(base, "amber-door");
  assert.deepEqual(found.afterHoursVisits, ["amber-door"]);
  assert.equal(discoverAfterHours(found, "amber-door"), found);
  assert.equal(found.coins, base.coins);
  assert.equal(found.progression, base.progression);
  assert.deepEqual(loadSave(serializeSave(found), "Kai").afterHoursVisits, [
    "amber-door",
  ]);
  assert.deepEqual(
    cleanAfterHoursVisits(["amber-door", "bad", "amber-door", "steel-door"]),
    ["amber-door", "steel-door"],
  );
  assert.deepEqual(cleanAfterHoursVisits(null), []);
  assert.equal(
    mergeAfterHoursVisits(found.afterHoursVisits, ["amber-door"]),
    found.afterHoursVisits,
  );
  assert.deepEqual(
    mergeAfterHoursVisits(found.afterHoursVisits, ["steel-door"]),
    ["amber-door", "steel-door"],
  );
});

test("the route is a physical alley walk, clear of ordinary portal circles and teen-safe", () => {
  const walks: readonly (readonly Vec2[])[] = [
    [[167, -12], [167, -62], AFTER_HOURS["amber-door"].approach],
    [[130.5, 12], [130.5, 76], AFTER_HOURS["steel-door"].approach],
  ];
  for (const path of walks)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1];
      const [nx, nz] = path[i];
      const steps = Math.ceil(Math.hypot(nx - x, nz - z) / 0.25);
      for (let step = 0; step <= steps; step++) {
        const point: Vec2 = [
          x + ((nx - x) * step) / steps,
          z + ((nz - z) * step) / steps,
        ];
        assert.equal(isBlocked(CITY_AREA, point), false, JSON.stringify(point));
        assert.equal(portalAt(CITY_AREA, point), null, JSON.stringify(point));
      }
    }
  for (const route of Object.values(AFTER_HOURS))
    assert.equal(mayEnter(route.room, false), true);
  assert.equal(afterHoursStatus("amber-door", -1).open, false);
});

test("other tabs retain both discoveries for the same profile through storage adoption", () => {
  const base = createDefaultSave("Kai");
  const first = discoverAfterHours(base, "amber-door");
  const second = discoverAfterHours(base, "steel-door");
  const merged = adoptStoredSave(first, serializeSave(second), "Kai");
  assert.deepEqual(merged?.afterHoursVisits, ["steel-door", "amber-door"]);
  assert.deepEqual(merged?.progression, base.progression);
  const other = adoptStoredSave(
    first,
    serializeSave(createDefaultSave("Other")),
    "Other",
  );
  assert.equal(other?.afterHoursVisits, undefined);
});
