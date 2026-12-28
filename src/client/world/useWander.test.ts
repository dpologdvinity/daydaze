// Tests for src/client/world/useWander.ts: a standing NPC steps toward her
// wander goal through the collision registry, turns, and faces the player.
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createElement, createRef, type RefObject } from "react";
import type { WalkArea } from "../../game/core/areaTypes.ts";
import { newWanderGoal, wanderGoal } from "../../game/dance/idleWander.ts";
import type { NpcBody } from "../../game/core/npcBodies.ts";
import { mountR3f, type Mounted } from "../testing/mountR3f.test.ts";
import { collectNpcBodies, registerNpc } from "./npcSolids.ts";
import { playerSpot } from "./playerSpot.ts";
import { turnToward, useWander, type Wander } from "./useWander.ts";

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
const RADIUS = 0.6;
const bodies: NpcBody[] = [];

/** A seed whose goal over the first few seconds is one step out, not home. */
function steppingSeed(): number {
  const g = newWanderGoal();
  for (let seed = 1; ; seed++) {
    const first = wanderGoal(seed, 0, RADIUS, g);
    const { x, z } = first;
    if (x === 0 && z === 0) continue;
    if (wanderGoal(seed, 4, RADIUS, g).x === x) return seed;
  }
}

function Probe({
  seed,
  on,
  face,
  out,
}: {
  seed: number;
  on: boolean;
  face: boolean;
  out: RefObject<Wander | null>;
}) {
  const w = useWander(seed, RADIUS, on, face);
  out.current = w;
  return createElement(
    "group",
    { ref: w.group },
    createElement("group", { name: "doll" }),
  );
}

function StayProbe({
  seed,
  out,
}: {
  seed: number;
  out: RefObject<Wander | null>;
}) {
  const w = useWander(seed, RADIUS, true, true, true);
  out.current = w;
  return createElement(
    "group",
    { ref: w.group },
    createElement("group", { name: "doll" }),
  );
}

let mounted: Mounted | null = null;
let unregister = (): void => {};

async function mount(seed: number, on: boolean, face = false, solid = true) {
  const out = createRef<Wander>();
  mounted = await mountR3f(createElement(Probe, { seed, on, face, out }));
  const w = out.current;
  const doll = w?.group.current?.children[0];
  assert.ok(w && doll);
  if (solid) unregister = registerNpc(doll, 1.8);
  return w;
}

/** Steps `n` frames, collecting the scene's bodies first as the player does. */
async function run(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    collectNpcBodies(bodies, area, [], null, 1 / 60);
    await mounted?.frames(1);
  }
}

afterEach(async () => {
  unregister();
  unregister = () => {};
  await mounted?.unmount();
  mounted = null;
  playerSpot.x = 0;
  playerSpot.y = 0;
  playerSpot.z = 0;
});

test("a standing NPC walks to her goal, within her radius, and then stops", async () => {
  const seed = steppingSeed();
  const goal = wanderGoal(seed, 0, RADIUS, newWanderGoal());
  // the player stands well away, so she doesn't turn to look
  playerSpot.x = 30;
  const w = await mount(seed, true);
  await run(10);
  assert.ok(w.walk.current.speed > 0, "she walks while stepping out");
  await run(120);
  const node = w.group.current;
  assert.ok(node);
  assert.ok(Math.hypot(node.position.x, node.position.z) <= RADIUS + 1e-6);
  assert.ok(
    Math.hypot(node.position.x - goal.x, node.position.z - goal.z) < 0.05,
  );
  assert.equal(w.walk.current.speed, 0, "she stands once there");
});

test("switched off, she holds her spot", async () => {
  playerSpot.x = 30;
  const w = await mount(steppingSeed(), false);
  await run(30);
  assert.deepEqual(w.group.current?.position.toArray(), [0, 0, 0]);
  assert.equal(w.walk.current.speed, 0);
});

test("with no body in the collision registry she can't step, only turn", async () => {
  playerSpot.x = 30;
  const seed = steppingSeed();
  const w = await mount(seed, true, false, false);
  await run(30);
  const node = w.group.current;
  assert.ok(node);
  assert.equal(node.position.x, 0);
  assert.equal(node.position.z, 0);
  const aim = wanderGoal(seed, 0.5, RADIUS, newWanderGoal()).yaw;
  assert.ok(Math.abs(node.rotation.y - aim) < Math.abs(aim) + 1e-9);
});

test("staff turn to face a player who walks up", async () => {
  playerSpot.x = 1;
  playerSpot.z = 0;
  const w = await mount(steppingSeed(), true, true);
  await run(90);
  const node = w.group.current;
  assert.ok(node);
  assert.ok(Math.abs(node.rotation.y - Math.PI / 2) < 0.01);
  assert.equal(node.position.x, 0, "she stays put while she looks");
  // a player one floor up is not looked at: she goes back to wandering
  playerSpot.y = 3;
  await run(60);
  assert.ok(Math.hypot(node.position.x, node.position.z) > 0.1);
});

test("while she talks she holds her spot but still faces the player", async () => {
  playerSpot.x = 30;
  const out = createRef<Wander>();
  mounted = await mountR3f(
    createElement(StayProbe, { seed: steppingSeed(), out }),
  );
  const w = out.current;
  const doll = w?.group.current?.children[0];
  assert.ok(w && doll);
  unregister = registerNpc(doll, 1.8);
  await run(60);
  const node = w.group.current;
  assert.ok(node);
  assert.deepEqual([node.position.x, node.position.z], [0, 0]);
  playerSpot.x = 0;
  playerSpot.z = -1;
  await run(90);
  assert.ok(Math.abs(Math.abs(node.rotation.y) - Math.PI) < 0.01);
});

test("turnToward takes the short way round", () => {
  assert.equal(turnToward(0, 1, 0.5), 0.5);
  const wrapped = turnToward(3, -3, 1);
  assert.ok(Math.abs(Math.sin(wrapped) - Math.sin(-3)) < 1e-9);
  assert.ok(wrapped > 3, "it turns past pi, not back through zero");
});
