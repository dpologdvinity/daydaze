// Walk to fixed seat approaches using the same fixed-step walker as the game.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../scripts/walk-sim.ts";
import { ROOMS, type RoomDefinition, type Spawn } from "./rooms.ts";
import { SEATS, type Seat } from "./seats.ts";

function assertReachable(room: RoomDefinition, seat: Seat, spawn: Spawn) {
  const { arrived, summary } = simulateWalk(room, spawn, seat.approach);
  assert.ok(
    arrived,
    `${room.id}/${seat.id} ${summary} heading for (${seat.approach.join(", ")})`,
  );
}

const knownFailures = new Map([
  ["gallery-bench-n0", "Gallery bench blocks the far side (#801)"],
  ["gallery-bench-n1", "Gallery bench blocks the far side (#801)"],
  ...[0, 1, 2, 4, 6, 7, 8].map(
    (i) =>
      [
        `kamayan-bench-${i}`,
        "Boodle table blocks the far side (#802)",
      ] as const,
  ),
]);

for (const seat of SEATS) {
  if (seat.room === "city") continue;
  const room = ROOMS[seat.room];
  test(
    `${room.id}/${seat.id} is reachable from spawn`,
    { todo: knownFailures.get(seat.id) ?? false },
    () => {
      assertReachable(room, seat, room.spawn);
    },
  );
}

const city = ROOMS.city;
const park: Spawn = { position: [231.5, -287], yaw: 0 };
for (const [id, spawn] of [
  ["square-bench-1-0", city.spawn],
  ["square-bench-2-0", city.spawn],
  ["park-blanket-0", park],
  ["park-blanket-4", park],
] as const) {
  test(`city/${id} is reachable`, () => {
    const seat = SEATS.find(
      (candidate) => candidate.room === "city" && candidate.id === id,
    );
    assert.ok(seat, `missing city seat ${id}`);
    assertReachable(city, seat, spawn);
  });
}
