// The scene's collision registry follows actual doll and instance transforms.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import type { WalkArea } from "../../game/core/areaTypes.ts";
import type { SolidVolume } from "../../game/core/solids.ts";
import {
  parkedCarSolids,
  setPlayerParkedCar,
} from "../city/traffic/carSolidStore.ts";
import { createNpcBody, type NpcBody } from "../../game/core/npcBodies.ts";
import {
  collectNpcBodies,
  registerNpc,
  registerNpcInstances,
  stepNpcActor,
  stepSceneNpcActor,
  syncNpcPlayerPosition,
  npcSpawnClear,
  stepNpcBody,
} from "./npcSolids.ts";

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

test("world-space bodies track NPCs, hidden groups, instances and cleanup", () => {
  const parent = new THREE.Group();
  const node = new THREE.Group();
  parent.position.set(3, 2, -1);
  node.position.set(0, 0, 2);
  parent.add(node);
  const model = new THREE.Group();
  node.add(model);
  const remove = registerNpc(node, 1.8);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    2,
  );
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1, 0, 2));
  mesh.count = 1;
  const unbatch = registerNpcInstances(mesh);
  const bodies: NpcBody[] = [];
  try {
    collectNpcBodies(bodies, area, [], null, 0.02);
    assert.equal(bodies.length, 2);
    assert.deepEqual(
      bodies.map((body) => [body.shape.cx, body.baseY, body.shape.cz]),
      [
        [3, 2, 1],
        [1, 0, 2],
      ],
    );
    model.visible = false;
    collectNpcBodies(bodies, area, [], null, 0.02);
    assert.equal(bodies.length, 1, "a hidden model has no body");
    model.visible = true;
    parent.visible = false;
    mesh.visible = false;
    collectNpcBodies(bodies, area, [], null, 0.02);
    assert.equal(bodies.length, 0);
  } finally {
    remove();
    unbatch();
    mesh.geometry.dispose();
    if (!Array.isArray(mesh.material)) mesh.material.dispose();
    mesh.dispose();
  }
  collectNpcBodies(bodies, area, [], null, 0.02);
  assert.equal(bodies.length, 0);
});

test("a moving NPC waits for a solid person and respects the room walls", () => {
  const parent = new THREE.Group();
  const node = new THREE.Group();
  parent.add(node);
  const source = { current: { speed: 1 } };
  const shown = { current: { speed: 0 } };
  parent.position.set(0, 0, -2);
  const remove = registerNpc(node, 1.8, 0.35, { source, shown });
  const bodies: NpcBody[] = [];
  const player = new THREE.Vector3(0, 0, 0);
  try {
    for (let i = 0; i < 70; i++) {
      parent.position.z = -2 + i * 0.05;
      collectNpcBodies(bodies, area, [], player, 0.05);
      assert.ok(bodies[0].shape.cz <= -0.69);
    }
    assert.equal(shown.current.speed, 0);
    const walled: WalkArea = {
      ...area,
      blockers: [
        [
          [-4, 0.8],
          [4, 0.8],
          [4, 1],
          [-4, 1],
        ],
      ],
    };
    player.set(3, 0, 3);
    for (let i = 0; i < 70; i++) {
      parent.position.z = 2;
      collectNpcBodies(bodies, walled, [], player, 0.05);
      assert.ok(bodies[0].shape.cz <= 0.46);
    }
    assert.ok(bodies[0].shape.cz > 0);
  } finally {
    remove();
  }
});

test("an arriving moving NPC waits to appear until the spawn is clear", () => {
  const parent = new THREE.Group();
  const node = new THREE.Group();
  parent.add(node);
  const source = { current: { speed: 1 } };
  const shown = { current: { speed: 0 } };
  const remove = registerNpc(node, 1.8, 0.35, { source, shown });
  const bodies: NpcBody[] = [];
  const player = new THREE.Vector3(0, 0, 0);
  try {
    collectNpcBodies(bodies, area, [], player, 0.05);
    assert.equal(bodies.length, 0);
    assert.equal(node.visible, false);
    player.set(2, 0, 2);
    collectNpcBodies(bodies, area, [], player, 0.05);
    assert.equal(bodies.length, 1);
    assert.equal(node.visible, true);
  } finally {
    remove();
  }
});

test("actor and body steps reuse an out pair, moved or blocked", () => {
  const out: [number, number] = [9, 9];
  assert.equal(stepNpcActor(null, area, [], [0, 0], [2, 0], 0, 0.25, out), out);
  assert.deepEqual(out, [0.25, 0]);
  const obstacle = new THREE.Group();
  const remove = registerNpc(obstacle, 1.8);
  const bodies: NpcBody[] = [];
  try {
    collectNpcBodies(bodies, area, [], null, 0.05);
    // blocked by the obstacle at the origin: `out` holds the start position
    assert.equal(
      stepNpcActor(null, area, [], [-0.9, 0], [0, 0], 0, 0.3, out),
      out,
    );
    assert.deepEqual(out, [-0.9, 0]);
  } finally {
    remove();
    collectNpcBodies(bodies, area, [], null, 0.05);
  }
});

test("authoritative actors stop at other NPCs instead of moving their logical position through them", () => {
  const obstacle = new THREE.Group();
  const remove = registerNpc(obstacle, 1.8);
  const bodies: NpcBody[] = [];
  try {
    collectNpcBodies(bodies, area, [], null, 0.05);
    const next = stepNpcActor(null, area, [], [-0.9, 0], [0, 0], 0, 0.3);
    assert.deepEqual(next, [-0.9, 0]);
    assert.deepEqual(
      stepNpcActor(null, area, [], [-0.9, 0], [-2, 0], 0, 0.3),
      [-1.2, 0],
    );
  } finally {
    remove();
    collectNpcBodies(bodies, area, [], null, 0.05);
  }
});

test("a delayed NPC reaches a scripted stop after the obstruction clears", () => {
  const parent = new THREE.Group();
  const node = new THREE.Group();
  parent.add(node);
  parent.position.set(0, 0, -2);
  const source = { current: { speed: 1 } };
  const shown = { current: { speed: 0 } };
  const remove = registerNpc(node, 1.8, 0.35, { source, shown });
  const bodies: NpcBody[] = [];
  const player = new THREE.Vector3(0, 0, 0);
  try {
    collectNpcBodies(bodies, area, [], player, 0.05);
    for (let i = 1; i <= 80; i++) {
      parent.position.z = -2 + i * 0.05;
      collectNpcBodies(bodies, area, [], player, 0.05);
    }
    assert.ok(bodies[0].shape.cz < 0);
    source.current.speed = 0;
    player.set(3, 0, 3);
    for (let i = 0; i < 100; i++)
      collectNpcBodies(bodies, area, [], player, 0.05);
    assert.ok(Math.abs(bodies[0].shape.cz - 2) < 0.01);
    assert.equal(shown.current.speed, 0);
  } finally {
    remove();
  }
});

test("court opponents commit their authoritative positions and give way to one another", () => {
  const a = new THREE.Group();
  const b = new THREE.Group();
  b.position.x = 0.9;
  const removeA = registerNpc(a, 1.8);
  const removeB = registerNpc(b, 1.8);
  const bodies: NpcBody[] = [];
  try {
    collectNpcBodies(bodies, area, [], null, 0.05);
    const left = stepSceneNpcActor(a, [0, 0], [0.9, 0], 0, 0.15);
    const right = stepSceneNpcActor(b, [0.9, 0], [0, 0], 0, 0.15);
    assert.deepEqual(left, [0.15, 0]);
    assert.deepEqual(right, [0.9, 0]);
    assert.equal(bodies[0].shape.cx, left[0]);
    assert.equal(bodies[1].shape.cx, right[0]);
    const player = new THREE.Vector3(3, 0, 3);
    collectNpcBodies(bodies, area, [], player, 0.05);
    syncNpcPlayerPosition(new THREE.Vector3(1.65, 0, 0));
    assert.deepEqual(stepSceneNpcActor(b, [0.9, 0], [2, 0], 0, 0.15), [0.9, 0]);
  } finally {
    removeA();
    removeB();
    collectNpcBodies(bodies, area, [], null, 0.05);
  }
});

test("pursuit officers reject spawn points inside props or visible people", () => {
  const prop: SolidVolume = {
    id: "bin",
    shape: { kind: "cylinder", cx: 0, cz: 0, r: 0.4 },
    baseY: 0,
    topY: 0.4,
    role: "solid",
    climbable: false,
  };
  const person = new THREE.Group();
  person.position.set(2, 0, 2);
  const remove = registerNpc(person, 1.8);
  const bodies: NpcBody[] = [];
  try {
    collectNpcBodies(bodies, area, [prop], null, 0.05);
    assert.equal(npcSpawnClear(area, [prop], [0, 0], 0), false);
    assert.equal(npcSpawnClear(area, [prop], [2, 2], 0), false);
    assert.equal(npcSpawnClear(area, [prop], [-2, 0], 0), true);
  } finally {
    remove();
    collectNpcBodies(bodies, area, [], null, 0.05);
  }
});

test("an instanced event NPC stops before crossing a stationary player", () => {
  const body = createNpcBody("dancer", -1, 0, 0);
  const hidden = createNpcBody("hidden", 2, 0, 2);
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    2,
  );
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(-1, 0, 0));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeScale(0, 0, 0));
  const remove = registerNpcInstances(mesh, 1.8, "event", [body, hidden]);
  const people: NpcBody[] = [];
  try {
    collectNpcBodies(people, area, [], new THREE.Vector3(0, 0, 0), 0.05);
    assert.deepEqual(people, [body]);
    const first = stepNpcBody(body, area, [], [-1, 0], [2, 0], 0, 0.25);
    assert.deepEqual(first, [-0.75, 0]);
    const stopped = stepNpcBody(body, area, [], first, [2, 0], 0, 0.25);
    assert.deepEqual(stopped, first);
  } finally {
    remove();
    mesh.geometry.dispose();
    if (!Array.isArray(mesh.material)) mesh.material.dispose();
    mesh.dispose();
    collectNpcBodies(people, area, [], null, 0.05);
  }
});

test("a distant instance reserves space for actors without burdening the player solver", () => {
  const wideArea: WalkArea = {
    surfaces: [
      [
        [-30, -30],
        [30, -30],
        [30, 30],
        [-30, 30],
      ],
    ],
    blockers: [],
    portals: [],
  };
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(),
    new THREE.MeshBasicMaterial(),
    1,
  );
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(20, 0, 0));
  const remove = registerNpcInstances(mesh);
  const people: NpcBody[] = [];
  try {
    collectNpcBodies(people, wideArea, [], new THREE.Vector3(), 0.05);
    assert.equal(people.length, 0);
    assert.equal(npcSpawnClear(wideArea, [], [20, 0], 0), false);
    assert.deepEqual(
      stepNpcActor(null, wideArea, [], [19.2, 0], [20, 0], 0, 0.25),
      [19.2, 0],
    );
  } finally {
    remove();
    mesh.geometry.dispose();
    if (!Array.isArray(mesh.material)) mesh.material.dispose();
    mesh.dispose();
    collectNpcBodies(people, wideArea, [], null, 0.05);
  }
});

test("a foot patrol cannot spawn or walk into a dynamic parked car", () => {
  setPlayerParkedCar({ x: 0, z: 0, yaw: 0, body: "sedan" });
  const people: NpcBody[] = [];
  collectNpcBodies(people, area, [], null, 0.05, parkedCarSolids());
  try {
    assert.equal(npcSpawnClear(area, [], [0, 0], 0), false);
    assert.deepEqual(
      stepNpcActor(null, area, [], [-2.8, 0], [0, 0], 0, 0.3),
      [-2.8, 0],
    );
    setPlayerParkedCar({ x: 4, z: 0, yaw: 0, body: "sedan" });
    assert.equal(npcSpawnClear(area, [], [0, 0], 0), true);
  } finally {
    setPlayerParkedCar(null);
    collectNpcBodies(people, area, [], null, 0.05);
  }
});
