// The utility poles stand in the sidewalks of the side streets, off every
// road, and the wires between them hang pin to pin at crossarm height.
import assert from "node:assert/strict";
import test from "node:test";
import { ROAD_EDGES, ROAD_NODES } from "../layout.ts";
import { POLES, POLE_STREET_WIDTH, WIRE_HEIGHT, WIRE_SPANS } from "./poles.ts";

const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
function roadAt(x: number, z: number): boolean {
  return ROAD_EDGES.some((e) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) return false;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len2 = dx * dx + dz * dz;
    const t = Math.max(
      0,
      Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / len2),
    );
    const px = a[0] + dx * t - x;
    const pz = a[1] + dz * t - z;
    return Math.hypot(px, pz) < e.width / 2;
  });
}

test("poles line the side streets, in the sidewalk and off every road", () => {
  assert.ok(POLES.length > 20, `${POLES.length} poles`);
  for (const p of POLES)
    assert.ok(!roadAt(p.x, p.z), `pole on the road at ${p.x},${p.z}`);
  assert.ok(
    ROAD_EDGES.some((e) => e.width > POLE_STREET_WIDTH),
    "there are avenues",
  );
});

test("every span hangs between two poles at crossarm height, four wires a span", () => {
  assert.equal(WIRE_SPANS.length % 4, 0);
  for (const s of WIRE_SPANS) {
    assert.equal(s.from[1], WIRE_HEIGHT);
    assert.equal(s.to[1], WIRE_HEIGHT);
    const run = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]);
    assert.ok(run > 30 && run < 40, `span of ${run} m`);
    assert.ok(s.sag > 0 && s.sag < 1.5);
  }
});
