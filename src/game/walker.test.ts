// The walker: step length scales with speed, targets are reached then forgotten,
// yaw eases toward travel, blocked edges stop it, and a portal fires once per visit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlocked, roomArea } from "./area.ts";
import { CITY_AREA } from "./city/layout.ts";
import { ROOMS } from "./rooms.ts";
import { createWalker, SIM_STEP, setTarget, stepWalker } from "./walker.ts";
import { WALK_SPEED, type Vec2 } from "./walk.ts";

const plaza = roomArea(ROOMS.plaza);

test("one step moves WALK_SPEED times the step length, however often steps run", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  const r = stepWalker(w, plaza, [0, 1], SIM_STEP);
  assert.equal(r.moved, true);
  // a 50 Hz step is 4.4 cm at walking pace
  assert.ok(
    Math.abs(w.pos[1] - WALK_SPEED * SIM_STEP) < 1e-9,
    `moved ${w.pos[1]}`,
  );
  assert.equal(w.pos[0], 0);
});

test("a target is reached and then forgotten", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  setTarget(w, plaza, [2, 0]);
  let steps = 0;
  while (w.target && steps < 500) {
    stepWalker(w, plaza, null, SIM_STEP);
    steps++;
  }
  assert.equal(w.target, null);
  assert.ok(Math.hypot(w.pos[0] - 2, w.pos[1]) < 1e-9);
  assert.ok(steps < 500);
});

test("the yaw eases towards the way the walker is going", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  for (let i = 0; i < 100; i++) stepWalker(w, plaza, [1, 0], SIM_STEP);
  assert.ok(Math.abs(w.yaw - Math.PI / 2) < 0.05, `yaw ${w.yaw}`);
});

test("walking into a blocked edge stops the walker", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  // the plaza's back wall sits at z = -7
  for (let i = 0; i < 400; i++) stepWalker(w, plaza, [0, -1], SIM_STEP);
  assert.ok(w.pos[1] >= -7 - 1e-9);
  const r = stepWalker(w, plaza, [0, -1], SIM_STEP);
  assert.equal(r.moved, false);
});

test("a portal fires once per visit and then the walker is leaving", () => {
  const w = createWalker({ position: [0, -5.6], yaw: 0 });
  let fired = 0;
  for (let i = 0; i < 40; i++) {
    const r = stepWalker(w, plaza, [0, -1], SIM_STEP);
    if (r.portal) fired++;
  }
  assert.equal(fired, 1);
  assert.equal(w.leaving, true);
  const after = stepWalker(w, plaza, [0, 1], SIM_STEP);
  assert.deepEqual(after, { moved: false, portal: null });
});

test("the city door fires from the sidewalk without any frame timing", () => {
  // the Back Room's unmarked door (the Velvet Room's is a walk-in doorway)
  const w = createWalker({ position: [151, -9], yaw: 0 });
  let portal = null;
  for (let i = 0; i < 400 && !portal; i++) {
    portal = stepWalker(w, CITY_AREA, [0, -1], SIM_STEP).portal;
  }
  assert.equal(portal?.target, "back-room");
});

test("a speed scale covers ground faster, as on skates", () => {
  const open: Vec2[] = [
    [-50, -50],
    [50, -50],
    [50, 50],
    [-50, 50],
  ];
  const area = { surfaces: [open], blockers: [], portals: [] };
  const a = createWalker({ position: [0, 0], yaw: 0 });
  const b = createWalker({ position: [0, 0], yaw: 0 });
  a.target = b.target = [0, 40];
  for (let i = 0; i < 60; i++) {
    stepWalker(a, area, null, 1 / 60);
    stepWalker(b, area, null, 1 / 60, 1.8);
  }
  assert.ok(b.pos[1] > a.pos[1] * 1.6, `${b.pos[1]} vs ${a.pos[1]}`);
});

test("starts and turns are snappy: full pace at once, a quarter turn in under 0.3 s", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  stepWalker(w, plaza, [0, 1], SIM_STEP);
  assert.ok(Math.abs(w.pos[1] - WALK_SPEED * SIM_STEP) < 1e-9);
  const t = createWalker({ position: [0, 0], yaw: 0 });
  const steps = Math.round(0.3 / SIM_STEP);
  for (let i = 0; i < steps; i++) stepWalker(t, plaza, [1, 0], SIM_STEP);
  assert.ok(Math.abs(t.yaw - Math.PI / 2) < 0.1, `yaw ${t.yaw}`);
});

test("a ten-meter walk takes under five seconds", () => {
  const w = createWalker({ position: [-5, 0], yaw: Math.PI / 2 });
  setTarget(w, plaza, [5, 0]);
  let steps = 0;
  while (w.target && steps < 1000) {
    stepWalker(w, plaza, null, SIM_STEP);
    steps++;
  }
  assert.ok(steps * SIM_STEP < 5, `${steps * SIM_STEP}s`);
});

const gallery = roomArea(ROOMS.gallery);
const northSeat: Vec2 = [-0.6, -0.65];

test("a routed walk keeps the final target visible and reaches it without touching furniture", () => {
  const w = createWalker(ROOMS.gallery.spawn);
  setTarget(w, gallery, northSeat);
  let steps = 0;
  while (w.target && steps++ < 500) {
    assert.deepEqual(w.target, northSeat);
    stepWalker(w, gallery, null, SIM_STEP);
    assert.equal(isBlocked(gallery, w.pos), false);
  }
  assert.deepEqual(w.pos, northSeat);
  assert.equal(w.target, null);
  assert.equal(w.route, undefined);
});

test("a new click replaces a detour and a movement key cancels it", () => {
  const w = createWalker(ROOMS.gallery.spawn);
  setTarget(w, gallery, northSeat);
  assert.ok(w.route);
  stepWalker(w, gallery, null, SIM_STEP);

  const southSeat: Vec2 = [0.6, 0.65];
  setTarget(w, gallery, southSeat);
  assert.equal(w.route, undefined);
  for (let i = 0; w.target && i < 500; i++)
    stepWalker(w, gallery, null, SIM_STEP);
  assert.deepEqual(w.pos, southSeat);

  setTarget(w, gallery, northSeat);
  assert.ok(w.route);
  stepWalker(w, gallery, [0, 1], SIM_STEP);
  assert.equal(w.target, null);
  assert.equal(w.route, undefined);
  const stopped = w.pos;
  assert.equal(stepWalker(w, gallery, null, SIM_STEP).moved, false);
  assert.deepEqual(w.pos, stopped);
});

test("an external cancellation clears the route and an exit click fires its portal", () => {
  const w = createWalker({ position: northSeat, yaw: 0 });
  const exit = gallery.portals[0];
  setTarget(w, gallery, exit.position);
  assert.ok(w.route);
  w.target = null;
  assert.equal(stepWalker(w, gallery, null, SIM_STEP).moved, false);
  assert.equal(w.route, undefined);
  setTarget(w, gallery, exit.position);
  let fired = null;
  for (let i = 0; w.target && i < 500; i++)
    fired = stepWalker(w, gallery, null, SIM_STEP).portal;
  assert.equal(fired, exit);
  assert.equal(w.route, undefined);
});

test("an unobstructed seat click uses the ordinary direct walk", () => {
  const w = createWalker(ROOMS.gallery.spawn);
  const southSeat: Vec2 = [0.6, 0.65];
  setTarget(w, gallery, southSeat);
  assert.equal(w.route, undefined);
  assert.deepEqual(w.target, southSeat);
});
