// Every city's permanent find is accessible outdoors and can be collected once.
import assert from "node:assert/strict";
import test from "node:test";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import { payHobbyMilestones } from "../progression/activities.ts";
import { isBlocked, clampToArea } from "../area.ts";
import { pointInPolygon } from "../walk.ts";
import { BUILDINGS, CITY_AREA, CITY_SURFACES } from "./layout.ts";
import { neighborhoodAt } from "./cells.ts";
import {
  CITY_FINDS,
  cleanFinds,
  collectFind,
  findById,
  findClue,
  mergeFinds,
  nearestFind,
} from "./finds.ts";

test("216 individually named finds span all nine districts and eight sets", () => {
  assert.equal(CITY_FINDS.length, 216);
  assert.equal(new Set(CITY_FINDS.map((item) => item.id)).size, 216);
  assert.equal(new Set(CITY_FINDS.map((item) => item.title)).size, 216);
  assert.equal(new Set(CITY_FINDS.map((item) => item.set)).size, 8);
  assert.equal(new Set(CITY_FINDS.map((item) => item.district)).size, 9);
  for (const item of CITY_FINDS) {
    assert.equal(neighborhoodAt(item.position), item.district);
    assert.deepEqual(clampToArea(CITY_AREA, item.position), item.position);
    assert.equal(isBlocked(CITY_AREA, item.position), false, item.id);
    assert.ok(
      CITY_SURFACES.some(
        (s) =>
          s.kind === "sidewalk" && pointInPolygon(s.polygon, item.position),
      ),
      item.id,
    );
    assert.ok(
      !CITY_SURFACES.some(
        (s) => s.kind === "road" && pointInPolygon(s.polygon, item.position),
      ),
      item.id,
    );
    assert.ok(
      !BUILDINGS.some((b) => pointInPolygon(b.footprint, item.position)),
      item.id,
    );
  }
});

test("finds can only be collected in reach and survive merges and repeat taps", () => {
  const first = CITY_FINDS[0];
  const second = CITY_FINDS[1];
  assert.ok(first && second);
  assert.equal(nearestFind([], first.position)?.id, first.id);
  const empty: string[] = [];
  assert.equal(collectFind(empty, first.id, [100000, 100000]), empty);
  const picked = collectFind(empty, first.id, first.position);
  assert.deepEqual(picked, [first.id]);
  assert.equal(collectFind(picked, first.id, first.position), picked);
  assert.equal(nearestFind(picked, first.position), null);
  assert.deepEqual(cleanFinds([first.id, "bad", first.id]), [first.id]);
  assert.deepEqual(mergeFinds(picked, [second.id]), [first.id, second.id]);
  assert.equal(mergeFinds(picked, [first.id]), picked);
});

test("guest finds keep their permanent reward across a reload", () => {
  const save = createDefaultSave("Guest");
  const result = payHobbyMilestones({ ...save, finds: ["downtown-1"] });
  assert.equal(result.progression.xp.hustle, 10);
  const restored = loadSave(serializeSave(result), "Guest");
  assert.deepEqual(restored.finds, ["downtown-1"]);
  assert.equal(payHobbyMilestones(restored), restored);
});

test("findById resolves catalog ids and rejects unknown ones", () => {
  const first = CITY_FINDS[0];
  assert.ok(first);
  assert.equal(findById(first.id), first);
  assert.equal(findById("nowhere-0"), undefined);
});

test("findClue names a compass quadrant of the district for every find", () => {
  for (const item of CITY_FINDS)
    assert.match(findClue(item), /^(North|South)(west|east) sidewalks$/);
  const clues = new Set(CITY_FINDS.map(findClue));
  assert.equal(clues.size, 4);
});

test("cleanFinds drops non-arrays", () => {
  assert.deepEqual(cleanFinds("downtown-1"), []);
});
