// Tests for the haunted escape's rooms: each depth is its own set, and each
// wrong door picks a scare to play in it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { DEPTH } from "./hauntedRun.ts";
import {
  HALL_CLOCK,
  HALL_GAP,
  MIRROR_TRANSOM,
  ROOM_SETS,
  roomSet,
  SCARES,
  scareFor,
} from "./hauntedSets.ts";

test("every depth of a run is a set, never the same one twice in a row", () => {
  for (const seed of [1, 7, 42, 999]) {
    let last = "";
    for (let d = 0; d < DEPTH; d++) {
      const set = roomSet(seed, d);
      assert.ok(ROOM_SETS.includes(set));
      assert.notEqual(set, last, `seed ${seed} depth ${d}`);
      last = set;
    }
    assert.equal(roomSet(seed, 3), roomSet(seed, 3));
  }
});

test("a run walks through at least five different sets", () => {
  const seen = new Set(Array.from({ length: DEPTH }, (_, d) => roomSet(5, d)));
  assert.ok(seen.size >= 5);
});

test("each wrong door picks a scare, with its line, never gore", () => {
  const kinds = new Set<string>();
  for (let d = 0; d < DEPTH; d++)
    for (let nerve = 1; nerve <= 3; nerve++) {
      const s = scareFor(11, d, nerve);
      assert.ok(SCARES.some((x) => x.kind === s.kind));
      assert.ok(s.line.length > 10);
      kinds.add(s.kind);
    }
  assert.ok(kinds.size >= 3);
  for (const s of SCARES)
    assert.doesNotMatch(s.line, /blood|gore|dead|corpse/i);
});

test("the hall clock stands on the cross wall's east end, clear of the escape's doors and furniture", () => {
  const [x, z] = HALL_CLOCK.at;
  const half = HALL_CLOCK.size.width / 2;
  // inside the east wall (x 7), against the wall's south face (z 1.2)
  assert.ok(x + half <= 7);
  assert.ok(z - HALL_CLOCK.size.depth / 2 >= 1.2);
  // east of the escape's last furniture slot (x up to 5.25) and rug (x 5)
  assert.ok(x - half > 5.3);
  // its blocker covers its body, from the wall out
  const xs = HALL_CLOCK.blocker.map(([bx]) => bx);
  const zs = HALL_CLOCK.blocker.map(([, bz]) => bz);
  assert.ok(Math.min(...xs) <= x - half && Math.max(...xs) >= x + half);
  assert.equal(Math.min(...zs), 1.2);
  assert.ok(Math.max(...zs) >= z + HALL_CLOCK.size.depth / 2);
});

test("the mirror transom hangs on a lintel over the gap, above head height, inside the wall's top", () => {
  const { x0, x1, under } = HALL_GAP;
  const { scale, size, centerX, centerY } = MIRROR_TRANSOM;
  assert.equal(centerX, (x0 + x1) / 2);
  // rolled on its side it is the model's height wide and its width tall
  const wide = size.height * scale;
  const tall = size.width * scale;
  assert.ok(wide <= x1 - x0);
  assert.ok(centerY - tall / 2 >= under && centerY + tall / 2 <= 2.8);
  // a 1.9 m doll clears the lintel
  assert.ok(under > 1.9);
});
