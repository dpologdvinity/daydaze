// Glow Bowl's concourse layout: the trophy display is a solid, and the spawn,
// exit, bench seats and the shoe counter's front all stay reachable around it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { areaOf, isBlocked } from "../../world/area.ts";
import {
  BENCH_SEATS,
  BLOCKERS,
  COUNTER,
  EXIT,
  SPAWN,
  TROPHY_DISPLAY,
} from "./bowlingAlley.ts";
import { ROOMS } from "../../core/rooms.ts";
import { pointInPolygon, type Vec2 } from "../../world/walk.ts";

const room = ROOMS.bowling;
const area = areaOf(room);

test("the trophy display is solid for the player's body, and only its base", () => {
  const { x, z, half } = TROPHY_DISPLAY;
  assert.equal(isBlocked(area, [x, z]), true);
  assert.equal(isBlocked(area, [x + half + 0.05, z]), true, "body radius");
  assert.equal(isBlocked(area, [x + half + 0.6, z]), false);
  assert.ok(BLOCKERS.length >= 4);
});

test("spawn, exit, bench seats and the counter front stay reachable", () => {
  const G = 0.1;
  const key = (i: number, j: number) => `${i},${j}`;
  const free = (i: number, j: number) =>
    pointInPolygon(room.walkable, [i * G, j * G]) &&
    !isBlocked(area, [i * G, j * G]);
  const cell = (p: Vec2): [number, number] => [
    Math.round(p[0] / G),
    Math.round(p[1] / G),
  ];
  const start = cell(SPAWN);
  const seen = new Set([key(...start)]);
  const queue = [start];
  for (let q = 0; q < queue.length; q++) {
    const [i, j] = queue[q];
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const n: [number, number] = [i + di, j + dj];
      if (seen.has(key(...n)) || !free(...n)) continue;
      seen.add(key(...n));
      queue.push(n);
    }
  }
  const goals: [string, Vec2][] = [
    ["exit", EXIT],
    ["counter front", [(COUNTER.x0 + COUNTER.x1) / 2, COUNTER.z1 + 0.6]],
    ...BENCH_SEATS.map((s, i): [string, Vec2] => [`bench seat ${i}`, s]),
  ];
  for (const [name, at] of goals) {
    const [i, j] = cell(at);
    // a seat sits on the bench itself: its stand point is the open floor beside it
    const near = [
      [0, 0],
      [0, 5],
      [0, -5],
    ].some(([di, dj]) => seen.has(key(i + di, j + dj)));
    assert.equal(near, true, `${name} is cut off`);
  }
  // the pass between the display and the counter is a body wide
  const { x, half } = TROPHY_DISPLAY;
  assert.ok(COUNTER.x0 - (x + half) >= 0.8, "gap to the counter");
});
