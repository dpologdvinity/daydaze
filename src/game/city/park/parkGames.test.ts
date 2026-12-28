// Rules and walkable placements for Uptown Park's on-foot games.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_AREA } from "../layout.ts";
import { CITY_SOLIDS } from "../citySolids.ts";
import { groundHeightAt } from "../buildings/ground.ts";
import {
  BODY_HEIGHT,
  KNEE_HEIGHT,
  circleVsSolidMtv,
} from "../../core/solids.ts";
import { BODY_RADIUS } from "../../core/areaTypes.ts";
import { clampToArea, isBlocked } from "../../area.ts";
import type { Vec2 } from "../../core/walk.ts";
import {
  FIELD_GATE,
  FIELD_GAMES,
  FIELD_POINTS,
  beginMemory,
  CHASE_RADIUS,
  chaseAngle,
  activeFieldPoint,
  fieldBest,
  fieldResult,
  startFieldGame,
  stepFieldGame,
  type FieldRun,
} from "./parkGames.ts";

const touch = (run: FieldRun, id: string, now: number) => {
  const point = FIELD_POINTS.find((p) => p.id === id);
  assert.ok(point, id);
  return stepFieldGame(run, now, point.x, 0.14, point.z, true);
};

function blockedBySolid([x, z]: Vec2): boolean {
  const y = groundHeightAt(x, z);
  return CITY_SOLIDS.some(
    (solid) =>
      solid.baseY < y + BODY_HEIGHT &&
      solid.topY > y + KNEE_HEIGHT &&
      circleVsSolidMtv(x, z, BODY_RADIUS, solid, { x: 0, z: 0, depth: 0 }),
  );
}

test("the start and every marker have room to approach on foot", () => {
  for (const point of [FIELD_GATE, ...FIELD_POINTS]) {
    for (const [dx, dz] of [
      [0, 0],
      [0.65, 0],
      [-0.65, 0],
      [0, 0.65],
      [0, -0.65],
    ]) {
      const at: Vec2 = [point.x + dx, point.z + dz];
      assert.deepEqual(clampToArea(CITY_AREA, at), at, point.id);
      assert.equal(isBlocked(CITY_AREA, at), false, `${point.id} ${dx} ${dz}`);
      assert.equal(blockedBySolid(at), false, `${point.id} ${dx} ${dz}`);
    }
  }
});

test("Fountain Dash needs every checkpoint in order and laps are compared by time", () => {
  const start = startFieldGame("dash", 1000, 0);
  assert.equal(touch(start, start.route[1], 2000), start);
  const won = start.route.reduce(
    (run, id, i) => touch(run, id, 2000 + i * 2000),
    start,
  );
  assert.equal(won.result, "finished");
  assert.equal(fieldResult(won), 1000 + (start.route.length - 1) * 2000);
  assert.equal(fieldBest(won, 100), 100);
  assert.equal(fieldBest(won, undefined), fieldResult(won));
  const timeout = touch(start, start.route[0], 1000 + FIELD_GAMES.dash.limit);
  assert.equal(timeout.result, "time");
  assert.equal(fieldBest(timeout, undefined), undefined);
  assert.equal(touch(timeout, start.route[0], 1001), timeout);
});

test("Petal Hunt has no clock, ignores revisits, and accepts any order", () => {
  const start = startFieldGame("hunt", 1000, 0);
  const second = startFieldGame("hunt", 1000, 1);
  assert.notDeepEqual(start.route, second.route);
  assert.equal(new Set(second.route).size, 5);
  const ids = [...start.route].reverse();
  const first = touch(start, ids[0], 80_000);
  assert.equal(first.count, 1);
  assert.equal(touch(first, ids[0], 90_000), first);
  const won = ids.slice(1).reduce((run, id) => touch(run, id, 100_000), first);
  assert.equal(won.result, "finished");
  assert.equal(fieldResult(won), ids.length);
  assert.equal(fieldBest(won, undefined), undefined);
});

test("Lantern Memory previews a different pattern next round and counts distinct mistakes", () => {
  const preview = startFieldGame("memory", 1000, 0);
  assert.notDeepEqual(preview.route, startFieldGame("memory", 1000, 1).route);
  assert.equal(touch(preview, preview.route[0], 100_000), preview);
  let run = beginMemory(preview, 100_000);
  assert.equal(beginMemory(run, 200_000), run);
  const wrong = run.route[2];
  run = touch(run, wrong, 101_000);
  assert.equal(run.strikes, 1);
  assert.equal(touch(run, wrong, 102_000), run);
  run = stepFieldGame(run, 103_000, FIELD_GATE.x, 0.14, FIELD_GATE.z, true);
  run = touch(run, wrong, 104_000);
  assert.equal(run.strikes, 2);
  const won = run.route.reduce((state, id) => touch(state, id, 105_000), run);
  assert.equal(won.result, "finished");
  assert.equal(fieldResult(won), 1);
  assert.equal(fieldBest(won, 3), 3);
  const failed = touch(run, run.route[1], 105_000);
  assert.equal(failed.result, "strikes");
});

test("a lantern registers even inside an inactive checkpoint's overlapping ring", () => {
  const preview = startFieldGame("memory", 0, 2);
  assert.equal(preview.route[0], "cube");
  const run = beginMemory(preview, 0);
  // This point lies in Cube's ring and the inactive Fountain west ring.
  const next = stepFieldGame(run, 1000, 248.5, 0.14, -283, true);
  assert.equal(next.count, 1);
  assert.equal(next.strikes, 0);
  const wrong = beginMemory(startFieldGame("memory", 0, 0), 0);
  assert.equal(stepFieldGame(wrong, 1000, 248.5, 0.14, -283, true).strikes, 1);
});

test("Stoplight Sprint gives time to stop, charges one fault per red, and needs green to score", () => {
  let run = startFieldGame("stoplight", 0, 0);
  const id = run.route[0];
  assert.equal(
    touch(run, id, 4300),
    run,
    "red grace still holds the checkpoint",
  );
  run = stepFieldGame(run, 4600, FIELD_GATE.x, 0.14, FIELD_GATE.z, true);
  run = touch(run, id, 4800);
  assert.equal(run.strikes, 1);
  assert.equal(run.count, 0);
  assert.equal(touch(run, id, 5200), run);
  run = touch(run, id, 6000);
  assert.equal(run.count, 1);
  assert.equal(run.strikes, 1);

  let failed = startFieldGame("stoplight", 0, 0);
  for (const time of [4600, 10600, 16600]) {
    failed = stepFieldGame(
      failed,
      time,
      FIELD_GATE.x,
      0.14,
      FIELD_GATE.z,
      true,
    );
    failed = stepFieldGame(
      failed,
      time + 100,
      FIELD_GATE.x,
      1,
      FIELD_GATE.z,
      true,
    );
  }
  assert.equal(failed.result, "strikes");
});

test("leaving the park or traveling ends a run, and passing above a marker does not score", () => {
  const start = startFieldGame("dash", 0, 0);
  const point = FIELD_POINTS.find((p) => p.id === start.route[0]);
  assert.ok(point);
  assert.equal(stepFieldGame(start, 1, point.x, 2, point.z, true), start);
  assert.equal(
    stepFieldGame(start, 1, point.x, 0.14, point.z, false).result,
    "left",
  );
  assert.equal(stepFieldGame(start, 1, 0, 0, 0, true).result, "left");
  const preview = startFieldGame("memory", 0, 0);
  assert.equal(stepFieldGame(preview, 1, 0, 0, 0, true).result, "left");
});

test("Firefly Chase follows a moving target, with clear space throughout every orbit", () => {
  let run = startFieldGame("chase", 0, 0);
  const first = activeFieldPoint(run);
  assert.ok(first);
  assert.equal(
    touch(run, first.id, 2000),
    run,
    "the center of an orbit does not count as a catch",
  );
  assert.notEqual(chaseAngle(run, 0), chaseAngle(run, 1000));

  for (let count = 0; count < run.route.length; count++) {
    const point = activeFieldPoint(run);
    assert.ok(point);
    for (let i = 0; i < 32; i++) {
      const angle = (i / 32) * Math.PI * 2;
      const at: Vec2 = [
        point.x + Math.cos(angle) * CHASE_RADIUS,
        point.z + Math.sin(angle) * CHASE_RADIUS,
      ];
      assert.equal(isBlocked(CITY_AREA, at), false, point.id);
      assert.equal(blockedBySolid(at), false, point.id);
    }
    const t = 2000 + count * 4000;
    const angle = chaseAngle(run, t);
    const x = point.x + Math.cos(angle) * CHASE_RADIUS;
    const z = point.z + Math.sin(angle) * CHASE_RADIUS;
    assert.equal(stepFieldGame(run, t, x, 2, z, true), run);
    run = stepFieldGame(run, t, x, 0.14, z, true);
    assert.equal(run.count, count + 1);
  }
  assert.equal(run.result, "finished");
  assert.equal(fieldBest(run, undefined), fieldResult(run));
  assert.equal(activeFieldPoint(run), undefined);
  const timeout = startFieldGame("chase", 0, 0);
  assert.equal(
    touch(timeout, first.id, FIELD_GAMES.chase.limit).result,
    "time",
  );
});
