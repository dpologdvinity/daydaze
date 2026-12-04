// The apartment: the door starts locked, toggling keeps furniture, and saves with
// missing or malformed fields load with safe defaults.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HOME,
  groupApartmentFurniture,
  toggleLock,
  validateHome,
} from "./home.ts";

test("a new apartment door starts locked", () => {
  assert.equal(DEFAULT_HOME.locked, true);
  assert.deepEqual(DEFAULT_HOME.furniture, []);
});

test("toggling the lock flips it without touching the furniture", () => {
  const home = {
    locked: true,
    guests: "use" as const,
    furniture: [
      { id: "lamp" as const, cell: [0, 0] as const, rotation: 0 as const },
    ],
  };
  const open = toggleLock(home);
  assert.equal(open.locked, false);
  assert.deepEqual(open.furniture, home.furniture);
  assert.equal(toggleLock(open).locked, true);
  assert.equal(home.locked, true, "input is not mutated");
});

test("a save with no home field gets a locked, empty apartment", () => {
  assert.deepEqual(validateHome(undefined), DEFAULT_HOME);
  assert.deepEqual(validateHome("home"), DEFAULT_HOME);
});

test("a malformed lock flag falls back to locked", () => {
  assert.equal(validateHome({ locked: "no", furniture: [] }).locked, true);
  assert.equal(validateHome({ locked: false, furniture: [] }).locked, false);
});

test("saved furniture passes through validation", () => {
  const home = validateHome({
    locked: false,
    furniture: [{ id: "rug", cell: [1, 2], rotation: 0 }, { id: "nope" }],
  });
  assert.deepEqual(home.furniture, [{ id: "rug", cell: [1, 2], rotation: 0 }]);
});

test("guests may use things by default; a saved look-only setting survives and a bad one repairs", () => {
  assert.equal(validateHome({ locked: false, furniture: [] }).guests, "use");
  assert.equal(
    validateHome({ locked: false, guests: "look", furniture: [] }).guests,
    "look",
  );
  assert.equal(
    validateHome({ locked: false, guests: "admin", furniture: [] }).guests,
    "use",
  );
  assert.equal(validateHome({ locked: false, guests: 3 }).guests, "use");
  assert.equal(validateHome("home").guests, "use");
});

test("groupApartmentFurniture batches repeated floor pieces by model, tint and lit TV screen", () => {
  const { wall, floorGroups } = groupApartmentFurniture(
    [
      { id: "lamp", cell: [0, 0], rotation: 0 },
      { id: "lamp", cell: [1, 0], rotation: 1 },
      { id: "sofa", cell: [0, 2], rotation: 0 },
      { id: "sofa", cell: [4, 2], rotation: 2, variant: 0 },
      { id: "sofa", cell: [0, 4], rotation: 0, variant: 1 },
      { id: "tv", cell: [2, 0], rotation: 0 },
      { id: "tv", cell: [5, 0], rotation: 0 },
      { id: "wall-art", cell: [4, 0], rotation: 0, variant: 2 },
    ],
    ["tv@5,0"],
  );

  assert.equal(wall.length, 1);
  assert.equal(wall[0]?.item.id, "wall-art");
  assert.equal(wall[0]?.lit, true);

  // Two lamps (one lit, one off would still share), two variant-0 sofas, one
  // variant-1 sofa, one lit TV, one switched-off TV -> 5 groups for 7 floor pieces.
  assert.equal(floorGroups.length, 5);
  assert.deepEqual(
    floorGroups.map((g) => ({
      id: g.id,
      tint: g.tint,
      litScreen: g.litScreen,
      count: g.items.length,
    })),
    [
      { id: "lamp", tint: 0, litScreen: false, count: 2 },
      { id: "sofa", tint: 0, litScreen: false, count: 2 },
      { id: "sofa", tint: 1, litScreen: false, count: 1 },
      { id: "tv", tint: 0, litScreen: true, count: 1 },
      { id: "tv", tint: 0, litScreen: false, count: 1 },
    ],
  );
});

test("48 repeated floor pieces collapse into one group per distinct model and tint", () => {
  const rotations = [0, 1, 2, 3] as const;
  const full = Array.from({ length: 48 }, (_, i) => ({
    id: i % 2 === 0 ? ("lamp" as const) : ("plant" as const),
    cell: [i % 8, Math.floor(i / 8)] as const,
    rotation: rotations[i % 4] ?? 0,
  }));
  const { floorGroups } = groupApartmentFurniture(full, ["lamp@0,0"]);
  assert.equal(floorGroups.length, 2);
  assert.equal(floorGroups[0]?.items.length, 24);
  assert.equal(floorGroups[1]?.items.length, 24);
});
