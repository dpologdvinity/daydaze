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
import { createWalker, setTarget, SIM_STEP, stepWalker } from "./walker.ts";
import { stepWalker3D } from "./walker3d.ts";
import type { WalkArea } from "./areaTypes.ts";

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
