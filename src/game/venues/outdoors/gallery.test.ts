// Gallery 44's layout: the Meshy sculpture blocks its own foot and nothing
// else, and the player (walking with the game's fixed-step walker) still
// reaches the easel, the desk, the sculpture's bay and the door.
import assert from "node:assert/strict";
import test from "node:test";
import { simulateWalk } from "../../../../scripts/walk-sim.ts";
import { areaOf, isBlocked } from "../../area.ts";
import {
  BOUNDS,
  CONSIGN_PLINTHS,
  DECOR,
  DESK,
  EASEL,
  EXIT,
  PLINTHS,
} from "./gallery.ts";
import { ROOMS } from "../../rooms.ts";
import type { Vec2 } from "../../core/walk.ts";

const room = ROOMS.gallery;
const [fx, fz] = DECOR.fold.at;

test("the sculpture blocks its foot, with the room side and the wall side open", () => {
  const area = areaOf(room);
  assert.ok(isBlocked(area, [fx, fz]));
  for (const at of [
    [fx + 1, fz],
    [fx, fz + 1],
    [fx, fz - 1],
    [fx - 0.9, fz],
  ] as const)
    assert.ok(!isBlocked(area, at), `${at} is open`);
});

test("the player walks from the door to the easel, the desk and the sculpture, and out again", () => {
  const stops: [string, Vec2][] = [
    ["easel", [EASEL[0], EASEL[1] + 0.9]],
    ["desk", [DESK.x0 - 0.7, (DESK.z0 + DESK.z1) / 2]],
    ["sculpture", [fx + 1, fz]],
    ["sculpture's far side", [fx, fz - 1]],
  ];
  for (const [name, target] of stops) {
    const there = simulateWalk(room, room.spawn, target);
    assert.ok(there.arrived, `${name}: ${there.summary}`);
  }
  // and out again from the sculpture's bay
  const out = simulateWalk(room, { position: [fx + 1, fz], yaw: 0 }, EXIT);
  assert.match(
    out.summary,
    /entered gallery-to-city/,
    `sculpture back to the door: ${out.summary}`,
  );
});

test("the mobile hangs from the ceiling and the sculpture clears the left wall", () => {
  assert.ok(DECOR.mobile.at[1] <= 5);
  assert.ok(fx - 0.3 - -9 >= 1.2, "1.2 m between the foot and the wall");
});

test("consignment plinths stay inside the floor and clear of blockers, sculpture plinths and easel", () => {
  const area = areaOf(room);
  assert.equal(CONSIGN_PLINTHS.length, 3);
  for (const [x, z] of CONSIGN_PLINTHS) {
    assert.ok(
      x > BOUNDS.x0 + 0.5 && x < BOUNDS.x1 - 0.5,
      `x inside bounds: ${x}`,
    );
    assert.ok(
      z > BOUNDS.z0 + 0.5 && z < BOUNDS.z1 - 0.5,
      `z inside bounds: ${z}`,
    );
    assert.ok(!isBlocked(area, [x, z]), `clear of blockers: ${x},${z}`);
    for (const [px, pz] of PLINTHS) {
      assert.ok(Math.hypot(x - px, z - pz) >= 1.2, "clear of sculpture plinth");
    }
    assert.ok(Math.hypot(x - EASEL[0], z - EASEL[1]) >= 1.2, "clear of easel");
  }
});
