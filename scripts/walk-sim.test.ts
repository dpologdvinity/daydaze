// Check the walk simulator's exit status, input validation, and path summaries.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ROOMS } from "../src/game/core/rooms.ts";
import { runWalkSim, simulateWalk } from "./walk-sim.ts";

test("walk-sim reports an arrival", () => {
  const result = runWalkSim(["plaza", "0,0", "0,1"]);
  assert.equal(result.status, 0, result.message);
  assert.match(result.message, /arrived at \d+\.\d+ s/);
});

test("walk-sim reports where and when a walk stopped short", () => {
  const result = runWalkSim(["plaza", "0,0", "0,100"]);
  assert.equal(result.status, 1, result.message);
  assert.match(result.message, /stuck at .+ since \d+\.\d+ s/);
});

test("walk-sim reports entering a portal before arriving", () => {
  const room = ROOMS["boba-matcha"];
  const result = runWalkSim([room.id, room.spawn.position.join(","), "0,5"]);
  assert.equal(result.status, 1, result.message);
  assert.match(result.message, /entered boba-matcha-to-city at /);
});

test("walk-sim stops an unfinished walk after 60 simulated seconds", () => {
  const room = {
    ...ROOMS.plaza,
    walkable: [
      [-1, -1],
      [500, -1],
      [500, 1],
      [-1, 1],
    ] as const,
    portals: [],
  };
  const result = simulateWalk(
    room,
    { position: [0, 0], yaw: Math.PI / 2 },
    [400, 0],
  );
  assert.equal(result.arrived, false);
  assert.match(result.summary, /timed out at .+ after 60 s/);
});

test("walk-sim rejects invalid coordinates and shows usage", () => {
  const result = runWalkSim(["plaza", "0,0", ",1"]);
  assert.equal(result.status, 2, result.message);
  assert.match(result.message, /Usage: .*walk-sim\.ts <room> <x,z> <x,z>/);
});
