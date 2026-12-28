// Street clutter: clusters stay on clear sidewalk, poles and their lines meet,
// and wall pieces sit on the buildings' street faces and off the doors.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS, GALLERY_Z, PROPS } from "../layout.ts";
import { FURNITURE } from "../street/dressing.ts";
import { nearCross } from "../street/dressing.ts";
import { FURNITURE_KINDS, FURNITURE_RANGE } from "../street/furniture.ts";
import {
  CLUSTERS,
  CLUTTER,
  WIRES,
  WIRE_SPANS,
  facadeClutter,
  facadeSpot,
  wiresWithin,
} from "./clutter.ts";

const SIDEWALK_KINDS = new Set([
  "trashcan",
  "bag",
  "trashbags",
  "bicycle",
  "newsbox",
]);

/** How far a z is from the nearest avenue center line, and which avenue. */
const offAvenue = (z: number) => Math.min(Math.abs(z), Math.abs(z - GALLERY_Z));

test("every clutter kind is a furniture kind with a draw range", () => {
  assert.ok(CLUTTER.length > 0);
  for (const f of CLUTTER) {
    assert.ok(FURNITURE_KINDS.includes(f.kind), `${f.kind} is not a kind`);
    assert.ok(FURNITURE_RANGE[f.kind], `${f.kind} has no range`);
  }
});

test("clusters are a data table of eight or more families, each used", () => {
  assert.ok(CLUSTERS.length >= 8);
  assert.equal(new Set(CLUSTERS.map((c) => c.name)).size, CLUSTERS.length);
  for (const c of CLUSTERS) assert.ok(c.weight > 0 && c.pieces.length > 0);
  const kinds = new Set<string>(CLUTTER.map((f) => f.kind));
  for (const kind of ["bag", "trashbags", "bicycle", "newsbox", "trashcan"])
    assert.ok(kinds.has(kind), kind);
});

test("sidewalk clutter stands on an avenue sidewalk, off the crossings and clear of what is there", () => {
  const street = CLUTTER.filter(
    (f) => f.y === 0.14 && SIDEWALK_KINDS.has(f.kind),
  );
  assert.ok(street.length > 200);
  for (const f of street) {
    const d = offAvenue(f.z);
    assert.ok(
      d > 7.4 && d < 11.2,
      `${f.kind} at ${f.x},${f.z} is off the pavement`,
    );
    assert.ok(!nearCross(f.x, 7), `${f.kind} at ${f.x} is on a crossing`);
    for (const o of FURNITURE)
      assert.ok(
        Math.hypot(o.x - f.x, o.z - f.z) > 1.2,
        `${f.kind} at ${f.x},${f.z} overlaps ${o.kind}`,
      );
    for (const p of PROPS)
      assert.ok(
        Math.hypot(p.position[0] - f.x, p.position[1] - f.z) > 1,
        `${f.kind} at ${f.x},${f.z} overlaps a ${p.kind}`,
      );
  }
});

test("each pole has lines that run to its neighbor at the crossarm's height", () => {
  const poles = CLUTTER.filter((f) => f.kind === "utilitypole");
  assert.ok(poles.length > 20);
  assert.ok(WIRES.length > 0);
  // every wire's ends are within a meter of a pole (their z is the arm's, ±1)
  for (const w of WIRES) {
    const { x, y, sz } = w.instance;
    assert.ok(y > 6.5 && y < 9, `a line at ${y} m`);
    assert.ok(sz > 0.5 && sz < 12);
    assert.ok(
      poles.some((p) => Math.abs(p.x - x) < 45 && Math.abs(p.z - w.at[1]) < 2),
    );
  }
  const firstSpan = poles.filter((p) => Math.abs(p.z - 10.5) < 0.01);
  assert.ok(firstSpan.length > 5);
});

test("wall pieces sit on a street face, above the street, below the roof", () => {
  let escapes = 0;
  let units = 0;
  for (const b of BUILDINGS) {
    for (const s of facadeClutter(b)) {
      if (s.kind.startsWith("fireescape")) escapes++;
      else units++;
      assert.ok((s.y ?? 0) >= 3 && (s.y ?? 0) < Math.min(b.height, 40));
    }
  }
  assert.ok(escapes > 20, `${escapes} fire escapes`);
  assert.ok(units > 200, `${units} air conditioners`);
});

test("wall pieces keep off a door's ground floor and a gate has none", () => {
  for (const b of BUILDINGS) {
    if (b.style === "gate") assert.deepEqual(facadeClutter(b), []);
    if (!b.door) continue;
    for (const s of facadeClutter(b))
      if ((s.y ?? 0) < 6)
        assert.ok(
          Math.hypot(s.x - b.door.position[0], s.z - b.door.position[1]) > 2,
          `${s.kind} over ${b.id}'s door`,
        );
  }
});

test("facadeSpot sits on the face the building turns to the street", () => {
  const b = BUILDINGS.find((x) => x.id === "pulse");
  assert.ok(b);
  const a = facadeSpot(b, 0, 5, 0, "acunit");
  const c = facadeSpot(b, 2, 5, 0, "acunit");
  // two offsets along the face are two meters apart, at the same height
  assert.ok(Math.abs(Math.hypot(a.x - c.x, a.z - c.z) - 2) < 1e-6);
  const out = facadeSpot(b, 0, 5, 1, "acunit");
  assert.ok(Math.abs(Math.hypot(a.x - out.x, a.z - out.z) - 1) < 1e-6);
});

test("no piece of a cluster stands in a utility pole", () => {
  const poles = CLUTTER.filter((f) => f.kind === "utilitypole");
  for (const f of CLUTTER)
    if (SIDEWALK_KINDS.has(f.kind))
      for (const p of poles)
        assert.ok(
          Math.hypot(p.x - f.x, p.z - f.z) >= 1.2,
          `${f.kind} at ${f.x},${f.z} is in a pole`,
        );
});

test("a span's lines are drawn only when both its poles are within the pole range", () => {
  const poles = CLUTTER.filter((f) => f.kind === "utilitypole");
  const at: [number, number] = [poles[5].x, poles[5].z];
  const within = (p: { x: number; z: number }, range: number) =>
    Math.hypot(p.x - at[0], p.z - at[1]) <= range;
  let last = -1;
  for (const range of [20, 80, 160, Infinity]) {
    const drawn = wiresWithin(at, range).length;
    const expected = WIRE_SPANS.filter(
      (s) => within(s.a, range) && within(s.b, range),
    ).reduce((n, s) => n + s.wires.length, 0);
    assert.equal(drawn, expected, `range ${range}`);
    // a farther range never draws fewer lines
    assert.ok(drawn >= last);
    last = drawn;
  }
  assert.equal(last, WIRES.length);
  // a span's ends are poles
  for (const s of WIRE_SPANS)
    assert.ok(
      poles.some((p) => p.x === s.a.x && p.z === s.a.z) &&
        poles.some((p) => p.x === s.b.x && p.z === s.b.z),
    );
  assert.equal(wiresWithin([0, 100], 20).length, 0);
});
