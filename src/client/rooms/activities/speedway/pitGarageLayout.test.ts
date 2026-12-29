// Unit tests for the Speedway pit garage layout (pitGarageLayout.ts).
// Ensures the tire stack does not overlap the workbench box in SHELL.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SHELL, TYRES, TYRE_RADIUS } from "./pitGarageLayout.ts";

describe("pitGarageLayout", () => {
  it("keeps the tire stack clear of the workbench box", () => {
    const bench = SHELL.find(
      (b) => b.length === 4.6 && b.depth === 0.8 && b.z === -1.8,
    );
    assert.ok(bench, "workbench box must exist in SHELL");

    const minX = bench.x - bench.length / 2;
    const maxX = bench.x + bench.length / 2;
    const minZ = bench.z - bench.depth / 2;
    const maxZ = bench.z + bench.depth / 2;

    for (const tyre of TYRES) {
      const [tx, tz] = tyre.at;
      const closestX = Math.max(minX, Math.min(tx, maxX));
      const closestZ = Math.max(minZ, Math.min(tz, maxZ));
      const dist = Math.hypot(tx - closestX, tz - closestZ);
      assert.ok(
        dist >= TYRE_RADIUS,
        `tyre at (${tx}, ${tz}) overlaps bench (distance ${dist.toFixed(3)}m < radius ${TYRE_RADIUS}m)`,
      );
    }
  });
});
