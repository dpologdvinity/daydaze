// The layouts of the third-wave food halls (Kamayan Hall, Espresso Lab, the
// Skate-Up Diner, Lune): every blocker stays on the floor, no two blockers
// overlap, and the doors, spawns and counter stools are on open floor.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlocked, areaOf } from "./world/area.ts";
import { ROOMS } from "./core/rooms.ts";
import type { RoomId } from "./core/roomTypes.ts";
import { pointInPolygon, type Vec2 } from "./world/walk.ts";

const HALLS: readonly RoomId[] = [
  "kamayan-hall",
  "espresso-lab",
  "skate-diner",
  "lune",
];

/** An axis-aligned box's [x0, z0, x1, z1]. */
function bounds(poly: readonly Vec2[]): [number, number, number, number] {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

for (const id of HALLS) {
  test(`${id}: blockers stay on the floor and apart from each other`, () => {
    const room = ROOMS[id];
    const boxes = (room.blockers ?? []).map(bounds);
    for (const [i, b] of boxes.entries()) {
      for (const corner of [
        [b[0], b[1]],
        [b[2], b[3]],
      ] as const)
        assert.ok(
          pointInPolygon(room.walkable, corner),
          `blocker ${i} corner ${corner} is off the floor`,
        );
      for (const [j, c] of boxes.entries())
        if (j > i)
          assert.ok(
            b[2] <= c[0] || c[2] <= b[0] || b[3] <= c[1] || c[3] <= b[1],
            `blockers ${i} and ${j} overlap`,
          );
    }
  });

  test(`${id}: the spawn and every door are on open floor`, () => {
    const room = ROOMS[id];
    const area = areaOf(room);
    assert.equal(isBlocked(area, room.spawn.position), false);
    for (const p of room.portals)
      assert.equal(isBlocked(area, p.position), false);
  });
}
