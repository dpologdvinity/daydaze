// Skyline B's Meshy decor (meshyDecor.ts): the Vesper Hotel's canopy and roof
// planters, City Trust's grille and the Skydeck's roof pavilion. Nothing here is
// solid, so these tests prove that: the street pieces hang above a walker's
// head and out over the sidewalk, and the roof pieces stand on their building's
// roof inside its footprint, clear of the roof units realFacade.ts puts there.
import assert from "node:assert/strict";
import test from "node:test";
import { isBlocked } from "../area.ts";
import { MESHY_PROPS } from "../meshyModels.ts";
import { pointInPolygon, type Vec2 } from "../walk.ts";
import { roofSpots } from "../../client/city/realFacade.ts";
import { BUILDINGS, CITY_AREA } from "./layout.ts";
import { DECOR, DECOR_BLOCKERS, sizeOf } from "./meshyDecor.ts";

/** Taller than the doll and her hair, so an overhead piece never meets a head. */
const HEAD_CLEARANCE = 2;
/** The roof slab sits this far under a building's height (realFacade.ts). */
const SLAB_DROP = 0.14;
/** A tower's mechanical crown rises this far over its roof (realFacade.ts). */
const CROWN_BOX = 3.5;
/** A tower's ground floor is this tall (realFacade.ts `groundHeight`). */
const GROUND_FLOOR = 5.5;

const FACADE: readonly (readonly [string, string])[] = [
  ["vesper-hotel-copper-leaf-canopy", "vesper-hotel"],
  ["city-trust-starwell-grille", "city-trust"],
];
const ROOF: readonly (readonly [string, string])[] = [
  ["vesper-hotel-catalpa-planter-1", "vesper-hotel"],
  ["vesper-hotel-catalpa-planter-2", "vesper-hotel"],
  ["skydeck-meteor-roof-pavilion", "skydeck"],
  ["skydeck-celestial-roof-stone", "skydeck"],
];

const piece = (id: string) => {
  const found = DECOR.find((p) => p.id === id);
  assert.ok(found, `no piece ${id}`);
  return found;
};
const building = (id: string) => {
  const found = BUILDINGS.find((b) => b.id === id);
  assert.ok(found, `no building ${id}`);
  return found;
};

/** The four corners of `p`'s foot on the ground plane, turned by its yaw. */
function foot(p: (typeof DECOR)[number]): Vec2[] {
  const [w, , d] = sizeOf(p);
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  // three.js turns local (x, z) to (x cos + z sin, -x sin + z cos)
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

test("every Skyline B model is registered in its venue's folder", () => {
  for (const [id, folder] of [
    ["copper-leaf-canopy", "vesper-hotel"],
    ["catalpa-roof-planter", "vesper-hotel"],
    ["starwell-grille", "city-trust"],
    ["meteor-roof-pavilion", "skydeck"],
    ["celestial-roof-stone-blockout", "skydeck"],
  ] as const)
    assert.equal(MESHY_PROPS[id], folder);
});

test("the facade pieces hang on their street faces over a walker's head", () => {
  for (const [id, venue] of FACADE) {
    const p = piece(id);
    const b = building(venue);
    const [, height, depth] = sizeOf(p);
    assert.ok(p.position[1] >= HEAD_CLEARANCE, `${id} at ${p.position[1]}`);
    assert.ok(p.position[1] + height < b.height, `${id} reaches the roof`);
    assert.deepEqual(p.blockers, []);
    // the back is on the wall (a step behind is inside the building) and the
    // piece's tip is out over the street
    const [nx, nz] = [Math.sin(p.yaw), Math.cos(p.yaw)];
    const behind: Vec2 = [
      p.position[0] - nx * (depth / 2 + 0.3),
      p.position[2] - nz * (depth / 2 + 0.3),
    ];
    const ahead: Vec2 = [
      p.position[0] + nx * (depth / 2 + 0.3),
      p.position[2] + nz * (depth / 2 + 0.3),
    ];
    assert.equal(pointInPolygon(b.footprint, behind), true, `${id} wall`);
    assert.equal(pointInPolygon(b.footprint, ahead), false, `${id} street`);
  }
});

test("the canopy hangs in the street's open air and the grille clears the door's strobe", () => {
  const canopy = piece("vesper-hotel-copper-leaf-canopy");
  const [, , depth] = sizeOf(canopy);
  // out over the sidewalk, a body's width past its tip, nothing is solid
  const under: Vec2 = [
    canopy.position[0] + Math.sin(canopy.yaw) * depth * 0.5,
    canopy.position[2] + Math.cos(canopy.yaw) * depth * 0.5,
  ];
  assert.equal(isBlocked(CITY_AREA, under), false);
  // the heist's strobe sits at 4.2 m over City Trust's door (Heist.tsx), 0.35 m tall
  const grille = piece("city-trust-starwell-grille");
  assert.ok(grille.position[1] >= 4.2 + 0.35);
  assert.ok(grille.position[1] >= GROUND_FLOOR);
  const door = -165;
  assert.ok(Math.abs(grille.position[0] - door) < 0.01, "centered on the door");
});

test("the roof pieces stand on their roof, whole foot inside the footprint", () => {
  for (const [id, venue] of ROOF) {
    const p = piece(id);
    const b = building(venue);
    assert.deepEqual(p.blockers, []);
    for (const corner of foot(p))
      assert.equal(pointInPolygon(b.footprint, corner), true, `${id}`);
    // a planter stands on the slab; the Skydeck's pieces on top of the crown
    const base = b.height - SLAB_DROP;
    const expected = venue === "skydeck" ? base + CROWN_BOX : base;
    assert.ok(
      Math.abs(p.position[1] - expected) < 1e-9,
      `${id} at ${p.position[1]}`,
    );
  }
});

test("the Skydeck's pieces stand within the crown's top and the planters clear it", () => {
  const deck = building("skydeck");
  const xs = deck.footprint.map(([x]) => x);
  const zs = deck.footprint.map(([, z]) => z);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  // the crown box: the middle 60% of the roof (realFacade.ts)
  const crown = [
    [x0 + (x1 - x0) * 0.2, z0 + (z1 - z0) * 0.2],
    [x1 - (x1 - x0) * 0.2, z0 + (z1 - z0) * 0.2],
    [x1 - (x1 - x0) * 0.2, z1 - (z1 - z0) * 0.2],
    [x0 + (x1 - x0) * 0.2, z1 - (z1 - z0) * 0.2],
  ] as const satisfies readonly Vec2[];
  for (const id of [
    "skydeck-meteor-roof-pavilion",
    "skydeck-celestial-roof-stone",
  ])
    for (const corner of foot(piece(id)))
      assert.equal(pointInPolygon(crown, corner), true, `${id} at ${corner}`);
  const hotel = building("vesper-hotel");
  const hz = hotel.footprint.map(([, z]) => z);
  const hz0 = Math.min(...hz);
  const front = hz0 + (Math.max(...hz) - hz0) * 0.2;
  for (const id of [
    "vesper-hotel-catalpa-planter-1",
    "vesper-hotel-catalpa-planter-2",
  ])
    for (const [, z] of foot(piece(id))) {
      assert.ok(z > hz0 + 0.5 && z < front, `${id} z ${z}`);
    }
});

test("the pavilion and the obsidian bloom do not overlap", () => {
  const stone = foot(piece("skydeck-celestial-roof-stone"));
  const pavilion = foot(piece("skydeck-meteor-roof-pavilion"));
  for (const corner of stone)
    assert.equal(pointInPolygon(pavilion, corner), false);
});

test("no roof piece is near a roof unit", () => {
  const { hvac, dishes } = roofSpots();
  for (const [id] of ROOF) {
    const [x, , z] = piece(id).position;
    for (const unit of [...hvac, ...dishes]) {
      const gap = Math.hypot(unit.x - x, unit.z - z);
      assert.ok(
        gap > 4,
        `${id} is ${gap} m from a unit at ${unit.x}, ${unit.z}`,
      );
    }
  }
});

test("Skyline B adds no solids and is drawn from down the avenue", () => {
  assert.equal(
    DECOR_BLOCKERS.length,
    DECOR.reduce((n, p) => n + p.blockers.length, 0),
  );
  for (const [id] of ROOF) {
    const p = piece(id);
    assert.ok(p.reach.low >= 100 && p.reach.high >= 250);
  }
  for (const [id] of FACADE) assert.ok(piece(id).reach.low >= 60);
});
