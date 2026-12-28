// The Meshy street decor (meshyDecor.ts): each piece hangs on the facade it is
// named for, clear of the heads of walkers and out of the sidewalk's way, and
// whatever is solid leaves every walking route open for the player's body.
import assert from "node:assert/strict";
import test from "node:test";
import { isBlocked, stepInArea } from "../../area.ts";
import { MESHY_PROPS } from "./meshyModels.ts";
import { pointInPolygon, type Vec2 } from "../../core/walk.ts";
import { neighborhoodAt } from "../cells.ts";
import { BUILDINGS, CITY_AREA } from "../layout.ts";
import { MARKET_BLOCKERS, MARKET_PEOPLE } from "../events/nightMarket.ts";
import { DECOR, DECOR_BLOCKERS, onWall, sizeOf } from "./meshyDecor.ts";

/** Taller than the doll and her hair, so an overhead piece never meets a head. */
const HEAD_CLEARANCE = 2;

/** True if a body at `at` touches the single `polygon`. */
const isBlockedBy = (polygon: readonly Vec2[], at: Vec2): boolean =>
  isBlocked({ surfaces: [], blockers: [polygon], portals: [] }, at);

/** The pieces hung over the Little Manila food street's sidewalk. */
const WALL_HUNG = [
  "carinderia-tagpi-canopy",
  "turo-turo-mango-awning",
] as const;

const piece = (id: string) => {
  const found = DECOR.find((p) => p.id === id);
  assert.ok(found, `no piece ${id}`);
  return found;
};

/** The building whose footprint holds `at`, if any. */
const buildingAt = (at: Vec2) =>
  BUILDINGS.find((b) => pointInPolygon(b.footprint, at))?.id;

/** Walks the real walker from `from` to `to` in frame-sized steps. */
function walk(from: Vec2, to: Vec2): Vec2 {
  let at = from;
  for (let i = 0; i < 600; i++) {
    const next = stepInArea(CITY_AREA, at, to, 0.1);
    if (next[0] === at[0] && next[1] === at[1]) break;
    at = next;
  }
  return at;
}

test("every piece uses a registered Meshy model with a real size", () => {
  const ids = new Set<string>();
  for (const p of DECOR) {
    assert.ok(p.model in MESHY_PROPS, `${p.id}: ${p.model} is not registered`);
    assert.ok(!ids.has(p.id), `${p.id} is listed twice`);
    ids.add(p.id);
    assert.ok(sizeOf(p).every((n) => n > 0.1 && n < 20));
    assert.ok(p.reach.low > 0 && p.reach.high >= p.reach.low);
  }
});

test("onWall puts the back on the wall and turns the front outward", () => {
  const { position, yaw } = onWall([-310, 58], [-1, 0], 0.5, 4);
  assert.ok(Math.abs(position[0] - (-310 - 0.26)) < 1e-9);
  assert.equal(position[1], 4);
  assert.equal(position[2], 58);
  // three.js turns +z to (sin yaw, cos yaw)
  assert.ok(Math.abs(Math.sin(yaw) - -1) < 1e-9);
  assert.ok(Math.abs(Math.cos(yaw)) < 1e-9);
});

test("the market street's canopy and awning hang on their shops' fronts", () => {
  for (const [id, shop] of [
    ["carinderia-tagpi-canopy", "food-carinderia-lola-ising"],
    ["turo-turo-mango-awning", "food-kain-tayo-turo-turo"],
  ] as const) {
    const p = piece(id);
    const [, , depth] = sizeOf(p);
    // the back is on the wall: a step behind it is inside the shop, a step
    // in front of the piece's tip is street
    const x = p.position[0] + (depth / 2 + 0.01);
    assert.equal(buildingAt([x + 0.3, p.position[2]]), shop, `${id} wall`);
    assert.equal(buildingAt([x - depth - 0.3, p.position[2]]), undefined);
  }
});

test("overhead pieces keep head clearance and no solid footprint", () => {
  for (const id of WALL_HUNG) {
    const p = piece(id);
    assert.ok(
      p.position[1] >= HEAD_CLEARANCE,
      `${id} hangs at ${p.position[1]}`,
    );
    assert.deepEqual(p.blockers, []);
  }
});

test("the Turo-Turo's door is still reachable from the sidewalk under its awning", () => {
  // the door is at z 50.3 on the front plane x -310; walk in from the sidewalk's middle
  const end = walk([-313, 50.3], [-306, 50.3]);
  assert.ok(
    Math.hypot(end[0] - -306, end[1] - 50.3) < 0.2,
    `stopped at ${end}`,
  );
});

test("no solid sits under the wall-hung pieces", () => {
  for (const id of WALL_HUNG) {
    const p = piece(id);
    const [, , depth] = sizeOf(p);
    // the ground under the piece's middle, a body's width clear of the wall
    const under: Vec2 = [
      p.position[0] + Math.sin(p.yaw) * depth * 0.5,
      p.position[2] + Math.cos(p.yaw) * depth * 0.5,
    ];
    assert.equal(isBlocked(CITY_AREA, under), false, `${p.id} at ${under}`);
  }
});

// The night market's moon gate: the opening runs west from the cross
// street's sidewalk into the lane between the stall rows.
const GATE_ID = "night-market-moon-gate";

test("the moon gate leaves its opening and the lane around it walkable", () => {
  const gate = piece(GATE_ID);
  const [gx, , gz] = gate.position;
  // through the opening, on the axis and a hand to either side
  for (const dz of [0, 0.3, -0.3]) {
    const end = walk([314, gz + dz], [296, gz + dz]);
    assert.ok(Math.abs(end[0] - 296) < 0.2, `offset ${dz} stopped at ${end}`);
  }
  // round either pillar through the lane's open strips
  for (const z of [48.6, 57.4]) {
    const end = walk([314, z], [296, z]);
    assert.ok(Math.abs(end[0] - 296) < 0.2, `lane z ${z} stopped at ${end}`);
  }
  assert.ok(gx > 300 && gx < 311, "the gate stands inside the square");
});

test("the moon gate's pillars are solid and its opening is the model's", () => {
  const gate = piece(GATE_ID);
  const [gx, , gz] = gate.position;
  assert.equal(gate.blockers.length, 2);
  // layout.ts folds every piece's blockers into the walk rules
  assert.equal(
    DECOR_BLOCKERS.length,
    DECOR.reduce((n, p) => n + p.blockers.length, 0),
  );
  const [, , depth] = sizeOf(gate);
  // the pillar's inner edge: 0.70 m from the axis at scale 1 (the model's
  // narrowest opening, at its foot), and the body passes inside it
  const inner = 0.7 * gate.scale;
  for (const side of [1, -1]) {
    const edge = gz + side * inner;
    assert.equal(isBlocked(CITY_AREA, [gx, edge + side * 0.5]), true);
    assert.equal(isBlocked(CITY_AREA, [gx, gz + side * (inner - 0.4)]), false);
  }
  // the blockers stay within the pillars' depth and their shoulders' reach
  for (const polygon of gate.blockers)
    for (const [x, z] of polygon) {
      assert.ok(Math.abs(x - gx) <= depth / 2 + 1e-9, `x ${x}`);
      assert.ok(Math.abs(z - gz) <= 2.24 * gate.scale + 1e-9, `z ${z}`);
    }
});

test("the moon gate keeps clear of the market's stalls, poles and vendors", () => {
  const gate = piece(GATE_ID);
  for (const polygon of gate.blockers) {
    for (const stall of MARKET_BLOCKERS)
      for (const corner of stall)
        assert.equal(pointInPolygon(polygon, corner), false);
    for (const p of MARKET_PEOPLE)
      assert.equal(isBlockedBy(polygon, p.at), false, `a vendor at ${p.at}`);
  }
});

// Skyline A: the accents on the Arcade Square, the Glass Tower, the Museo and
// the Exchange Block. Roof pieces stand on their building's slab inside its
// footprint; facade pieces hang on the street face above the sign band.
const SLAB_DROP = 0.14;
/** The Glass Tower's mechanical crown (realFacade.ts) rises this far over its roof. */
const CROWN_BOX = 3.5;

const ROOF_PIECES: readonly (readonly [string, string])[] = [
  ["arcade-square-finial-1", "arcade-square"],
  ["arcade-square-finial-2", "arcade-square"],
  ["glass-tower-orrery-crown", "glass-tower"],
  ["glass-tower-comet-spire", "glass-tower"],
  ["exchange-block-twilight-ziggurat", "exchange-block"],
  ["museo-moon-glass-cupola", "museum"],
];
const FACADE_PIECES: readonly (readonly [string, string])[] = [
  ["arcade-square-celestial-bay", "arcade-square"],
  ["exchange-block-golden-hour-cornice", "exchange-block"],
];

const building = (id: string) => {
  const found = BUILDINGS.find((b) => b.id === id);
  assert.ok(found, `no building ${id}`);
  return found;
};

/** The four corners of `p`'s foot, turned by its yaw. */
function foot(p: (typeof DECOR)[number]): Vec2[] {
  const [w, , d] = sizeOf(p);
  const cos = Math.cos(p.yaw);
  const sin = Math.sin(p.yaw);
  return (
    [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ] as const
  ).map(([x, z]): Vec2 => [
    p.position[0] + x * cos + z * sin,
    p.position[2] - x * sin + z * cos,
  ]);
}

test("the skyline roof pieces stand inside their building, on its roof", () => {
  for (const [id, home] of ROOF_PIECES) {
    const p = piece(id);
    const b = building(home);
    // the Glass Tower's orrery stands on the crown's box, not the slab
    const lift = id === "glass-tower-orrery-crown" ? CROWN_BOX : 0;
    assert.ok(
      Math.abs(p.position[1] - (b.height + lift - SLAB_DROP)) < 1e-9,
      `${id} at ${p.position[1]}`,
    );
    for (const corner of foot(p))
      assert.ok(pointInPolygon(b.footprint, corner), `${id} at ${corner}`);
    assert.deepEqual(p.blockers, []);
    // a roof accent must show from down the avenue
    assert.ok(p.reach.high >= 250 && p.reach.low >= 100, `${id} reach`);
  }
});

test("the orrery crown stays on the Glass Tower's crown box and the spire on its slab", () => {
  const b = building("glass-tower");
  const xs = b.footprint.map(([x]) => x);
  const zs = b.footprint.map(([, z]) => z);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  // the crown box: the middle 60% each way (realFacade.ts)
  const box = {
    x0: x0 + (x1 - x0) * 0.2,
    x1: x1 - (x1 - x0) * 0.2,
    z0: z0 + (z1 - z0) * 0.2,
    z1: z1 - (z1 - z0) * 0.2,
  };
  for (const [x, z] of foot(piece("glass-tower-orrery-crown"))) {
    assert.ok(x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1);
  }
  for (const [x, z] of foot(piece("glass-tower-comet-spire")))
    assert.ok(x < box.x0 || z < box.z0, `the spire's foot ${x}, ${z}`);
});

test("the skyline facade pieces hang on their street face above head height", () => {
  for (const [id, home] of FACADE_PIECES) {
    const p = piece(id);
    const b = building(home);
    const [, height, depth] = sizeOf(p);
    assert.ok(p.position[1] >= 5, `${id} hangs at ${p.position[1]}`);
    assert.ok(p.position[1] + height < b.height, `${id} tops the roof`);
    assert.deepEqual(p.blockers, []);
    // the back is on the wall: a step behind it is the building, a step in
    // front of its tip is the sidewalk side
    const back = p.position[2] + (depth / 2 + 0.01);
    assert.ok(pointInPolygon(b.footprint, [p.position[0], back + 0.3]), id);
    assert.equal(buildingAt([p.position[0], back - depth - 0.3]), undefined);
  }
});

test("every skyline piece's front faces the street (-z)", () => {
  for (const [id] of [...ROOF_PIECES, ...FACADE_PIECES]) {
    const p = piece(id);
    assert.ok(Math.abs(Math.sin(p.yaw)) < 1e-9);
    assert.ok(Math.cos(p.yaw) < -0.999, `${id} faces ${p.yaw}`);
  }
});

test("the skyline pieces are all overhead: nothing of them is solid", () => {
  const skyline = new Set([...ROOF_PIECES, ...FACADE_PIECES].map(([id]) => id));
  const mine = DECOR.filter((p) => skyline.has(p.id));
  assert.equal(mine.length, skyline.size);
  assert.equal(
    mine.reduce((n, p) => n + p.blockers.length, 0),
    0,
  );
});

// The Museo's terrace sundial in the passage beside the museum.
const SUNDIAL_ID = "museo-terrace-sundial";

test("the sundial's dais is solid and matches the model's round base", () => {
  const sundial = piece(SUNDIAL_ID);
  const [sx, , sz] = sundial.position;
  assert.equal(sundial.blockers.length, 1);
  // the dais is the model's 2.5 m radius at the fitted scale
  const radius = 2.5 * sundial.scale;
  for (const [x, z] of sundial.blockers[0] ?? [])
    assert.ok(Math.abs(Math.hypot(x - sx, z - sz) - radius) < 1e-9);
  // a body is stopped at its edge and walks free a step outside it, and the
  // round dais leaves the corners of its bounding square open
  assert.equal(isBlocked(CITY_AREA, [sx, sz]), true);
  assert.equal(isBlocked(CITY_AREA, [sx + radius + 0.1, sz]), true);
  assert.equal(isBlocked(CITY_AREA, [sx + radius + 0.5, sz]), false);
  assert.equal(isBlocked(CITY_AREA, [sx - radius - 0.5, sz]), false);
  const corner = radius * Math.SQRT1_2 + 0.6;
  assert.equal(isBlocked(CITY_AREA, [sx + corner, sz + corner]), false);
});

test("the sundial stands in the open passage between the Museo and its neighbor", () => {
  const sundial = piece(SUNDIAL_ID);
  const [sx, , sz] = sundial.position;
  const half = 2.5 * sundial.scale;
  assert.equal(buildingAt([sx, sz]), undefined);
  for (const [x, z] of foot(sundial))
    assert.equal(buildingAt([x, z]), undefined);
  assert.ok(sx - half > -251 + 0.7 && sx + half < -243 - 0.7);
});

test("the passage is walkable ground, and the sundial's dais keeps a body off it", () => {
  const [sx, , sz] = piece(SUNDIAL_ID).position;
  assert.equal(
    CITY_AREA.surfaces.some((surface) => pointInPolygon(surface, [sx, sz])),
    true,
  );
  assert.equal(isBlocked(CITY_AREA, [sx, sz]), true);
  // and the sidewalk in front of the passage stays walkable end to end
  const end = walk([sx - 8, 9], [sx + 8, 9]);
  assert.ok(Math.abs(end[0] - (sx + 8)) < 0.2, `stopped at ${end}`);
});

// Little Manila plaza and performance nook (issue #1024): capiz luminaire
// and mango-leaf bandstand in the open avenue lot east of HALO-HALO.
const PLAZA_LUMINAIRE_ID = "little-manila-plaza-capiz-luminaire";
const PLAZA_BANDSTAND_ID = "little-manila-mango-leaf-bandstand";

test("the Little Manila plaza pieces are registered in their folder and inside Little Manila", () => {
  for (const id of [PLAZA_LUMINAIRE_ID, PLAZA_BANDSTAND_ID]) {
    const p = piece(id);
    assert.equal(MESHY_PROPS[p.model], "little-manila-plaza");
    assert.equal(
      neighborhoodAt([p.position[0], p.position[2]]),
      "little-manila",
    );
    assert.equal(buildingAt([p.position[0], p.position[2]]), undefined);
    for (const corner of foot(p)) {
      assert.equal(neighborhoodAt(corner), "little-manila", id);
      assert.equal(buildingAt(corner), undefined, `${id} corner ${corner}`);
    }
    assert.equal(p.reach.low, 60);
    assert.equal(p.reach.high, 140);
  }
});

test("the Little Manila plaza keeps clear of HALO-HALO, MUSEO, Glass Tower, infill-178 and food street decor", () => {
  const luminaire = piece(PLAZA_LUMINAIRE_ID);
  const bandstand = piece(PLAZA_BANDSTAND_ID);
  const halo = building("manila-6");
  const museo = building("museum");
  const tower = building("glass-tower");
  const infill = building("infill-178");
  for (const p of [luminaire, bandstand]) {
    for (const corner of foot(p)) {
      for (const b of [halo, museo, tower, infill])
        assert.equal(pointInPolygon(b.footprint, corner), false, b.id);
    }
    for (const d of DECOR.filter(
      (x) =>
        x.id === "carinderia-tagpi-canopy" || x.id === "turo-turo-mango-awning",
    )) {
      assert.ok(
        Math.hypot(
          p.position[0] - d.position[0],
          p.position[2] - d.position[2],
        ) > 90,
        `${p.id} near ${d.id}`,
      );
    }
  }
});

test("the capiz luminaire base and bandstand posts are solid while the nook center is open", () => {
  const luminaire = piece(PLAZA_LUMINAIRE_ID);
  const bandstand = piece(PLAZA_BANDSTAND_ID);
  const [lx, , lz] = luminaire.position;
  const [bx, , bz] = bandstand.position;
  assert.equal(luminaire.blockers.length, 1);
  assert.equal(isBlocked(CITY_AREA, [lx, lz]), true);
  assert.equal(isBlocked(CITY_AREA, [lx + 0.9, lz]), false);
  assert.equal(bandstand.blockers.length, 6);
  assert.equal(isBlocked(CITY_AREA, [bx, bz]), false);
  for (const post of bandstand.blockers) {
    const cx = post.reduce((s, p) => s + p[0], 0) / post.length;
    const cz = post.reduce((s, p) => s + p[1], 0) / post.length;
    assert.equal(isBlocked(CITY_AREA, [cx, cz]), true, `post ${cx}, ${cz}`);
  }
});

test("the plaza nook and gathering forecourt are walkable from the avenue sidewalk and back", () => {
  // Straight from avenue sidewalk into the bandstand center and back
  const into = walk([-204, 9], [-204, 29]);
  assert.ok(Math.hypot(into[0] - -204, into[1] - 29) < 0.2, `in: ${into}`);
  const back = walk([-204, 29], [-204, 9]);
  assert.ok(Math.hypot(back[0] - -204, back[1] - 9) < 0.2, `back: ${back}`);
  // From west sidewalk past the luminaire into the gathering forecourt
  const west = walk([-212, 9], [-204, 21]);
  assert.ok(Math.hypot(west[0] - -204, west[1] - 21) < 0.2, `west: ${west}`);
  // From east sidewalk into the plaza
  const east = walk([-196, 9], [-200, 24]);
  assert.ok(Math.hypot(east[0] - -200, east[1] - 24) < 0.2, `east: ${east}`);
});
