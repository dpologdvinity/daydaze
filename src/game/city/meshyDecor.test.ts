// The Meshy street decor (meshyDecor.ts): each piece hangs on the facade it is
// named for, clear of the heads of walkers and out of the sidewalk's way, and
// whatever is solid leaves every walking route open for the player's body.
import assert from "node:assert/strict";
import test from "node:test";
import { isBlocked, stepInArea } from "../area.ts";
import { MESHY_PROPS } from "../meshyModels.ts";
import { pointInPolygon, type Vec2 } from "../walk.ts";
import { BUILDINGS, CITY_AREA } from "./layout.ts";
import { MARKET_BLOCKERS, MARKET_PEOPLE } from "./nightMarket.ts";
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
    assert.ok(sizeOf(p).every((n) => n > 0.1 && n < 10));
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
