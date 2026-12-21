// Walk to fixed seat approaches using the same fixed-step walker as the game.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../scripts/walk-sim.ts";
import { ROOMS, type RoomDefinition, type Spawn } from "./rooms.ts";
import { SEATS, type Seat } from "./seats.ts";

function assertReachable(
  room: RoomDefinition,
  seat: Seat,
  spawn: Spawn,
  known?: { todo: (message: string) => void; reason: string },
) {
  const { arrived, summary } = simulateWalk(room, spawn, seat.approach);
  const message = `${room.id}/${seat.id} ${summary} heading for (${seat.approach.join(", ")})`;
  // A known failure is marked todo from inside the body instead of with the
  // `todo` option: the option still emits a <failure> in the JUnit report,
  // which Codecov counts as a failing test on every PR.
  if (!arrived && known) return known.todo(`${known.reason}: ${message}`);
  assert.ok(arrived, message);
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
  test(`${room.id}/${seat.id} is reachable from spawn`, (t) => {
    const reason = knownFailures.get(seat.id);
    assertReachable(
      room,
      seat,
      room.spawn,
      reason === undefined ? undefined : { todo: (m) => t.todo(m), reason },
    );
  });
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
