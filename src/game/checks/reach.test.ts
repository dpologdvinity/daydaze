// Walk to fixed seat approaches using the same fixed-step walker as the game.
import assert from "node:assert/strict";
import { test } from "node:test";
import { simulateWalk } from "../../../scripts/walk-sim.ts";
import { ROOMS, type RoomDefinition, type Spawn } from "../rooms.ts";
import { SEATS, type Seat } from "../seats.ts";
import { WALK_IN_SEATS } from "../city/buildings/walkInSeats.ts";
import {
  WALK_INS,
  pointOutFrom,
  walkInArrival,
} from "../city/buildings/walkIns.ts";

function assertReachable(room: RoomDefinition, seat: Seat, spawn: Spawn) {
  const { arrived, summary } = simulateWalk(room, spawn, seat.approach);
  const message = `${room.id}/${seat.id} ${summary} heading for (${seat.approach.join(", ")})`;
  assert.ok(arrived, message);
}

for (const seat of SEATS) {
  if (seat.room === "city") continue;
  const room = ROOMS[seat.room];
  test(`${room.id}/${seat.id} is reachable from spawn`, () => {
    assertReachable(room, seat, room.spawn);
  });
}

// Both venues are also walk-ins: their placed seats use the city walker.
for (const venue of ["gallery", "kamayan-hall"] as const) {
  const spawn = walkInArrival("city", venue);
  const placement = WALK_INS.find((w) => w.venue === venue);
  assert.ok(spawn);
  assert.ok(placement);
  const sidewalk: Spawn = { ...spawn, position: pointOutFrom(placement, 2.5) };
  for (const seat of WALK_IN_SEATS.filter((s) => s.room === venue)) {
    test(`city/${seat.id} is reachable from the venue arrival`, () => {
      assertReachable(ROOMS.city, seat, spawn);
      const back = simulateWalk(
        ROOMS.city,
        { position: seat.approach, yaw: seat.yaw },
        spawn.position,
      );
      assert.ok(back.arrived, `${seat.id} back to arrival: ${back.summary}`);
    });
    test(`city/${seat.id} is reachable from the sidewalk and back`, () => {
      assertReachable(ROOMS.city, seat, sidewalk);
      const back = simulateWalk(
        ROOMS.city,
        { position: seat.approach, yaw: seat.yaw },
        sidewalk.position,
      );
      assert.ok(back.arrived, `${seat.id} back to sidewalk: ${back.summary}`);
    });
  }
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
