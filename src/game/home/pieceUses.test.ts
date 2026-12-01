// Who may use what in an apartment: the owner always, guests only when the
// owner lets them, and only the lights and screens that are really in the
// layout. The server relies on these to check a guest's `use` message.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Furniture } from "./decor.ts";
import { DEFAULT_HOME, toggleGuests } from "./home.ts";
import { mayUse, pieceKey, pruneOff, switchable } from "./pieceUses.ts";

const home = (guests: "look" | "use") => ({ ...DEFAULT_HOME, guests });
const LAMP: Furniture = { id: "lamp", cell: [5, 3], rotation: 0 };
const FRIDGE: Furniture = { id: "fridge", cell: [6, 1], rotation: 0 };
const PLANT: Furniture = { id: "plant", cell: [0, 3], rotation: 0 };
const NEON: Furniture = { id: "wall-neon", cell: [4, 0], rotation: 0 };
const layout: Furniture[] = [LAMP, FRIDGE, PLANT, NEON];

test("the owner always may use things; guests only when the door setting lets them", () => {
  assert.equal(mayUse(home("look"), true), true);
  assert.equal(mayUse(home("use"), true), true);
  assert.equal(mayUse(home("use"), false), true);
  assert.equal(mayUse(home("look"), false), false);
});

test("guests may use things by default, and the owner can switch it to look-only and back", () => {
  assert.equal(DEFAULT_HOME.guests, "use");
  const look = toggleGuests(DEFAULT_HOME);
  assert.equal(look.guests, "look");
  assert.equal(toggleGuests(look).guests, "use");
  assert.equal(DEFAULT_HOME.guests, "use", "input is not mutated");
});

test("only a light or screen that is in the layout can be switched", () => {
  assert.equal(switchable(layout, pieceKey(LAMP)), true);
  assert.equal(switchable(layout, pieceKey(NEON)), true);
  // the fridge and sinks are personal, the plant does nothing
  assert.equal(switchable(layout, pieceKey(FRIDGE)), false);
  assert.equal(switchable(layout, pieceKey(PLANT)), false);
  // not in the layout at all
  assert.equal(switchable(layout, "lamp@0,0"), false);
  assert.equal(switchable(layout, "throne@1,1"), false);
});

test("switched-off keys for pieces that are gone or moved are dropped", () => {
  const lamp = pieceKey(LAMP);
  const neon = pieceKey(NEON);
  assert.deepEqual(pruneOff([lamp, neon, "lamp@9,9", "fridge@6,1"], layout), [
    lamp,
    neon,
  ]);
  assert.deepEqual(pruneOff([lamp], [FRIDGE]), []);
});
