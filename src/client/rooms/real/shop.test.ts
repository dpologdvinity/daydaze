// The pure parts of the shop helpers: a filled row stays inside its run and
// under its height, is the same every load, and shelf units hold their rows.
import assert from "node:assert/strict";
import { test } from "node:test";
import { seeded } from "../food/real/kit.ts";
import { fillRow, unitBooks, type Unit } from "./shop.ts";

test("a filled row stays inside its run and under its height", () => {
  const row = {
    a: [0, 0],
    b: [2, 0],
    y: 1,
    yaw: 0,
    maxH: 0.3,
    d: 0.2,
  } as const;
  const spines = fillRow(row, seeded(5));
  assert.ok(spines.length > 40, "a 2 m board holds dozens of books");
  for (const s of spines) {
    assert.ok(s.x >= 0 && s.x <= 2, `x ${s.x} inside the run`);
    assert.ok(s.h <= row.maxH + 1e-9, "no taller than the shelf");
    assert.equal(s.y, 1);
  }
});

test("a row is the same on every load", () => {
  const row = {
    a: [0, 0],
    b: [1, 1],
    y: 0,
    yaw: 0,
    maxH: 0.3,
    d: 0.2,
  } as const;
  assert.deepEqual(fillRow(row, seeded(9)), fillRow(row, seeded(9)));
});

test("a unit gets books on every board, facing out", () => {
  const u: Unit = {
    cx: 0,
    cz: 0,
    yaw: Math.PI / 2,
    len: 3,
    depth: 0.36,
    height: 2,
    boards: [0.1, 0.5, 0.9],
  };
  const spines = unitBooks(u, seeded(3));
  for (const y of u.boards) assert.ok(spines.some((s) => s.y === y));
  // yaw PI / 2 faces +x: the books stand in front of the back edge (x > 0)
  assert.ok(spines.every((s) => s.x > 0 && s.yaw === Math.PI / 2));
});
