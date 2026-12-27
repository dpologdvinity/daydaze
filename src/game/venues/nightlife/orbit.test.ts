// Bar orbit: the bartender stands in the aisle between bar and back shelf, and
// walkers keep clear of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOf, isBlocked } from "../../world/area.ts";
import {
  BAR,
  BARTENDER,
  BLOCKERS,
  CABINET_SPOT,
  DANCE,
  DECKS_SPOT,
  EXIT,
  LOUNGE_CHAIRS,
  LOUNGE_ISLAND,
  LOUNGE_TABLES,
  SHELF_X,
  SPAWN,
  STOOL_X,
  STOOL_ZS,
} from "./orbit.ts";
import { ROOMS } from "../../core/rooms.ts";
import type { Vec2 } from "../../world/walk.ts";

test("the bartender stands in an aisle between the bar and the back shelf", () => {
  const [x] = BARTENDER;
  assert.ok(x - 0.25 > BAR.back, "clear of the counter");
  assert.ok(x + 0.25 < SHELF_X, "clear of the shelf");
  assert.ok(STOOL_X < BAR.front, "stools face the bar from the floor");
});

test("walkers can't wander into the bartender's aisle", () => {
  const [x, z] = BARTENDER;
  const inBox = (b: readonly (readonly [number, number])[]) => {
    const xs = b.map((p) => p[0]);
    const zs = b.map((p) => p[1]);
    return (
      x > Math.min(...xs) &&
      x < Math.max(...xs) &&
      z > Math.min(...zs) &&
      z < Math.max(...zs)
    );
  };
  assert.ok(BLOCKERS.some(inBox));
});

test("the Meshy lounge island blocks the walker but leaves every route open", () => {
  const area = areaOf(ROOMS.orbit);
  const blocked = (at: Vec2) => isBlocked(area, at);
  const clear = (a: Vec2, b: Vec2): boolean => {
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      if (blocked([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
        return false;
    }
    return true;
  };
  // the island's middle and its rim block; the lounge chairs, spawn and exit do not
  assert.ok(blocked(LOUNGE_ISLAND.at));
  assert.ok(
    blocked([
      LOUNGE_ISLAND.at[0] + LOUNGE_ISLAND.rim - 0.1,
      LOUNGE_ISLAND.at[1],
    ]),
  );
  for (const at of [SPAWN, EXIT, DECKS_SPOT, CABINET_SPOT])
    assert.ok(!blocked(at));
  for (const { at } of LOUNGE_CHAIRS) assert.ok(!blocked(at));
  // entrance to the lounge chairs, the bar's stools, the decks, the cabinet
  for (const { at } of LOUNGE_CHAIRS) assert.ok(clear(SPAWN, at));
  for (const z of STOOL_ZS) assert.ok(clear(SPAWN, [STOOL_X, z]));
  assert.ok(clear(SPAWN, DECKS_SPOT));
  assert.ok(clear(SPAWN, CABINET_SPOT));
  // and from the lounge to the dance floor
  assert.ok(clear(LOUNGE_CHAIRS[0].at, DANCE));
  // the island sits clear of the other lounge pieces
  for (const [x, z] of LOUNGE_TABLES) {
    assert.ok(
      Math.hypot(x - LOUNGE_ISLAND.at[0], z - LOUNGE_ISLAND.at[1]) >
        LOUNGE_ISLAND.rim + 0.4 + 0.35,
    );
  }
  // the regular who stands by the first lounge chair (orbit/Npcs.tsx) is not inside it
  const [cx, cz] = LOUNGE_CHAIRS[1].at;
  assert.ok(
    Math.hypot(cx + 0.2 - LOUNGE_ISLAND.at[0], cz - 0.8 - LOUNGE_ISLAND.at[1]) >
      LOUNGE_ISLAND.rim + 0.3,
  );
});
