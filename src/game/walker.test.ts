// The walker: step length scales with speed, targets are reached then forgotten,
// yaw eases toward travel, blocked edges stop it, and a portal fires once per visit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isBlocked, roomArea } from "./area.ts";
import type { WalkArea } from "./core/areaTypes.ts";
import { CITY_AREA } from "./city/layout.ts";
import { ROOMS } from "./rooms.ts";
import { MIN_HIT_SPEED } from "./city/traffic/carHits.ts";
import {
  applySupportMotion,
  createWalker,
  GRAVITY,
  JUMP_VY,
  markSeatExit,
  SIM_STEP,
  setTarget,
  stepSupportMotion,
  stepWalker,
  SUPPORT_KNOCKOFF_SPEED,
  SUPPORT_KNOCKOFF_VY,
} from "./walker.ts";
import { createNpcBody } from "./core/npcBodies.ts";
import { stepWalker3D } from "./walker3d.ts";
import { SEAT_EXIT_GRACE, type SolidVolume } from "./core/solids.ts";
import { WALK_SPEED, type Vec2 } from "./core/walk.ts";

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

const openArea: WalkArea = {
  surfaces: [
    [
      [-50, -50],
      [50, -50],
      [50, 50],
      [-50, 50],
    ],
  ],
  blockers: [],
  portals: [],
};

function box(
  id: string,
  cx: number,
  cz: number,
  hx: number,
  hz: number,
  topY: number,
  extra: Partial<SolidVolume> = {},
): SolidVolume {
  return {
    id,
    shape: { kind: "obb", cx, cz, hx, hz, yaw: 0 },
    baseY: 0,
    topY,
    role: "solid",
    climbable: false,
    ...extra,
  };
}

test("stepWalker3D: knee-high box auto-steps walker.y up to 0.40 and stays grounded", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  const statics = [box("step", 0, 1.0, 0.8, 0.5, 0.4)];
  for (let i = 0; i < 25; i++) {
    stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, { statics });
  }
  assert.equal(w.grounded, true);
  assert.equal(w.y, 0.4);
  assert.equal(w.supportId, "step");
});

test("stepWalker3D: curb step-down snaps cleanly from 0.14 to 0.04 while staying grounded", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  w.y = 0.14;
  w.grounded = true;
  const statics = [
    box("curb", 0, 0, 0.5, 0.5, 0.14),
    box("gutter", 0, 1.2, 1.0, 0.8, 0.04),
  ];
  let steppedDown = false;
  for (let i = 0; i < 60; i++) {
    stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, { statics });
    assert.equal(w.grounded, true);
    if (w.y === 0.04) {
      steppedDown = true;
      break;
    }
  }
  assert.equal(steppedDown, true);
  assert.equal(w.y, 0.04);
});

test("stepWalker3D: waist-high box blocks walking and jumpPressed climbs to topY = 1.00", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  const statics = [box("crate", 0, 1.0, 0.8, 0.6, 1.0, { climbable: true })];
  // Walk into the face of the crate
  for (let i = 0; i < 40; i++) {
    stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, { statics });
  }
  // Crate front is at z = 0.4; player radius is 0.35 -> stopped at z <= 0.05
  assert.ok(w.pos[1] <= 0.06, `expected stop at face, got z=${w.pos[1]}`);
  assert.equal(w.y, 0);

  // Press jump to climb
  const r = stepWalker3D(w, openArea, null, SIM_STEP, 1, {
    statics,
    jumpPressed: true,
  });
  assert.equal(r.climbed, true);
  assert.ok(w.climb !== null);
  assert.ok(
    w.climb.duration >= 0.3 && w.climb.duration <= 0.45,
    `duration ${w.climb.duration}`,
  );

  // Advance until climb completes
  for (let i = 0; i < 40 && w.climb; i++) {
    stepWalker3D(w, openArea, null, SIM_STEP, 1, { statics });
  }
  assert.equal(w.climb, null);
  assert.equal(w.grounded, true);
  assert.equal(w.y, 1.0);
  assert.equal(w.supportId, "crate");
});

test("stepWalker3D: too-tall box blocks walking and jumpPressed hops with vy = JUMP_VY", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  const statics = [box("wall", 0, 1.0, 0.8, 0.5, 2.0, { climbable: true })];
  for (let i = 0; i < 40; i++) {
    stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, { statics });
  }
  assert.ok(w.pos[1] <= 0.16, `expected blocked, got z=${w.pos[1]}`);

  const r = stepWalker3D(w, openArea, null, SIM_STEP, 1, {
    statics,
    jumpPressed: true,
  });
  assert.equal(r.climbed, false);
  assert.equal(r.jumped, true);
  assert.equal(w.climb, null);
  assert.equal(w.vy, JUMP_VY);
  assert.equal(w.grounded, false);
});

test("stepWalker3D: falling off a 1.00 m box accelerates under GRAVITY and lands at groundY = 0", () => {
  const w = createWalker({ position: [0, 0.4], yaw: 0 });
  w.y = 1.0;
  w.grounded = true;
  const statics = [box("ledge", 0, 0, 0.5, 0.5, 1.0, { climbable: true })];
  // Step forward off the ledge
  let sawFall = false;
  let landed = false;
  let prevVy = 0;
  for (let i = 0; i < 100 && !landed; i++) {
    const r = stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, {
      statics,
      groundHeightAt: () => 0,
    });
    if (!w.grounded && !sawFall) {
      sawFall = true;
      prevVy = w.vy;
    } else if (!w.grounded && sawFall) {
      assert.ok(
        Math.abs(w.vy - (prevVy - GRAVITY * SIM_STEP)) < 1e-6,
        `expected gravity acceleration ${GRAVITY}, got ${w.vy} vs ${prevVy}`,
      );
      prevVy = w.vy;
    }
    if (r.landed) landed = true;
  }
  assert.equal(sawFall, true);
  assert.equal(landed, true);
  assert.equal(w.y, 0);
  assert.equal(w.vy, 0);
  assert.equal(w.grounded, true);
});

test("stepWalker3D: large step (1.8 m) toward a 0.15 m thick wall does not tunnel through", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  // Thin wall centered at z = 1.0, thickness 0.15 (hz = 0.075 -> front face at z = 0.925)
  const statics = [box("thin-wall", 0, 1.0, 2.0, 0.075, 2.5)];
  // dt large enough that WALK_SPEED * dt = 1.8 m
  const bigDt = 1.8 / WALK_SPEED;
  stepWalker3D(w, openArea, [0, 1], bigDt, 1, { statics });
  assert.ok(w.pos[1] < 0.925, `tunneled through thin wall: z=${w.pos[1]}`);
  assert.ok(w.pos[1] <= 0.58, `stopped past face: z=${w.pos[1]}`);
});

test("stepWalker3D: seat triggers autoSit from front, blocks from back, and respects markSeatExit cooldown", () => {
  const seat = box("bench-seat", 0, 1.0, 0.8, 0.3, 0.48, {
    role: "seat",
    seatId: "bench-1",
    seatFacing: [0, -1],
  });
  // Backrest behind the seat so walking from the back hits a solid
  const backrest = box("bench-back", 0, 1.35, 0.8, 0.08, 0.95);
  const statics = [seat, backrest];

  // Front approach triggers autoSit before knee auto-step-up
  const front = createWalker({ position: [0, 0.2], yaw: 0 });
  let satId: string | null = null;
  for (let i = 0; i < 40 && !satId; i++) {
    const r = stepWalker3D(front, openArea, [0, 1], SIM_STEP, 1, { statics });
    satId = r.autoSit;
  }
  assert.equal(satId, "bench-1");
  assert.equal(front.y, 0);

  // Back approach blocks without autoSit
  const back = createWalker({ position: [0, 2.2], yaw: Math.PI });
  for (let i = 0; i < 40; i++) {
    const r = stepWalker3D(back, openArea, [0, -1], SIM_STEP, 1, { statics });
    assert.equal(r.autoSit, null);
  }
  assert.ok(
    back.pos[1] >= 1.77,
    `expected stopped at backrest, got ${back.pos[1]}`,
  );

  // After markSeatExit, cooldown prevents re-trigger for 0.3 s
  markSeatExit(front, "bench-1");
  assert.equal(front.lastSeatId, "bench-1");
  assert.equal(front.seatExitCooldown, SEAT_EXIT_GRACE);
  const steps = Math.round(0.3 / SIM_STEP);
  for (let i = 0; i < steps; i++) {
    const r = stepWalker3D(front, openArea, [0, 1], SIM_STEP, 1, { statics });
    assert.equal(r.autoSit, null);
  }
  assert.ok(front.seatExitCooldown > 0);
  // Advance past remaining cooldown clears lastSeatId
  for (let i = 0; i < 30; i++) {
    stepWalker3D(front, openArea, [0, -1], SIM_STEP, 1, { statics });
  }
  assert.equal(front.seatExitCooldown, 0);
  assert.equal(front.lastSeatId, null);

  // Exiting slot-0 on a 2-slot bench suppresses immediate re-sit on adjacent slot-1
  const slot0 = box("slot-0-solid", -0.5, 1.0, 0.3, 0.3, 0.46, {
    role: "seat",
    seatId: "furn-seat-10-0",
    seatFacing: [0, -1],
  });
  const slot1 = box("slot-1-solid", 0.5, 1.0, 0.3, 0.3, 0.46, {
    role: "seat",
    seatId: "furn-seat-10-1",
    seatFacing: [0, -1],
  });
  const adjacent = createWalker({ position: [0.5, 0.25], yaw: 0 });
  markSeatExit(adjacent, "furn-seat-10-0");
  for (let i = 0; i < 20; i++) {
    const r = stepWalker3D(adjacent, openArea, [0, 1], SIM_STEP, 1, {
      statics: [slot0, slot1],
    });
    assert.equal(
      r.autoSit,
      null,
      "should not re-sit on adjacent slot during grace",
    );
  }
});

test("stepWalker3D: jumping onto a seat lands at y = 0.48 without triggering autoSit", () => {
  const seat = box("bench-seat", 0, 1.0, 0.8, 0.4, 0.48, {
    role: "seat",
    seatId: "bench-1",
    seatFacing: [0, -1],
    climbable: true,
  });
  const statics = [seat];
  const w = createWalker({ position: [0, 0.25], yaw: 0 });
  const first = stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, {
    statics,
    jumpPressed: true,
  });
  assert.equal(first.autoSit, null);
  assert.equal(first.jumped || first.climbed, true);

  for (let i = 0; i < 80; i++) {
    const r = stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, { statics });
    assert.equal(r.autoSit, null);
    if (w.grounded && w.y === 0.48) break;
  }
  assert.equal(w.grounded, true);
  assert.equal(w.y, 0.48);
  assert.equal(w.supportId, "bench-seat");
});

test("applySupportMotion: carries walker when speed < 3 m/s and knocks off at or above 3 m/s", () => {
  const w = createWalker({ position: [10, 5], yaw: 0 });
  w.y = 1.4;
  w.grounded = true;
  w.supportId = "traffic-4-cabin";

  // Different support id or airborne walker is ignored
  assert.deepEqual(applySupportMotion(w, "traffic-9-cabin", 1, 2, 0.4), {
    knockedOff: false,
  });
  assert.deepEqual(w.pos, [10, 5]);
  assert.equal(w.grounded, true);

  // Slow motion carries position without knocking off
  assert.deepEqual(applySupportMotion(w, "traffic-4-cabin", 0.05, -0.02, 1.2), {
    knockedOff: false,
  });
  assert.ok(Math.abs(w.pos[0] - 10.05) < 1e-9);
  assert.ok(Math.abs(w.pos[1] - 4.98) < 1e-9);
  assert.equal(w.grounded, true);
  assert.equal(w.supportId, "traffic-4-cabin");

  // Accelerating to or past SUPPORT_KNOCKOFF_SPEED detaches with upward impulse
  assert.deepEqual(
    applySupportMotion(w, "traffic-4-cabin", 0.2, 0, SUPPORT_KNOCKOFF_SPEED),
    { knockedOff: true },
  );
  assert.equal(w.grounded, false);
  assert.equal(w.supportId, null);
  assert.equal(w.vy, SUPPORT_KNOCKOFF_VY);

  // Negative reversing speed above threshold also knocks off
  w.grounded = true;
  w.supportId = "traffic-4-hood";
  w.vy = 2.2;
  assert.deepEqual(applySupportMotion(w, "traffic-4-hood", -0.2, 0, -4.0), {
    knockedOff: true,
  });
  assert.equal(w.grounded, false);
  assert.equal(w.supportId, null);
  assert.equal(w.vy, 2.2);

  // Airborne walker is untouched
  assert.deepEqual(applySupportMotion(w, "traffic-4-hood", 1, 1, 1), {
    knockedOff: false,
  });
});

test("applySupportMotion / stepSupportMotion: custom knockOffSpeed = MIN_HIT_SPEED (0.5 m/s)", () => {
  const w = createWalker({ position: [4, 2], yaw: 0 });
  w.y = 1.4;
  w.grounded = true;
  w.supportId = "traffic-2-cabin";

  // Below MIN_HIT_SPEED (0.5 m/s): stays grounded and carries
  assert.equal(
    stepSupportMotion(w, "traffic-2-cabin", 0.01, 0, 0.3, MIN_HIT_SPEED),
    false,
  );
  assert.ok(Math.abs(w.pos[0] - 4.01) < 1e-9);
  assert.equal(w.grounded, true);
  assert.equal(w.supportId, "traffic-2-cabin");

  // Stationary support keeps the exact same pos tuple reference (zero alloc)
  const prevPos = w.pos;
  assert.equal(
    stepSupportMotion(w, "traffic-2-cabin", 0, 0, 0, MIN_HIT_SPEED),
    false,
  );
  assert.equal(w.pos, prevPos);

  // At MIN_HIT_SPEED (0.5 m/s): knocks off immediately with no phantom carry gap
  assert.deepEqual(
    applySupportMotion(
      w,
      "traffic-2-cabin",
      0.05,
      0,
      MIN_HIT_SPEED,
      MIN_HIT_SPEED,
    ),
    { knockedOff: true },
  );
  assert.equal(w.grounded, false);
  assert.equal(w.supportId, null);
  assert.equal(w.vy, SUPPORT_KNOCKOFF_VY);
});

test("stepWalker3D: cancels active climb and falls when dynamic support disappears", () => {
  const car: SolidVolume = {
    id: "dyn-car-hood",
    shape: { kind: "obb", cx: 0, cz: 1.0, hx: 0.9, hz: 0.6, yaw: 0 },
    baseY: 0,
    topY: 0.9,
    role: "solid",
    climbable: true,
  };
  const w = createWalker({ position: [0, 0.1], yaw: 0 });
  const start = stepWalker3D(w, openArea, null, SIM_STEP, 1, {
    statics: [],
    dynamics: [car],
    jumpPressed: true,
  });
  assert.equal(start.climbed, true);
  assert.ok(w.climb !== null);

  // Advance partway up the climb so walker is off the ground
  for (let i = 0; i < 6; i++) {
    stepWalker3D(w, openArea, null, SIM_STEP, 1, {
      statics: [],
      dynamics: [car],
    });
  }
  assert.ok(w.y > 0.2);

  // Support disappears mid-climb (car drove away)
  stepWalker3D(w, openArea, null, SIM_STEP, 1, {
    statics: [],
    dynamics: [],
  });
  assert.equal(w.climb, null);
  assert.equal(w.grounded, false);
  assert.equal(w.supportId, null);
  assert.ok(w.vy < 0);
});

test("stepWalker3D: airborne walker collides with full body band and does not snap up onto a surface from below", () => {
  const ledge: SolidVolume = {
    id: "ledge",
    shape: { kind: "obb", cx: 0, cz: 1.0, hx: 1.0, hz: 0.5, yaw: 0 },
    baseY: 0,
    topY: 0.9,
    role: "solid",
    climbable: false,
  };
  const w = createWalker({ position: [0, 0.0], yaw: 0 });
  w.grounded = false;
  w.y = 0.2;
  w.vy = -1;
  // Moving straight toward the ledge side while airborne must stay outside it at y < 0.9
  stepWalker3D(w, openArea, [0, 1], SIM_STEP, 1, { statics: [ledge] });
  assert.ok(w.y < 0.9, `expected y < 0.9, got ${w.y}`);
  assert.ok(
    w.pos[1] <= 0.5 - 0.35 + 1e-6,
    `expected z <= 0.15, got ${w.pos[1]}`,
  );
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

test("a climb stops if a solid NPC moves onto the landing", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  const statics = [box("crate", 0, 1.0, 0.8, 0.6, 1.0, { climbable: true })];
  const start = stepWalker3D(w, openArea, null, SIM_STEP, 1, {
    statics,
    jumpPressed: true,
  });
  assert.equal(start.climbed, true);
  const climb = w.climb;
  assert.ok(climb);
  const npc = createNpcBody(
    "landing-person",
    climb.to[0],
    climb.to[1],
    climb.to[2],
  );
  const before = w.pos;
  stepWalker3D(w, openArea, null, climb.duration, 1, {
    statics,
    dynamics: [npc],
    people: [npc],
  });
  assert.equal(w.climb, null);
  assert.deepEqual(w.pos, before);
  assert.equal(w.grounded, false);
  const next = createWalker({ position: before, yaw: 0 });
  assert.equal(
    stepWalker3D(next, openArea, null, SIM_STEP, 1, {
      statics,
      dynamics: [npc],
      people: [npc],
      jumpPressed: true,
    }).climbed,
    false,
  );
});

test("unstick recovery cannot sweep the player through an NPC", () => {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  const obstacle = box("moved-wall", -0.5, 0, 1.2, 2, 1.4);
  const npc = createNpcBody("person", 0.8, 0, 0);
  const unblocked = createWalker({ position: [0, 0], yaw: 0 });
  stepWalker3D(unblocked, openArea, null, SIM_STEP, 1, { statics: [obstacle] });
  assert.ok(unblocked.pos[0] > 0.8);
  stepWalker3D(w, openArea, null, SIM_STEP, 1, {
    statics: [obstacle],
    dynamics: [npc],
    people: [npc],
  });
  assert.deepEqual(w.pos, [0, 0]);
});
