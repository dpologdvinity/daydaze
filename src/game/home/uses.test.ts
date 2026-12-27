// What apartment furniture does when you use it: the use table, the spots you
// walk up to, snacks and meals, and which pieces are switched off.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pointInPolygon } from "../world/walk.ts";
import { ROOMS } from "../core/rooms.ts";
import {
  FURNITURE_CATALOG,
  FURNITURE_IDS,
  type Furniture,
  type FurnitureId,
  type Rotation,
} from "./decor.ts";
import {
  MEALS,
  PIECE_USES,
  SNACKS,
  groupApartmentFurniture,
  homeUses,
  pieceKey,
  pickFrom,
  toggled,
  walkProgress,
} from "./uses.ts";

const at = (
  id: FurnitureId,
  c: number,
  r: number,
  rotation: Rotation = 0,
): Furniture => ({ id, cell: [c, r], rotation });

test("lights, screens, the stove, the fridge and the sinks can be used", () => {
  for (const id of [
    "lamp",
    "lamp-desk",
    "tv",
    "tv-flat",
    "fireplace",
    "wall-neon",
    "wall-lights",
  ] as const)
    assert.equal(PIECE_USES[id]?.kind, "switch", id);
  assert.equal(PIECE_USES.fridge?.kind, "snack");
  assert.equal(PIECE_USES.oven?.kind, "meal");
  assert.equal(PIECE_USES.sink?.kind, "wash");
  assert.equal(PIECE_USES["kitchen-sink"]?.kind, "wash");
  assert.equal(PIECE_USES.plant, undefined);
});

test("a placed piece with a use gets one spot, keyed to its place in the home", () => {
  const home = [at("plant", 0, 3), at("lamp", 5, 3), at("fridge", 6, 1)];
  const uses = homeUses(home);
  assert.deepEqual(
    uses.map((u) => [u.id, u.index, u.piece]),
    [
      ["home-use-1", 1, "lamp"],
      ["home-use-2", 2, "fridge"],
    ],
  );
});

test("every use is walked up to from open floor, outside every piece", () => {
  const home = [
    at("lamp", 0, 2),
    at("fridge", 3, 2),
    at("oven", 4, 2, 1),
    at("sink", 7, 5, 2),
    at("tv", 2, 4),
    at("wall-neon", 5, 0),
  ];
  const uses = homeUses(home);
  assert.equal(uses.length, home.length);
  for (const u of uses) {
    assert.ok(pointInPolygon(ROOMS.apartment.walkable, u.approach), u.id);
    home.forEach((f, n) => {
      if (n === u.index || FURNITURE_CATALOG[f.id].wall) return;
      const c = homeUses([f])[0];
      assert.ok(c, f.id);
      assert.ok(
        Math.hypot(u.approach[0] - c.at[0], u.approach[1] - c.at[1]) > 0.5,
        `${u.id} stands inside ${f.id}`,
      );
    });
  }
});

test("a wall piece's spot is on the back wall and approached from the floor", () => {
  const [neon] = homeUses([at("wall-neon", 5, 0)]);
  assert.ok(neon);
  assert.ok(neon.at[1] < -2.5);
  assert.ok(neon.approach[1] > neon.at[1] + 0.8);
});

test("snacks and meals are free, handwritten food and drink with no alcohol", () => {
  assert.ok(SNACKS.length >= 6 && MEALS.length >= 4);
  for (const item of [...SNACKS, ...MEALS]) {
    assert.equal(item.price, 0, item.id);
    assert.equal(item.alcohol, undefined, item.id);
    assert.ok(item.name.length > 2, item.id);
  }
  assert.ok(SNACKS.some((s) => s.kind === "drink"));
  assert.ok(SNACKS.some((s) => s.kind === "food"));
  assert.ok(MEALS.every((m) => m.kind === "food"));
  const ids = [...SNACKS, ...MEALS].map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("picking by count wraps around the list", () => {
  assert.equal(pickFrom(["a", "b", "c"], 0), "a");
  assert.equal(pickFrom(["a", "b", "c"], 4), "b");
  assert.equal(pickFrom(["a", "b", "c"], -1), "c");
});

test("switching a piece off and on again is a toggle on its key", () => {
  const lamp = at("lamp", 5, 3);
  const key = pieceKey(lamp);
  const off = toggled([], key);
  assert.deepEqual(off, [key]);
  assert.deepEqual(toggled(off, key), []);
  assert.notEqual(pieceKey(at("lamp", 5, 4)), key);
});

test("every piece in the use table is a catalog piece", () => {
  for (const id of Object.keys(PIECE_USES))
    assert.ok(
      FURNITURE_IDS.some((f) => f === id),
      id,
    );
});

test("a use carries its piece's key, so it can be found again after the layout changes", () => {
  const home = [at("plant", 0, 3), at("lamp", 5, 3)];
  const [lamp] = homeUses(home);
  assert.equal(lamp?.key, pieceKey(at("lamp", 5, 3)));
  // the plant is taken away while she walks: the lamp is now index 0
  const after = [at("lamp", 5, 3)];
  assert.equal(
    after.findIndex((f) => pieceKey(f) === lamp?.key),
    0,
  );
});

test("a use's tap target sits at the piece's height: the middle of a floor piece, the mount of a wall one", () => {
  const [fridge] = homeUses([at("fridge", 6, 1)]);
  assert.ok(fridge);
  assert.equal(fridge.y, FURNITURE_CATALOG.fridge.height / 2);
  const [neon] = homeUses([at("wall-neon", 5, 0)]);
  assert.ok(neon);
  assert.equal(neon.y, FURNITURE_CATALOG["wall-neon"].height);
});

test("a use waits while she walks to it, runs on arrival, and drops if the walk is cancelled", () => {
  const goal: [number, number] = [1, 1];
  // walking toward the spot, still far
  assert.equal(walkProgress(goal, [3, 3], [1, 1]), "walking");
  // the walker reached the goal exactly and cleared its target
  assert.equal(walkProgress(goal, [1, 1], null), "arrived");
  // a tap elsewhere took her off to another point
  assert.equal(walkProgress(goal, [3, 3], [5, 5]), "cancelled");
  // a key press or an edge ended the walk short of the spot: no stale use
  assert.equal(walkProgress(goal, [3, 3], null), "cancelled");
  // a key press in the last stretch clears the target too: still not arrived
  assert.equal(walkProgress(goal, [1.1, 1], null), "cancelled");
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
