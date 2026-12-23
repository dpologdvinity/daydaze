// Cold desk bridge: default state, drink callback hook, and simulated sneeze
// cone placement in front of the player.
import assert from "node:assert/strict";
import test from "node:test";
import {
  coldDesk,
  simulateSneezeOnPlayer,
  type ColdSneezeEvent,
} from "./cold.ts";
import { playerSpot } from "./playerSpot.ts";
import { consumeFood } from "../food/store.ts";

test("simulateSneezeOnPlayer places the sneezer 0.8 m ahead facing the player", () => {
  const prevSpot = { x: playerSpot.x, z: playerSpot.z };
  const prevYaw = coldDesk.yaw;
  const prevExpose = coldDesk.onExpose;
  const seen: ColdSneezeEvent[] = [];
  try {
    playerSpot.x = 10;
    playerSpot.z = 20;
    coldDesk.yaw = 0;
    coldDesk.onExpose = (ev) => {
      seen.push(ev);
    };
    simulateSneezeOnPlayer(false);
    assert.equal(seen.length, 1);
    const [ev] = seen;
    assert.equal(ev.sneezerMasked, false);
    assert.ok(Math.abs(ev.fromPos[0] - 10) < 1e-6);
    assert.ok(Math.abs(ev.fromPos[1] - 20.8) < 1e-6);
    assert.ok(Math.abs(ev.fromYaw - Math.PI) < 1e-6);
  } finally {
    playerSpot.x = prevSpot.x;
    playerSpot.z = prevSpot.z;
    coldDesk.yaw = prevYaw;
    coldDesk.onExpose = prevExpose;
  }
});

test("consumeFood('drink') triggers coldDesk.onDrink when registered", () => {
  const prev = coldDesk.onDrink;
  let called = 0;
  try {
    coldDesk.onDrink = () => {
      called++;
    };
    consumeFood("food");
    assert.equal(called, 0);
    consumeFood("drink");
    assert.equal(called, 1);
  } finally {
    coldDesk.onDrink = prev;
  }
});
