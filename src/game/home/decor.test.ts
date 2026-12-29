// Home decor: the starter catalog, placing on the grid without mutating input,
// staying in the grid, no overlaps, and rotation swapping the footprint.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ARTWORKS } from "../venues/outdoors/artworks.ts";
import {
  FURNITURE_CATALOG,
  FURNITURE_IDS,
  HOME_GRID,
  lookGroups,
  moveFurniture,
  printArtwork,
  pieceAt,
  placeFurniture,
  removeFurniture,
  rotateFurniture,
  setVariant,
  validateFurniture,
  type Furniture,
} from "./decor.ts";
import { homeSolids } from "./decorSolids.ts";
import { typedKeys } from "../core/typed.ts";
import { homeSeats } from "../seats.ts";
import { seatSolidsOf } from "../seatSolids.ts";
import { createWalker, SIM_STEP } from "../walker.ts";
import { stepWalker3D } from "../walker3d.ts";
import type { WalkArea } from "../core/areaTypes.ts";

test("the starter catalog has named pieces with sizes in grid cells", () => {
  const ids = typedKeys(FURNITURE_CATALOG);
  assert.ok(ids.length >= 6, "at least six starter pieces");
  for (const id of ids) {
    const item = FURNITURE_CATALOG[id];
    assert.ok(item.name.length > 0);
    assert.ok(item.width >= 1 && item.depth >= 1);
  }
});

test("placing a piece adds it on the grid and leaves the input untouched", () => {
  const before: Furniture[] = [];
  const after = placeFurniture(before, "sofa", [1, 1], 0);
  assert.ok(after);
  assert.equal(after.length, 1);
  assert.deepEqual(after[0], { id: "sofa", cell: [1, 1], rotation: 0 });
  assert.equal(before.length, 0);
});

test("a piece cannot leave the grid", () => {
  assert.equal(placeFurniture([], "bed", [HOME_GRID.columns, 0], 0), null);
  assert.equal(placeFurniture([], "bed", [-1, 0], 0), null);
  const { width } = FURNITURE_CATALOG.bed;
  assert.equal(
    placeFurniture([], "bed", [HOME_GRID.columns - width + 1, 0], 0),
    null,
  );
});

test("pieces cannot overlap, but may touch", () => {
  const sofa = placeFurniture([], "sofa", [0, 0], 0);
  assert.ok(sofa);
  assert.equal(placeFurniture(sofa, "lamp", [0, 0], 0), null);
  const beside = placeFurniture(
    sofa,
    "lamp",
    [FURNITURE_CATALOG.sofa.width, 0],
    0,
  );
  assert.ok(beside);
  assert.equal(beside.length, 2);
});

test("rotation swaps the footprint, so a piece must fit the grid turned", () => {
  const wide = FURNITURE_CATALOG.sofa;
  assert.ok(wide.width > wide.depth, "test needs a wider-than-deep piece");
  // The sofa is 3 wide and 1 deep: it fits in the bottom right corner, but
  // turned it is 1 wide and 3 deep and runs off the bottom edge.
  const corner: [number, number] = [
    HOME_GRID.columns - wide.width,
    HOME_GRID.rows - wide.depth,
  ];
  assert.ok(placeFurniture([], "sofa", corner, 0));
  assert.equal(placeFurniture([], "sofa", corner, 1), null);
});

test("moving to a free cell keeps the rotation; moving onto a piece fails", () => {
  let items = placeFurniture([], "sofa", [0, 0], 1);
  assert.ok(items);
  items = placeFurniture(items, "lamp", [5, 5], 0);
  assert.ok(items);
  const moved = moveFurniture(items, 0, [2, 2]);
  assert.ok(moved);
  assert.deepEqual(moved[0], { id: "sofa", cell: [2, 2], rotation: 1 });
  assert.equal(moveFurniture(items, 0, [5, 5]), null);
});

test("rotating checks the grid and other pieces", () => {
  const items = placeFurniture([], "sofa", [0, 0], 0);
  assert.ok(items);
  const turned = rotateFurniture(items, 0);
  assert.ok(turned);
  assert.equal(turned[0].rotation, 1);
  assert.equal(rotateFurniture(turned, 0)?.[0].rotation, 2);
  const blocked = placeFurniture(items, "lamp", [0, 1], 0);
  assert.ok(blocked);
  assert.equal(rotateFurniture(blocked, 0), null);
});

test("removing a piece takes it out by index", () => {
  let items = placeFurniture([], "lamp", [0, 0], 0);
  assert.ok(items);
  items = placeFurniture(items, "rug", [3, 3], 0);
  assert.ok(items);
  const left = removeFurniture(items, 0);
  assert.deepEqual(left, [{ id: "rug", cell: [3, 3], rotation: 0 }]);
  assert.equal(removeFurniture(items, 9), null);
});

test("saved furniture is validated: bad entries are dropped, not trusted", () => {
  const valid = validateFurniture([
    { id: "lamp", cell: [0, 0], rotation: 0 },
    { id: "unicorn", cell: [0, 0], rotation: 0 },
    { id: "rug", cell: [99, 0], rotation: 0 },
    { id: "rug", cell: [1, 1], rotation: 7 },
    { id: "rug", cell: "1,1", rotation: 0 },
    null,
  ]);
  assert.deepEqual(valid, [{ id: "lamp", cell: [0, 0], rotation: 0 }]);
  assert.deepEqual(validateFurniture("nope"), []);
});

test("saved furniture that overlaps is dropped after the first piece", () => {
  const valid = validateFurniture([
    { id: "lamp", cell: [0, 0], rotation: 0 },
    { id: "lamp", cell: [0, 0], rotation: 0 },
  ]);
  assert.equal(valid.length, 1);
});

test("pieceAt finds the piece covering a cell, turned or not", () => {
  let items = placeFurniture([], "sofa", [0, 0], 0);
  assert.ok(items);
  items = placeFurniture(items, "lamp", [6, 5], 0);
  assert.ok(items);
  assert.equal(pieceAt(items, 2, 0), 0);
  assert.equal(pieceAt(items, 3, 0), -1);
  assert.equal(pieceAt(items, 6, 5), 1);
  const turned = rotateFurniture(items, 0);
  assert.ok(turned);
  assert.equal(pieceAt(turned, 0, 2), 0);
  assert.equal(pieceAt(turned, 1, 0), -1);
});

test("every catalog piece has a model file and a sane footprint", async () => {
  const { existsSync } = await import("node:fs");
  for (const id of FURNITURE_IDS) {
    const { width, depth, height } = FURNITURE_CATALOG[id];
    // wall prints, lights and the neon sign are drawn in code, not modeled
    const drawn = ["wall-art", "wall-art-wide", "wall-lights", "wall-neon"];
    if (id === "aquarium-tank") {
      for (const tier of ["low", "medium", "high"])
        assert.ok(
          existsSync(
            `public/models/city-hobbies/aquarium-driftwood-${tier}.glb`,
          ),
        );
    } else if (
      id === "restored-natural-table" ||
      id === "restored-walnut-table"
    ) {
      for (const tier of ["low", "medium", "high"])
        assert.ok(
          existsSync(`public/models/city-hobbies/antique-table-${tier}.glb`),
        );
    } else if (
      id === "restored-natural-cabinet" ||
      id === "restored-walnut-cabinet"
    ) {
      assert.ok(existsSync("public/models/shops/vintage_cabinet_01.glb"));
    } else if (!drawn.includes(id))
      assert.ok(existsSync(`public/models/home/${id}.glb`), `${id}.glb`);
    assert.ok(width >= 1 && depth >= 1 && width <= HOME_GRID.columns);
    assert.ok(depth <= HOME_GRID.rows && height > 0, id);
  }
});

test("saves from the original eight-piece catalog still load", () => {
  const old = [
    { id: "sofa", cell: [0, 0], rotation: 0 },
    { id: "bed", cell: [4, 0], rotation: 1 },
    { id: "tv", cell: [0, 2], rotation: 0 },
    { id: "ghost", cell: [0, 5], rotation: 0 },
  ];
  assert.deepEqual(
    validateFurniture(old).map((f) => f.id),
    ["sofa", "bed", "tv"],
  );
});

test("wall pieces share the back wall, not the floor", () => {
  const floor = placeFurniture([], "sofa", [0, 0], 0);
  assert.ok(floor);
  // a mirror hangs over the sofa's cells
  const hung = placeFurniture(floor, "wall-mirror", [0, 0], 0);
  assert.ok(hung);
  // two wall pieces cannot share a column; wall pieces stay on the wall row
  assert.equal(placeFurniture(hung, "wall-shelf", [0, 0], 0), null);
  assert.ok(placeFurniture(hung, "wall-shelf", [4, 0], 0));
  // nothing hangs over the window
  assert.equal(placeFurniture([], "wall-art", [2, 0], 0), null);
  assert.equal(placeFurniture([], "wall-shelf", [0, 0], 0), null);
  assert.equal(placeFurniture([], "wall-mirror", [0, 1], 0), null);
  assert.equal(placeFurniture([], "wall-neon", [7, 0], 0), null);
  // the wall piece does not block the floor, and cannot be rotated
  assert.equal(pieceAt(hung, 1, 0), 0);
  assert.equal(rotateFurniture(hung, 1), null);
});

test("looks: set, clear and validate a variant", () => {
  const one = placeFurniture([], "sofa", [0, 0], 0, 1);
  assert.ok(one);
  assert.equal(one[0]?.variant, 1);
  assert.equal(placeFurniture([], "sofa", [0, 0], 0, 9), null);
  const back = setVariant(one, 0, 0);
  assert.deepEqual(back?.[0], { id: "sofa", cell: [0, 0], rotation: 0 });
  assert.equal(setVariant(one, 0, 4), null);
  const loaded = validateFurniture([
    { id: "sofa", cell: [0, 0], rotation: 0, variant: 2 },
    { id: "bed", cell: [4, 0], rotation: 0, variant: 99 },
    { id: "tv", cell: [0, 3], rotation: 0, variant: "x" },
  ]);
  assert.deepEqual(
    loaded.map((f) => f.variant),
    [2, undefined, undefined],
  );
});

test("prints keep their six saved looks and add the paintings after them", () => {
  const names = FURNITURE_CATALOG["wall-art"].variants;
  // saved homes store the index: these six must stay where they were
  assert.deepEqual(names.slice(0, 6), [
    "Sunset",
    "Palm",
    "Heart",
    "Stars",
    "Moon",
    "Wave",
  ]);
  assert.deepEqual(FURNITURE_CATALOG["wall-art-wide"].variants, names);
  for (let v = 0; v < 6; v++) assert.equal(printArtwork(v), null);
  for (let v = 6; v < names.length; v++) {
    const art = printArtwork(v);
    assert.ok(art, `variant ${v}`);
    assert.equal(names[v], ARTWORKS[art].title);
  }
  assert.equal(printArtwork(names.length), null);
  assert.equal(printArtwork(-1), null);
  // an old save's variant 5 loads as before; a painting variant loads now
  const saved = [
    { id: "wall-art", cell: [4, 0], rotation: 0, variant: 5 },
    { id: "wall-art-wide", cell: [6, 0], rotation: 0, variant: 6 },
  ];
  assert.deepEqual(
    validateFurniture(saved).map((f) => f.variant),
    [5, 6],
  );
});

test("look groups cover every look once, drawn looks first and ungrouped", () => {
  for (const id of FURNITURE_IDS) {
    const groups = lookGroups(id);
    const all = groups.flatMap((g) => [...g.indexes]);
    assert.deepEqual(
      [...all].sort((a, b) => a - b),
      FURNITURE_CATALOG[id].variants.map((_, i) => i),
      id,
    );
    assert.equal(groups[0]?.label, null, `${id} starts ungrouped`);
  }
  // prints split into the six drawn looks and one group per painting kind
  const prints = lookGroups("wall-art");
  assert.deepEqual(
    prints.map((g) => g.label),
    [null, "Sapphic", "Filipino", "Daydaze"],
  );
  assert.deepEqual(prints[0]?.indexes, [0, 1, 2, 3, 4, 5]);
  for (const g of prints.slice(1))
    for (const i of g.indexes) {
      const art = printArtwork(i);
      assert.ok(art);
      assert.equal(ARTWORKS[art].group, g.label?.toLowerCase());
    }
  // a piece with a handful of looks stays one plain list
  assert.equal(lookGroups("sofa").length, 1);
});

test("homeSolids builds measured heights, sofa backrest, and skips rugs, lamps, and wall items", () => {
  const layout: Furniture[] = [
    { id: "rug", cell: [0, 0], rotation: 0 },
    { id: "rug-round", cell: [4, 0], rotation: 0 },
    { id: "lamp", cell: [7, 0], rotation: 0 },
    { id: "lamp-desk", cell: [7, 1], rotation: 0 },
    { id: "wall-art", cell: [4, 0], rotation: 0 },
    { id: "table", cell: [0, 0], rotation: 0 },
    { id: "coffee-table", cell: [2, 0], rotation: 0 },
    { id: "bed", cell: [3, 0], rotation: 0 },
    { id: "bookshelf", cell: [5, 0], rotation: 0 },
    { id: "desk", cell: [0, 3], rotation: 0 },
    { id: "sofa", cell: [0, 5], rotation: 0 },
  ];
  const solids = homeSolids(layout);
  const byId = new Map(solids.map((s) => [s.id, s]));

  // Skipped decor
  for (const skip of ["rug", "rug-round", "lamp", "lamp-desk", "wall-art"]) {
    assert.equal(
      solids.some((s) => s.id.includes(skip)),
      false,
      `${skip} should be skipped`,
    );
  }

  assert.equal(byId.get("home-table-5")?.topY, 0.75);
  assert.equal(byId.get("home-table-5")?.climbable, true);
  assert.equal(byId.get("home-coffee-table-6")?.topY, 0.45);
  assert.equal(byId.get("home-bed-7")?.topY, 0.55);
  assert.equal(byId.get("home-bed-7")?.climbable, true);
  assert.equal(byId.get("home-bookshelf-8")?.topY, 1.8);
  assert.equal(byId.get("home-bookshelf-8")?.climbable, false);
  assert.equal(byId.get("home-desk-9")?.topY, 0.75);

  // Sofa has climbable cushion at 0.46 m and non-climbable backrest at rear (-z for rotation 0)
  const cushion = byId.get("home-sofa-10");
  const back = byId.get("home-sofa-10-back");
  assert.ok(cushion && back);
  assert.equal(cushion.topY, 0.46);
  assert.equal(cushion.climbable, true);
  assert.equal(back.climbable, false);
  assert.ok(back.topY > cushion.topY);
  assert.equal(cushion.shape.kind, "obb");
  assert.equal(back.shape.kind, "obb");
  assert.ok(back.shape.cz < cushion.shape.cz);
  assert.ok(back.shape.hz < cushion.shape.hz);

  // Rotating sofa to rotation 1 (facing +x) places backrest on -x side
  const rotated = homeSolids([{ id: "sofa", cell: [0, 0], rotation: 1 }]);
  const rotCushion = rotated.find((s) => s.id === "home-sofa-0");
  const rotBack = rotated.find((s) => s.id === "home-sofa-0-back");
  assert.ok(rotCushion && rotBack);
  assert.equal(rotCushion.shape.kind, "obb");
  assert.equal(rotBack.shape.kind, "obb");
  assert.ok(rotBack.shape.cx < rotCushion.shape.cx);
  assert.ok(Math.abs(rotBack.shape.cz - rotCushion.shape.cz) < 1e-9);
});

test("walking into apartment sofa, armchair, office-chair, and bed triggers autoSit", () => {
  const openArea: WalkArea = {
    surfaces: [
      [
        [-10, -10],
        [10, -10],
        [10, 10],
        [-10, 10],
      ],
    ],
    blockers: [],
    portals: [],
  };
  const walkToSeat = (
    layout: Furniture[],
    start: readonly [number, number],
    dir: readonly [number, number],
    steps = 50,
  ) => {
    const seats = homeSeats(layout);
    const statics = [...homeSolids(layout), ...seatSolidsOf(seats)];
    const w = createWalker({
      position: [start[0], start[1]],
      yaw: Math.atan2(dir[0], dir[1]),
    });
    let satId: string | null = null;
    for (let i = 0; i < steps && !satId; i++) {
      satId = stepWalker3D(w, openArea, [dir[0], dir[1]], SIM_STEP, 1, {
        statics,
      }).autoSit;
    }
    return { satId, walker: w };
  };

  // Sofa: slot-aligned AND dead-center front approaches auto-sit; back is blocked.
  const sofa: Furniture[] = [{ id: "sofa", cell: [2, 2], rotation: 0 }];
  const sofaSlot = homeSeats(sofa)[0];
  assert.equal(
    walkToSeat(sofa, [sofaSlot.at[0], sofaSlot.at[1] + 1.4], [0, -1]).satId,
    sofaSlot.id,
  );
  assert.ok(
    walkToSeat(sofa, [-0.5, 0.9], [0, -1]).satId?.startsWith("home-sofa-0-"),
  );
  const sofaBack = walkToSeat(sofa, [-0.5, -2.0], [0, 1]);
  assert.equal(sofaBack.satId, null);
  assert.ok(sofaBack.walker.pos[1] < -0.96);

  // Armchair: front approach auto-sits.
  const chair: Furniture[] = [{ id: "armchair", cell: [2, 2], rotation: 0 }];
  const chairSeat = homeSeats(chair)[0];
  assert.equal(
    walkToSeat(chair, [chairSeat.at[0], chairSeat.at[1] + 1.4], [0, -1]).satId,
    chairSeat.id,
  );

  // Office chair paired with a desk: side-aisle approach auto-sits.
  const deskChair: Furniture[] = [
    { id: "desk", cell: [2, 0], rotation: 0 },
    { id: "office-chair", cell: [2, 1], rotation: 0 },
  ];
  const officeSeat = homeSeats(deskChair)[0];
  const odx = officeSeat.approach[0] - officeSeat.at[0];
  const odz = officeSeat.approach[1] - officeSeat.at[1];
  const olen = Math.hypot(odx, odz);
  const onx = odx / olen;
  const onz = odz / olen;
  assert.equal(
    walkToSeat(
      deskChair,
      [officeSeat.approach[0] + onx * 0.8, officeSeat.approach[1] + onz * 0.8],
      [-onx, -onz],
    ).satId,
    officeSeat.id,
  );

  // Bed: side approach auto-sits without colliding with the mattress.
  const bed: Furniture[] = [{ id: "bed", cell: [2, 2], rotation: 0 }];
  const bedSeat = homeSeats(bed)[0];
  const bdx = bedSeat.approach[0] - bedSeat.at[0];
  const bdz = bedSeat.approach[1] - bedSeat.at[1];
  const bedLen = Math.hypot(bdx, bdz);
  const bnx = bdx / bedLen;
  const bnz = bdz / bedLen;
  assert.equal(
    walkToSeat(
      bed,
      [bedSeat.approach[0] + bnx * 0.8, bedSeat.approach[1] + bnz * 0.8],
      [-bnx, -bnz],
    ).satId,
    bedSeat.id,
  );
});
