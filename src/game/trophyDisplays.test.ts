// The trophy displays (Meshy decor in six venues): a plinth on the floor is a
// solid for the player's body, a trophy standing on a fixture sits inside that
// fixture's solid footprint, and the way from the spawn to every exit and
// past each plinth stays open for the real walker.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../scripts/walk-sim.ts";
import { areaOf, isBlocked } from "./area.ts";
import { COUNTER, TROPHY_SPOT as ARCADE_TROPHY } from "./boardwalkArcade.ts";
import { TROPHY_DISPLAY as CATWALK_TROPHY } from "./catwalk.ts";
import { ROOMS, type RoomId } from "./rooms.ts";
import { MIC } from "./karaoke.ts";
import { DROP_IN, TROPHY_SPOT as SKATE_TROPHY } from "./skatepark.ts";
import { TROPHY_DISPLAY as SPEEDWAY_TROPHY } from "./speedway/layout.ts";
import { SPEEDWAY_SPOTS } from "./speedway/spots.ts";
import { SHACK, TROPHY_SPOT as SURF_TROPHY } from "./surfShack.ts";
import type { Vec2 } from "./walk.ts";

type Plinth = { x: number; z: number; half: number };

/** Floor plinths: solid for the body, open a body's width around. */
const PLINTHS: readonly [RoomId, Plinth, Vec2[]][] = [
  [
    "speedway",
    SPEEDWAY_TROPHY,
    [
      [2.6, -3.2],
      [2.6, -5.7],
    ],
  ],
  [
    "catwalk",
    CATWALK_TROPHY,
    [
      [-5.9, 7.6],
      [-7, 6.5],
      [-7, 8.6],
    ],
  ],
];

for (const [id, plinth, approaches] of PLINTHS) {
  const room = ROOMS[id];
  test(`${id}: the trophy plinth is solid and walkable around`, () => {
    const area = areaOf(room);
    const { x, z, half } = plinth;
    assert.equal(isBlocked(area, [x, z]), true);
    assert.equal(isBlocked(area, [x + half + 0.05, z]), true, "body radius");
    assert.equal(isBlocked(area, [x + half + 0.6, z]), false);
    for (const at of approaches) {
      const { arrived, summary } = simulateWalk(room, room.spawn, at);
      assert.ok(arrived, `${id}: ${summary} heading for (${at.join(", ")})`);
    }
  });
}

test("fixture trophies stand inside a solid footprint", () => {
  const { x, z } = ARCADE_TROPHY;
  assert.ok(
    x > COUNTER.x0 && x < COUNTER.x1 && z > COUNTER.z0 && z < COUNTER.z1,
  );
  assert.ok(
    SURF_TROPHY.x > SHACK.x0 &&
      SURF_TROPHY.x < SHACK.x1 &&
      SURF_TROPHY.z > SHACK.z0 &&
      SURF_TROPHY.z < SHACK.z1,
  );
  // the skatepark's east deck is part of the half-pipe's blocker
  const deck = areaOf(ROOMS.skatepark);
  assert.equal(isBlocked(deck, [SKATE_TROPHY.x, SKATE_TROPHY.z]), true);
});

/** Rooms whose exit pad sits behind a solid, so the walk goes round it. */
const VIA: Partial<Record<RoomId, Vec2>> = {
  // the bleachers' back rows stand between the spawn and the gate
  skatepark: [4.2, 7.4],
};

for (const id of [
  "karaoke",
  "speedway",
  "boardwalk-arcade",
  "surf-shack",
  "skatepark",
  "catwalk",
] as const) {
  test(`${id}: the spawn still reaches every exit`, () => {
    const room = ROOMS[id];
    const via = VIA[id];
    const start = via ? { position: via, yaw: 0 } : room.spawn;
    if (via) {
      const leg = simulateWalk(room, room.spawn, via);
      assert.ok(leg.arrived, `${id} to ${via.join(", ")}: ${leg.summary}`);
    }
    for (const portal of room.portals) {
      const { summary } = simulateWalk(room, start, portal.position);
      // the walk must fire this very portal: reaching its spot is not enough
      assert.ok(
        summary.startsWith(`entered ${portal.id}`),
        `${id} to ${portal.id}: ${summary}`,
      );
    }
  });
}

/** The interaction each room's trophy sits near: where the player stands to use it. */
const INTERACTIONS: readonly [RoomId, string, Vec2][] = [
  ["karaoke", "the mic", MIC],
  ...SPEEDWAY_SPOTS.map((spot): [RoomId, string, Vec2] => [
    "speedway",
    spot.label,
    spot.position,
  ]),
  [
    "boardwalk-arcade",
    "the prize counter",
    [(COUNTER.x0 + COUNTER.x1) / 2, COUNTER.z1 + 0.7],
  ],
  // in front of the rental counter, facing its trophy
  ["surf-shack", "the rental counter", [SHACK.x0 - 0.6, SURF_TROPHY.z]],
  ["skatepark", "the drop-in ladder", DROP_IN],
  // by the coat check, across the lobby from the plinth
  ["catwalk", "the coat check", [3.8, 7.6]],
];

for (const [id, name, at] of INTERACTIONS) {
  test(`${id}: ${name} is reachable at the player's body radius`, () => {
    const room = ROOMS[id];
    const { arrived, summary } = simulateWalk(room, room.spawn, at);
    assert.ok(arrived, `${id} to ${name}: ${summary}`);
  });
}
