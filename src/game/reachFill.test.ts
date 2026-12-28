// reachableFrom: open floor reaches open floor, a blocker splits it, and a
// start that is blocked or off the floor reaches nothing.
import assert from "node:assert/strict";
import test from "node:test";
import type { WalkArea } from "./core/areaTypes.ts";
import { reachableFrom } from "./reachFill.ts";

const room = (blockers: WalkArea["blockers"]): WalkArea => ({
  surfaces: [
    [
      [0, 0],
      [10, 0],
      [10, 4],
      [0, 4],
    ],
  ],
  blockers,
  portals: [],
});

test("open floor reaches open floor and not the outside", () => {
  const reach = reachableFrom(room([]), [1, 2]);
  assert.ok(reach([9, 2]));
  assert.ok(!reach([12, 2]));
});

test("a wall across the room splits it", () => {
  const wall = [
    [4.8, -1],
    [5.2, -1],
    [5.2, 5],
    [4.8, 5],
  ] as const;
  const reach = reachableFrom(room([wall]), [1, 2]);
  assert.ok(reach([4, 2]));
  assert.ok(!reach([9, 2]));
});

test("a start inside a blocker or off the floor reaches nothing", () => {
  const block = [
    [1, 1],
    [3, 1],
    [3, 3],
    [1, 3],
  ] as const;
  assert.ok(!reachableFrom(room([block]), [2, 2])([5, 2]));
  assert.ok(!reachableFrom(room([]), [-3, 2])([1, 2]));
});
