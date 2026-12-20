// The Meshy decor in the arts and shops venues (Starlight Galleria, Vinyl Vault,
// Espresso Lab, Sucre): every model that stands on the floor is solid for the
// player's body with its blocker beside it in the layout, and the real walker
// (scripts/walk-sim.ts, radius-aware) still reaches each exit, clerk and seat.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../scripts/walk-sim.ts";
import { areaOf, BODY_RADIUS, isBlocked } from "./area.ts";
import {
  ATRIUM_BENCHES,
  clerkSpot,
  ESCALATORS,
  EXIT as GALLERIA_EXIT,
  HALO_PEDESTALS,
  RUNWAY_ARCH,
  STORES,
} from "./galleria.ts";
import { ROOMS, type RoomId } from "./rooms.ts";
import type { Vec2 } from "./walk.ts";

/** Walks from the room's spawn to `at`; the walker must arrive. */
function assertWalks(id: RoomId, at: Vec2, what: string) {
  const room = ROOMS[id];
  const { arrived, summary } = simulateWalk(room, room.spawn, at);
  assert.ok(arrived, `${id}: ${what} (${at.join(", ")}): ${summary}`);
}

test("galleria: the arch's legs and the pedestals are solid, the opening is not", () => {
  const area = areaOf(ROOMS.galleria);
  const [ax, az] = RUNWAY_ARCH.at;
  const half = RUNWAY_ARCH.opening / 2;
  const depth = RUNWAY_ARCH.fit.depth;
  const legMid = (RUNWAY_ARCH.fit.width / 2 + half) / 2;
  for (const side of [-1, 1]) {
    assert.equal(isBlocked(area, [ax + side * legMid, az]), true, "a leg");
    // a body in the doorway clears both legs by the body radius
    assert.equal(isBlocked(area, [ax + side * (half + BODY_RADIUS), az]), true);
  }
  // the opening is wider than a body and open front to back
  assert.ok(RUNWAY_ARCH.opening > 2 * BODY_RADIUS + 0.3, "wide enough to pass");
  for (let dz = -depth / 2 - 0.5; dz <= depth / 2 + 0.5; dz += 0.1)
    assert.equal(isBlocked(area, [ax, az + dz]), false, `opening at ${dz}`);
  for (const [x, z] of HALO_PEDESTALS.at) {
    assert.equal(isBlocked(area, [x, z]), true, "a pedestal");
    assert.equal(isBlocked(area, [x, z + 1]), false, "room to stand beside it");
  }
});

test("galleria: the decor leaves every store, the escalators and the exit reachable", () => {
  for (const store of STORES)
    assertWalks("galleria", clerkSpot(store), `${store.id}'s clerk`);
  for (const [x, z] of ATRIUM_BENCHES)
    assertWalks("galleria", [x, z - 0.8], "a fountain bench");
  assertWalks(
    "galleria",
    [ESCALATORS.x1 + 0.8, ESCALATORS.z1 + 0.6],
    "the escalator foot",
  );
  const room = ROOMS.galleria;
  // the exit pad ends the walk by firing its portal, which is the goal
  const { summary } = simulateWalk(room, room.spawn, GALLERIA_EXIT);
  assert.ok(summary.startsWith("entered galleria-to-city"), summary);
});

test("galleria: the arch can be walked through and around", () => {
  const [ax, az] = RUNWAY_ARCH.at;
  const reach = RUNWAY_ARCH.fit.depth / 2 + 0.9;
  // from the concourse through the opening to the back of the area, and round
  assertWalks("galleria", [ax, az - reach], "behind the arch");
  assertWalks("galleria", [ax, az + reach], "in front of the arch");
  assertWalks("galleria", [ax + RUNWAY_ARCH.fit.width / 2 + 1, az], "its side");
});
