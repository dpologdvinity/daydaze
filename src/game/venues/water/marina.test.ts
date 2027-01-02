// Starboard Marina's Meshy decor: its footprints block the player, and the
// walks from the gate to the bar, the benches and the end of the dock stay open.
import assert from "node:assert/strict";
import test from "node:test";
import { areaOf, clampToArea, isBlocked } from "../../area.ts";
import {
  ANGLER_SPOTS,
  BAR_STOOLS,
  BENCH_SEATS,
  CROSS,
  EXIT,
  FISH_SPOT,
  HARBORMASTER,
  MARINA_DECOR,
  SPAWN,
} from "./marina.ts";
import { ROOMS } from "../../rooms.ts";
import type { Vec2 } from "../../core/walk.ts";
import { GANGWAY_AT } from "./yacht.ts";

const area = areaOf(ROOMS.marina);
const blocked = (at: Vec2) => isBlocked(area, at);
const onFloor = (at: Vec2) => {
  const [x, z] = clampToArea(area, at);
  return Math.hypot(x - at[0], z - at[1]) < 1e-6;
};

test("every decor piece blocks the player at its center", () => {
  const gz = MARINA_DECOR.gateway.at[1];
  assert.ok(blocked([-1.4, gz]));
  assert.ok(blocked([1.4, gz]));
  assert.ok(blocked(MARINA_DECOR.monument.at));
  assert.ok(blocked(MARINA_DECOR.gauge.at));
  assert.ok(blocked(MARINA_DECOR.trophy.at));
});

test("the gateway leaves the exit lane open and the key spots clear", () => {
  for (let z = EXIT[1]; z >= SPAWN[1] - 4; z -= 0.1) {
    for (const x of [-0.4, 0, 0.4]) assert.ok(!blocked([x, z]), `${x},${z}`);
  }
  // the opening is wider than the body: a body-width walker at the edge clears it
  assert.ok(!blocked([0.5, MARINA_DECOR.gateway.at[1]]));
  assert.ok(blocked([0.6, MARINA_DECOR.gateway.at[1]]));
  for (const at of [
    SPAWN,
    EXIT,
    GANGWAY_AT,
    FISH_SPOT,
    ...BENCH_SEATS,
    ...BAR_STOOLS,
  ]) {
    assert.ok(!blocked(at), String(at));
  }
});

test("the long dock stays walkable past the gauge and the trophy", () => {
  for (let z = 2; z >= FISH_SPOT[1]; z -= 0.1) {
    for (const x of [-0.4, 0, 0.4]) assert.ok(!blocked([x, z]), `${x},${z}`);
  }
});

test("the yacht gangway and cross-dock yacht routes stay walkable", () => {
  // Spawn down the landing and long dock to the Starlight yacht gangway
  for (let z = SPAWN[1]; z >= GANGWAY_AT[1]; z -= 0.25) {
    assert.ok(!blocked([0, z]), `0,${z}`);
  }
  // Across the cross dock toward both moored yacht berths
  const midZ = (CROSS.z0 + CROSS.z1) / 2;
  for (let x = CROSS.x0 + 0.5; x <= CROSS.x1 - 0.5; x += 0.25) {
    assert.ok(!blocked([x, midZ]), `${x},${midZ}`);
  }
});

test("landing routes from spawn to the bar and benches clear the decor", () => {
  // Step forward from spawn into the landing (z = 6.4) before turning toward
  // the bar or benches so the route doesn't clip the gateway pillars.
  for (const [tx, tz] of [...BAR_STOOLS, ...BENCH_SEATS]) {
    const waypoints: Vec2[] = [SPAWN, [0, 6.4], [tx, 6.4], [tx, tz]];
    for (let w = 0; w < waypoints.length - 1; w++) {
      const [ax, az] = waypoints[w];
      const [bx, bz] = waypoints[w + 1];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const x = ax + (bx - ax) * t;
        const z = az + (bz - az) * t;
        assert.ok(!blocked([x, z]), `${x.toFixed(2)},${z.toFixed(2)}`);
      }
    }
  }
});

/** Flood fill over the walkable floor on a 0.2 m grid, using the walker's own
 * radius-aware check, so a body-width walker must fit through every gap. */
function reachable(from: Vec2): (to: Vec2) => boolean {
  const step = 0.2;
  const key = (i: number, j: number) => `${i},${j}`;
  const seen = new Set<string>([
    key(Math.round(from[0] / step), Math.round(from[1] / step)),
  ]);
  const queue: [number, number][] = [
    [Math.round(from[0] / step), Math.round(from[1] / step)],
  ];
  while (queue.length > 0) {
    const [i, j] = queue.pop() ?? [0, 0];
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const k = key(i + di, j + dj);
      if (
        seen.has(k) ||
        !onFloor([(i + di) * step, (j + dj) * step]) ||
        blocked([(i + di) * step, (j + dj) * step])
      )
        continue;
      seen.add(k);
      queue.push([i + di, j + dj]);
    }
  }
  return (to) =>
    seen.has(key(Math.round(to[0] / step), Math.round(to[1] / step)));
}

test("from the spawn a walker reaches every portal, the fishing spot, the bar and the benches", () => {
  const canReach = reachable(SPAWN);
  const targets: Vec2[] = [
    FISH_SPOT,
    ...BAR_STOOLS,
    ...BENCH_SEATS,
    ...ROOMS.marina.portals.map((p) => p.position),
  ];
  for (const at of targets) assert.ok(canReach(at), String(at));
});

test("no decor stands on the water route to the jet-ski course", () => {
  // the Harbor Run starts from a HUD tab and drives over open water from
  // z = -52 (client/rooms/water/marina/JetSkiRace.tsx); nothing in it is on foot
  for (const { at } of [MARINA_DECOR.gauge, MARINA_DECOR.trophy]) {
    assert.ok(at[1] > -12, "decor stays on the dock, clear of the course");
  }
});

test("harbormaster and all five angler spots stand on the floor, unblocked, and reachable", () => {
  assert.equal(ANGLER_SPOTS.length, 5);
  const canReach = reachable(SPAWN);
  for (const at of [HARBORMASTER, ...ANGLER_SPOTS]) {
    assert.ok(onFloor(at), `not on floor: ${at}`);
    assert.ok(!blocked(at), `blocked: ${at}`);
    assert.ok(canReach(at), `unreachable: ${at}`);
  }
  for (const at of ANGLER_SPOTS) {
    assert.ok(
      at[0] > CROSS.x0 &&
        at[0] < CROSS.x1 &&
        at[1] > CROSS.z0 &&
        at[1] < CROSS.z1,
      `angler outside cross dock: ${at}`,
    );
  }
});
