// The Meshy decor in the arts and shops venues (Starlight Galleria, Vinyl Vault,
// Espresso Lab, Sucre): every model that stands on the floor is solid for the
// player's body with its blocker beside it in the layout, and the real walker
// (scripts/walk-sim.ts, radius-aware) still reaches each exit, clerk and seat.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../scripts/walk-sim.ts";
import { areaOf, BODY_RADIUS, isBlocked } from "./world/area.ts";
import {
  ATRIUM_BENCHES,
  clerkSpot,
  ESCALATORS,
  EXIT as GALLERIA_EXIT,
  HALO_PEDESTALS,
  RUNWAY_ARCH,
  STORES,
} from "./venues/outdoors/galleria.ts";
import {
  BACK_COUNTER,
  BACK_SHELF_Y,
  COUNTER as ESPRESSO_COUNTER,
  COUNTER_ROASTER,
  EXIT as ESPRESSO_EXIT,
  TABLES as ESPRESSO_TABLES,
} from "./venues/dining/espressoLab.ts";
import {
  CASE as SUCRE_CASE,
  EXIT as SUCRE_EXIT,
  RIBBON_BASES,
  RIBBON_COUNTER,
  STAND as SUCRE_STAND,
  TABLES as SUCRE_TABLES,
} from "./venues/dining/patisserie.ts";
import { ROOMS, type RoomId } from "./core/rooms.ts";
import {
  BOOTH,
  CLERK as VAULT_CLERK,
  CRATES,
  EXIT as VAULT_EXIT,
  SOUND_CROWN,
} from "./venues/dining/vinylVault.ts";
import type { Vec2 } from "./world/walk.ts";

/** Walks from the room's spawn through each `via` point to `at` (the walker
 * heads straight for its target, as a player's clicks do); each leg must arrive. */
function assertWalks(id: RoomId, at: Vec2, what: string, via: Vec2[] = []) {
  let position = ROOMS[id].spawn.position;
  for (const goal of [...via, at]) {
    const { arrived, summary } = simulateWalk(
      ROOMS[id],
      { position, yaw: 0 },
      goal,
    );
    assert.ok(arrived, `${id}: ${what} (${goal.join(", ")}): ${summary}`);
    position = goal;
  }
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

test("vinyl vault: the sound crown's legs are solid, its opening and the clerk's floor are not", () => {
  const area = areaOf(ROOMS["vinyl-vault"]);
  const [cx, cz] = SOUND_CROWN.at;
  const half = SOUND_CROWN.opening / 2;
  const legMid = (SOUND_CROWN.fit.width / 2 + half) / 2;
  for (const side of [-1, 1])
    assert.equal(isBlocked(area, [cx + side * legMid, cz]), true, "a leg");
  assert.ok(SOUND_CROWN.opening > 2 * BODY_RADIUS + 0.3, "wide enough to pass");
  // through the arch's whole depth (the booth's glass shuts the back, 0.6 m on)
  const reach = SOUND_CROWN.fit.depth / 2;
  for (let dz = -reach; dz <= reach; dz += 0.1)
    assert.equal(isBlocked(area, [cx, cz + dz]), false, `opening at ${dz}`);
  // the clerk stands in front of the crown, on open floor
  assert.equal(isBlocked(area, VAULT_CLERK), false);
});

test("vinyl vault: the crown leaves the crates, the booth's front, the clerk and the exit reachable", () => {
  const room = ROOMS["vinyl-vault"];
  for (const crate of CRATES)
    assertWalks("vinyl-vault", [crate.x, crate.z1 + 0.7], "a crate bin");
  // round the counter's west end into the clerk's side, then through the arch
  const round: Vec2[] = [
    [3.1, 1.8],
    [3.1, VAULT_CLERK[1]],
  ];
  assertWalks("vinyl-vault", VAULT_CLERK, "the clerk's spot", round);
  assertWalks(
    "vinyl-vault",
    [SOUND_CROWN.at[0], BOOTH.z1 + 0.5],
    "through the arch to the booth's front",
    [...round, VAULT_CLERK],
  );
  const { summary } = simulateWalk(room, room.spawn, VAULT_EXIT);
  assert.ok(summary.startsWith("entered vinyl-vault-to-city"), summary);
});

test("espresso lab: the roaster stands inside the back counter's solid and under its shelf", () => {
  const area = areaOf(ROOMS["espresso-lab"]);
  const [x, z] = COUNTER_ROASTER.at;
  const { width, depth, height } = COUNTER_ROASTER.fit;
  for (const dx of [-width / 2, width / 2])
    for (const dz of [-depth / 2, depth / 2]) {
      assert.ok(x + dx > BACK_COUNTER.x0 && x + dx < BACK_COUNTER.x1);
      assert.ok(z + dz > BACK_COUNTER.z0 && z + dz < BACK_COUNTER.z1);
    }
  assert.equal(isBlocked(area, [x, z]), true);
  assert.ok(BACK_COUNTER.top + height < BACK_SHELF_Y - 0.1, "clears the shelf");
});

test("espresso lab: the counter, the cafe tables and the exit stay reachable", () => {
  const room = ROOMS["espresso-lab"];
  for (const [tx, tz] of ESPRESSO_TABLES)
    assertWalks("espresso-lab", [tx, tz + 0.9], "a cafe table");
  // the bar's front, where the player orders and starts a shift
  assertWalks(
    "espresso-lab",
    [
      (ESPRESSO_COUNTER.x0 + ESPRESSO_COUNTER.x1) / 2,
      ESPRESSO_COUNTER.z1 + 0.8,
    ],
    "the bar",
  );
  const { summary } = simulateWalk(room, room.spawn, ESPRESSO_EXIT);
  assert.ok(summary.startsWith("entered espresso-lab-to-city"), summary);
});

test("sucre: the ribbon counter is solid along the case, with room to stand in front", () => {
  const area = areaOf(ROOMS.patisserie);
  for (const [x, z] of RIBBON_COUNTER.at) {
    assert.equal(isBlocked(area, [x, z]), true, "a module");
    // the body radius shows past the front edge, the next step does not
    assert.equal(isBlocked(area, [x, z + 0.38 + BODY_RADIUS - 0.05]), true);
    assert.equal(isBlocked(area, [x, z + 0.38 + BODY_RADIUS + 0.1]), false);
  }
  // the whole 9 m of case is faced: no gap a body could slip into
  for (let x = SUCRE_CASE.x0 + 0.2; x < SUCRE_CASE.x1; x += 0.2)
    assert.equal(isBlocked(area, [x, -3.4]), true, `behind the face at ${x}`);
});

test("sucre: the counter leaves the tower stand, every table and the exit reachable", () => {
  const room = ROOMS.patisserie;
  // where the player stands to build a tower: the stand's open side
  assertWalks(
    "patisserie",
    [SUCRE_STAND[0] + 1.1, SUCRE_STAND[1]],
    "the stand",
  );
  for (const [tx, tz] of SUCRE_TABLES) {
    assertWalks("patisserie", [tx, tz + 1.1], "a table, from the south");
  }
  // along the counter's front, where the player orders
  assertWalks("patisserie", [0, -2.4], "the counter's front");
  const { summary } = simulateWalk(room, room.spawn, SUCRE_EXIT);
  assert.ok(summary.startsWith("entered patisserie-to-city"), summary);
});

test("the footprints the client draws as a failed-load stand-in are the room's blockers", () => {
  const rooms: readonly [RoomId, readonly (readonly Vec2[])[]][] = [
    ["galleria", [...RUNWAY_ARCH.legs, ...HALO_PEDESTALS.bases]],
    ["vinyl-vault", SOUND_CROWN.legs],
    ["patisserie", RIBBON_BASES],
  ];
  for (const [id, footprints] of rooms) {
    assert.ok(footprints.length > 0, id);
    for (const poly of footprints)
      assert.ok(ROOMS[id].blockers?.includes(poly), `${id} blocks its decor`);
  }
});
