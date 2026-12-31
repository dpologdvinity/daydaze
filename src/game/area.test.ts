// Walkable-area clamping over several surfaces and blockers: a body stays clear of
// blockers, slides along their faces, and a bad step stays put.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clampToArea,
  isBlocked,
  roomArea,
  stepInArea,
  type WalkArea,
} from "./area.ts";
import { ROOMS } from "./rooms.ts";
import { clampToWalkable, type Vec2 } from "./core/walk.ts";

const open: WalkArea = {
  surfaces: [
    [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ],
  ],
  blockers: [
    [
      [4, 4],
      [6, 4],
      [6, 6],
      [4, 6],
    ],
  ],
  portals: [],
};

test("a single surface clamps exactly like clampToWalkable", () => {
  const { walkable } = ROOMS.plaza;
  for (const p of [
    [0, 0],
    [-20, 3],
    [5, 30],
    [11, -2],
  ] satisfies Vec2[]) {
    assert.deepEqual(
      clampToArea(roomArea(ROOMS.plaza), p),
      clampToWalkable(walkable, p),
    );
  }
});

test("several surfaces clamp to the nearest one", () => {
  const area: WalkArea = {
    surfaces: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      [
        [10, 0],
        [11, 0],
        [11, 1],
        [10, 1],
      ],
    ],
    blockers: [],
    portals: [],
  };
  assert.deepEqual(clampToArea(area, [9, 0.5]), [10, 0.5]);
  assert.deepEqual(clampToArea(area, [0.5, 0.5]), [0.5, 0.5]);
});

test("a body keeps clear of a blocker's edge", () => {
  assert.equal(isBlocked(open, [5, 5]), true);
  assert.equal(isBlocked(open, [3.8, 5]), true);
  assert.equal(isBlocked(open, [3.5, 5]), false);
  assert.equal(isBlocked(open, [1, 1]), false);
});

test("walking into a blocker stops at its face and never enters it", () => {
  let pos: Vec2 = [1, 5];
  for (let i = 0; i < 100; i++) {
    pos = stepInArea(open, pos, [9, 5], 0.1);
    assert.equal(
      isBlocked(open, pos),
      false,
      `stepped into a blocker at ${pos}`,
    );
  }
  assert.ok(pos[0] > 3 && pos[0] < 4, `stopped at x=${pos[0]}`);
  assert.equal(pos[1], 5);
});

test("stepInArea with an out pair writes into it and returns it", () => {
  const out: [number, number] = [0, 0];
  const got = stepInArea(open, [1, 5], [9, 5], 0.1, out);
  assert.equal(got, out);
  assert.deepEqual(out, stepInArea(open, [1, 5], [9, 5], 0.1));
  // `out` may be the start pair itself
  const pos: [number, number] = [1, 5];
  assert.equal(stepInArea(open, pos, [9, 5], 0.1, pos), pos);
  assert.deepEqual(pos, stepInArea(open, [1, 5], [9, 5], 0.1));
});

test("walking diagonally into a blocker slides along its face", () => {
  let pos: Vec2 = [1, 3];
  for (let i = 0; i < 200; i++) pos = stepInArea(open, pos, [9, 9], 0.1);
  // It cannot pass the blocker's left face at x = 4, so it slides past along it.
  assert.ok(pos[1] > 6, `slid to z=${pos[1]}`);
});

test("a walker meeting a blocker's corner on the diagonal rounds it", () => {
  // just outside the rounded corner at (6, 6), at its 45 degree point, bound
  // past it: both axis slides are blocked there, and she used to stand still
  let pos: Vec2 = [6.253, 6.253];
  const goal: Vec2 = [2.8, 5.1];
  for (let i = 0; i < 2000; i++) pos = stepInArea(open, pos, goal, 0.022);
  assert.ok(
    Math.hypot(pos[0] - goal[0], pos[1] - goal[1]) < 0.3,
    `stopped at ${pos.join(",")}`,
  );
});

test("a step with bad input stays where it is", () => {
  assert.deepEqual(stepInArea(open, [1, 1], [Number.NaN, 0], 0.5), [1, 1]);
  assert.deepEqual(stepInArea(open, [1, 1], [5, 1], 0), [1, 1]);
});

test("the blocker index agrees with testing every blocker", () => {
  // a field of small blockers, checked on a grid of points against a full scan
  const blockers: Vec2[][] = [];
  for (let x = 1; x < 60; x += 7) {
    for (let z = 2; z < 60; z += 9) {
      blockers.push([
        [x, z],
        [x + 1.5, z],
        [x + 1.5, z + 1],
        [x, z + 1],
      ]);
    }
  }
  const field: WalkArea = {
    surfaces: [
      [
        [0, 0],
        [70, 0],
        [70, 70],
        [0, 70],
      ],
    ],
    blockers,
    portals: [],
  };
  for (let x = -1; x < 70; x += 0.37) {
    for (let z = -1; z < 70; z += 0.41) {
      const brute = blockers.some((b) => {
        const scan: WalkArea = { surfaces: [], blockers: [b], portals: [] };
        return isBlocked(scan, [x, z]);
      });
      assert.equal(isBlocked(field, [x, z]), brute, `at ${x},${z}`);
    }
  }
});

test("a walker starting outside its surface recovers at the nearest legal edge", () => {
  assert.deepEqual(stepInArea(open, [-2, 1], [1, 1], 0.1), [0, 1]);
});

test("one long step cannot jump a thin wall", () => {
  const walled: WalkArea = {
    ...open,
    blockers: [
      [
        [2, -1],
        [2.2, -1],
        [2.2, 11],
        [2, 11],
      ],
    ],
  };
  assert.ok(stepInArea(walled, [1, 1], [4, 1], 12)[0] < 2);
});
