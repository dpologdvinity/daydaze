// Layout checks for Skyline Supply: the grocer, cashier, guard, spawn and exit
// must stand inside the walkable floor and clear of every solid blocker.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pointInPolygon } from "../../core/walk.ts";
import {
  BLOCKERS,
  CASHIER,
  EXIT,
  FLOOR,
  GROCER,
  GUARD,
  PRODUCE,
  SPAWN,
} from "./market.ts";

test("market NPCs, spawn and exit stand inside the floor and clear of blockers", () => {
  const spots = [
    ["SPAWN", SPAWN],
    ["EXIT", EXIT],
    ["CASHIER", CASHIER],
    ["GUARD", GUARD],
    ["GROCER", GROCER],
  ] as const;

  for (const [name, pos] of spots) {
    assert.ok(pointInPolygon(FLOOR, pos), `${name} must be inside FLOOR`);
    for (const [i, blocker] of BLOCKERS.entries()) {
      assert.ok(
        !pointInPolygon(blocker, pos),
        `${name} must be clear of blocker #${i}`,
      );
    }
  }
});

test("GROCER stands right next to the produce counter", () => {
  const [gx, gz] = GROCER;
  const distX = Math.max(PRODUCE.x0 - gx, 0, gx - PRODUCE.x1);
  const distZ = Math.max(PRODUCE.z0 - gz, 0, gz - PRODUCE.z1);
  const dist = Math.hypot(distX, distZ);
  assert.ok(dist > 0.3, `GROCER should not overlap PRODUCE (${dist})`);
  assert.ok(dist <= 1.2, `GROCER should stand close to PRODUCE (${dist})`);
});
