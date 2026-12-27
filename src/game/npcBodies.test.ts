// NPCs are solid to both room and city walkers, and only on their own floor.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createNpcBody,
  blocksNpcStep,
  npcOccupies,
  NpcBodyGrid,
  type NpcBody,
} from "./npcBodies.ts";
import {
  createWalker,
  setTarget,
  SIM_STEP,
  stepAroundPeople,
  stepWalker,
} from "./world/walker.ts";
import { stepWalker3D } from "./walker3d.ts";
import type { WalkArea } from "./world/areaTypes.ts";

const area: WalkArea = {
  surfaces: [
    [
      [-4, -4],
      [4, -4],
      [4, 4],
      [-4, 4],
    ],
  ],
  blockers: [],
  portals: [],
};

test("a room player cannot walk or click through a person but can walk around them", () => {
  const npc = createNpcBody("npc", 0, 0, 0);
  const player = createWalker({ position: [0, -2], yaw: 0 });
  for (let i = 0; i < 100; i++)
    stepWalker(player, area, [0, 1], SIM_STEP, 1, [npc]);
  assert.ok(player.pos[1] <= -0.69);
  setTarget(player, area, [0, 2]);
  for (let i = 0; i < 100; i++)
    stepWalker(player, area, null, SIM_STEP, 1, [npc]);
  assert.ok(player.pos[1] <= -0.69);
  for (let i = 0; i < 30; i++)
    stepWalker(player, area, [1, 0], SIM_STEP, 1, [npc]);
  for (let i = 0; i < 55; i++)
    stepWalker(player, area, [0, 1], SIM_STEP, 1, [npc]);
  assert.ok(player.pos[1] > 1);
});

test("3D walkers cannot pass through or climb onto a person", () => {
  const npc = createNpcBody("npc", 0, 0, 0);
  const player = createWalker({ position: [0, -2], yaw: 0 });
  for (let i = 0; i < 100; i++) {
    const result = stepWalker3D(player, area, [0, 1], SIM_STEP, 1, {
      statics: [],
      dynamics: [npc],
      people: [npc],
      jumpPressed: i === 45,
    });
    assert.equal(result.climbed, false);
  }
  assert.ok(player.pos[1] <= -0.69);
  assert.equal(player.supportId, null);
});

test("next-floor people do not block and an overlapping person can move apart", () => {
  const ground = createNpcBody("ground", 0, 0, 0);
  const upstairs = createNpcBody("upstairs", 0, 3, 0);
  assert.equal(blocksNpcStep([upstairs], [0, -1], [0, -0.6], 0), false);
  assert.equal(blocksNpcStep([ground], [0, -1], [0, -0.6], 0), true);
  assert.equal(blocksNpcStep([ground], [0, -0.2], [0, -0.3], 0), false);
  assert.equal(blocksNpcStep([ground], [0, -0.2], [0, -0.1], 0), true);
});

test("a seat occupied by a person cannot be used by another person", () => {
  const sitter = createNpcBody("sitter", 0, 0, 0, 0.35, 1.3);
  assert.equal(npcOccupies([sitter], [0, 0], 0), true);
  assert.equal(npcOccupies([sitter], [0.6, 0], 0), true);
  assert.equal(npcOccupies([sitter], [0.8, 0], 0), false);
  assert.equal(npcOccupies([sitter], [0, 0], 3), false);
});

test("3D walkers slide sideways around people when approaching diagonally", () => {
  const npc = createNpcBody("npc", 0, 0, 0);
  const player = createWalker({ position: [0, -0.7], yaw: 0 });
  for (let i = 0; i < 30; i++) {
    stepWalker3D(player, area, [1, 1], SIM_STEP, 1, {
      statics: [],
      dynamics: [npc],
      people: [npc],
    });
    assert.ok(Math.hypot(...player.pos) >= 0.7 - 1e-6);
  }
  assert.ok(player.pos[0] > 0.5);
});

test("street broad phase updates bodies across cells without leaving duplicates", () => {
  const grid = new NpcBodyGrid();
  const person = createNpcBody("person", 7.9, 0, 0);
  const far = createNpcBody("far", 50, 0, 50);
  const nearby: NpcBody[] = [];
  grid.add(person);
  grid.add(far);
  grid.nearby(7.9, 0, 1, nearby);
  assert.deepEqual(nearby, [person]);
  grid.move(person, 8.1, 0);
  grid.nearby(8, 0, 2, nearby);
  assert.deepEqual(nearby, [person]);
  grid.move(person, 9, 0);
  assert.equal(person.shape.cx, 9);
  grid.clear();
  grid.nearby(8, 0, 2, nearby);
  assert.deepEqual(nearby, []);
  grid.add(person);
  grid.nearby(9, 0, 1, nearby);
  assert.deepEqual(nearby, [person]);
});

const crate = {
  id: "crate",
  shape: { kind: "obb", cx: 0, cz: 1, hx: 0.8, hz: 0.6, yaw: 0 },
  baseY: 0,
  topY: 1,
  role: "solid",
  climbable: true,
} as const;
const open: WalkArea = {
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

/** A walker stopped at the crate's face, ready to climb it. */
function atCrate() {
  const w = createWalker({ position: [0, 0], yaw: 0 });
  for (let i = 0; i < 40; i++)
    stepWalker3D(w, open, [0, 1], SIM_STEP, 1, { statics: [crate] });
  return w;
}

test("a 3D walker climbs past a distant person but stops when someone steps into her way", () => {
  const w = atCrate();
  const person = createNpcBody("person", 5, 0, 5);
  const climb = stepWalker3D(w, open, null, SIM_STEP, 1, {
    statics: [crate],
    people: [person],
    jumpPressed: true,
  });
  assert.equal(climb.climbed, true);
  // someone steps into her way up
  person.shape.cx = 0;
  person.shape.cz = 0.6;
  const step = stepWalker3D(w, open, null, SIM_STEP, 1, {
    statics: [crate],
    people: [person],
  });
  assert.equal(step.climbed, false);
  assert.equal(w.climb, null);
  assert.equal(w.supportId, null);
});

test("a 3D walker does not climb onto a person standing on the landing", () => {
  const w = atCrate();
  const person = createNpcBody("person", 0, 1, 1);
  const result = stepWalker3D(w, open, null, SIM_STEP, 1, {
    statics: [crate],
    people: [person],
    jumpPressed: true,
  });
  assert.equal(result.climbed, false);
  assert.equal(w.climb, null);
});

test("a solid cannot shove a 3D walker into a person beside her", () => {
  const wall = {
    id: "wall",
    shape: { kind: "obb", cx: 0.6, cz: 0, hx: 0.5, hz: 2, yaw: 0 },
    baseY: 0,
    topY: 3,
    role: "solid",
    climbable: false,
  } as const;
  const person = createNpcBody("person", -0.8, 0, 0);
  const w = createWalker({ position: [0, 0], yaw: 0 });
  stepWalker3D(w, open, [0, 1], SIM_STEP, 1, {
    statics: [wall],
    people: [person],
  });
  assert.ok(Math.hypot(w.pos[0] + 0.8, w.pos[1]) >= 0.7 - 1e-6);
});

test("a person slide that arrives keeps its own point", () => {
  const person = createNpcBody("person", 0, 0, 0.73);
  const first = stepAroundPeople(area, [0, 0], [0.04, 0.04], 0.1, 0, [person]);
  assert.deepEqual(first, [0.04, 0]);
  stepAroundPeople(area, [0, 0], [-0.03, 0.04], 0.1, 0, [person]);
  assert.deepEqual(first, [0.04, 0]);
});

test("a 3D walker abandons a climb while someone still overlaps her", () => {
  const w = atCrate();
  const person = createNpcBody("person", 5, 0, 5);
  stepWalker3D(w, open, null, SIM_STEP, 1, {
    statics: [crate],
    people: [person],
    jumpPressed: true,
  });
  assert.ok(w.climb);
  // pressed up against her back: the climb moves apart but cannot clear her
  person.shape.cx = w.pos[0];
  person.shape.cz = w.pos[1] - 0.3;
  const result = stepWalker3D(w, open, null, SIM_STEP, 1, {
    statics: [crate],
    people: [person],
  });
  assert.equal(result.climbed, false);
  assert.equal(w.climb, null);
});
