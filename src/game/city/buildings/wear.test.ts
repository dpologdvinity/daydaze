// The avenue's wear marks: on the road, off the crossings, the same every time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { EL_X0, EL_X1 } from "../traffic/el.ts";
import { ROAD_EDGES, ROAD_NODES } from "../layout.ts";
import { avenueWear, roadWear, shadeOffset, WEAR_TRIANGLES } from "./wear.ts";

test("the marks lie on the avenue, west to east, and are stable", () => {
  const marks = avenueWear();
  assert.ok(marks.length > 200 && marks.length < 900, `${marks.length}`);
  for (const m of marks) {
    assert.ok(m.x > EL_X0 - 10 && m.x < EL_X1 + 10);
    assert.ok(Math.abs(m.z) <= 7 + 0.01, `${m.kind} at z ${m.z}`);
    assert.ok(m.sx > 0 && m.sz > 0);
  }
  assert.deepEqual(avenueWear(), marks);
  assert.equal(WEAR_TRIANGLES, 2);
});

test("tracks, oil and patches stay out of the cross streets' mouths", () => {
  for (const m of avenueWear()) {
    if (m.kind === "drain" || m.kind === "cover") continue;
    for (const cross of [-320, -64, 64, 320])
      assert.ok(
        Math.abs(m.x - cross) > 5 + (m.kind === "track" ? 0 : 0),
        `${m.kind} at x ${m.x} by the cross street at ${cross}`,
      );
  }
});

test("a drain stands in each curb on every column pair", () => {
  const drains = avenueWear().filter((m) => m.kind === "drain");
  assert.ok(drains.length >= 60);
  assert.ok(drains.every((d) => Math.abs(Math.abs(d.z) - 6.55) < 0.01));
});

test("the deck's shade slides with the sun and stays on the road", () => {
  assert.equal(shadeOffset([0, 1, 0]), 0);
  assert.ok(shadeOffset([0, 0.5, 0.5]) < 0);
  assert.ok(shadeOffset([0, 0.5, -0.5]) > 0);
  assert.equal(shadeOffset([0, 0.1, 5]), -4);
  assert.equal(shadeOffset([0, -0.5, 0.2]), 0);
});

test("roadWear lays every kind of mark on the other roads, stably", () => {
  const marks = roadWear();
  assert.ok(marks.length > 100, `${marks.length}`);
  const kinds = new Set(marks.map((m) => m.kind));
  for (const k of ["track", "oil", "patch", "drain", "cover"] as const)
    assert.ok(kinds.has(k), `no ${k} marks`);
  for (const m of marks) {
    assert.ok(m.sx > 0 && m.sz > 0);
    assert.ok(Number.isFinite(m.x) && Number.isFinite(m.z));
    assert.ok(typeof m.yaw === "number");
  }
  assert.deepEqual(roadWear(), marks);
});

test("roadWear leaves the El span to avenueWear", () => {
  // every edge fully on the z = 0 avenue within |x| <= 192 is skipped
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const skipped = ROAD_EDGES.filter((e) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    return (
      a &&
      b &&
      a[1] === 0 &&
      b[1] === 0 &&
      Math.abs(a[0]) <= 192 &&
      Math.abs(b[0]) <= 192
    );
  });
  assert.ok(skipped.length > 0, "fixture: some edge lies under the El");
  const all = ROAD_EDGES.length;
  // marks per kept edge: at least the two gutters
  const gutters = roadWear().filter((m) => m.kind === "track" && m.sz === 0.55);
  assert.equal(gutters.length, (all - skipped.length) * 2);
});
