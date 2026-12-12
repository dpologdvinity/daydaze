// The walk-in placement registry (#665): transformed points and facing, a
// walk from the sidewalk into each pilot venue and back out, walls and
// glass that stop walkers and the camera, cars kept outside, and the low
// tier's budget at each pilot's sidewalk, doorway and inside.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clampToArea, isBlocked, stepInArea } from "../area.ts";
import { portalAt } from "../portals.ts";
import type { Vec2 } from "../walk.ts";
import { FOOD_ROOM_EXITS } from "../food/storefronts.ts";
import { lowTierCost } from "./budget.ts";
import { onRoad } from "./drive.ts";
import { BUILDINGS, CITY_AREA } from "./layout.ts";
import { VENUE_PLACES } from "./places.ts";
import {
  WALK_IN_DRAW_CALLS,
  WALK_INS,
  cameraClearance,
  cityDirection,
  cityPoint,
  interiorsToMount,
  localPoint,
  walkInFor,
  walkInVenueAt,
  type WalkIn,
} from "./walkIns.ts";

const PILOTS = [
  "filipino-joint",
  "boba-matcha",
  "ube-bakery",
  "kamayan-hall",
  "halo-halo-cafe",
  "ramen-shop",
  "sushi-bar",
];

const near = (a: Vec2, b: Vec2, eps = 1e-6) =>
  Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;

/** A point `out` meters out from the door's center (negative: inside). */
const outFrom = (w: WalkIn, out: number, along = 0): Vec2 => {
  const [nx, nz] = w.aperture.normal;
  return [
    w.aperture.center[0] + nx * out - nz * along,
    w.aperture.center[1] + nz * out + nx * along,
  ];
};

/** Walk toward goal in small steps, checking every step stays legal. */
function walk(from: Vec2, goal: Vec2, step = 0.15, n = 200): Vec2 {
  let pos = from;
  for (let i = 0; i < n; i++) {
    pos = stepInArea(CITY_AREA, pos, goal, step);
    assert.deepEqual(clampToArea(CITY_AREA, pos), pos, `${pos} off the floor`);
    assert.equal(isBlocked(CITY_AREA, pos), false, `${pos} in a wall`);
    assert.equal(portalAt(CITY_AREA, pos), null, `${pos} on a teleport`);
  }
  return pos;
}

test("exactly the seven pilot venues have placements, one per building", () => {
  assert.deepEqual(WALK_INS.map((w) => w.venue).sort(), [...PILOTS].sort());
  for (const w of WALK_INS) assert.equal(walkInFor(w.building), w);
});

test("the local entrance and facing meet the building's aperture on its facade", () => {
  for (const w of WALK_INS) {
    const { entrance, facing } = w.floor;
    const front = w.shell.bounds.z1;
    assert.ok(
      near(cityPoint(w.floor, [entrance[0], front]), w.aperture.center),
      w.venue,
    );
    assert.ok(near(cityDirection(w.floor, facing), w.aperture.normal), w.venue);
    // the aperture is on the building's street face, its door on the sidewalk
    const exit = FOOD_ROOM_EXITS.find((e) => e.room === w.venue);
    assert.ok(exit);
    assert.ok(Math.abs(exit.door[1] - w.aperture.center[1]) < 1e-6, w.venue);
    for (const p of [
      [1.5, -0.3],
      [-3.2, 4.4],
    ] satisfies Vec2[])
      assert.ok(near(localPoint(w.floor, cityPoint(w.floor, p)), p), w.venue);
  }
});

test("each shell, walls included, is its building's footprint", () => {
  for (const w of WALK_INS) {
    const b = BUILDINGS.find((o) => o.id === w.building);
    assert.ok(b, w.building);
    const box = (p: readonly Vec2[]) =>
      [
        Math.min(...p.map(([x]) => x)),
        Math.min(...p.map(([, z]) => z)),
        Math.max(...p.map(([x]) => x)),
        Math.max(...p.map(([, z]) => z)),
      ].map((v) => Math.round(v * 1000) / 1000);
    assert.deepEqual(box(w.footprint), box(b.footprint), w.venue);
    assert.ok(w.aperture.width > 2 * 0.35 + 0.6, "room to pass the jambs");
  }
});

test("a walker goes in from the sidewalk and back out of every pilot, with no teleport", () => {
  for (const w of WALK_INS) {
    const sidewalk = outFrom(w, 2.5);
    const inside = cityPoint(w.floor, [
      w.floor.entrance[0],
      w.floor.entrance[1] - 1.6,
    ]);
    assert.equal(walkInVenueAt(...sidewalk), null, w.venue);
    const there = walk(sidewalk, inside);
    assert.ok(near(there, inside), `${w.venue} reached ${there}`);
    assert.equal(walkInVenueAt(...there), w.venue);
    const back = walk(there, sidewalk);
    assert.ok(near(back, sidewalk), `${w.venue} back at ${back}`);
    // the threshold strip itself is still the street
    assert.equal(walkInVenueAt(...outFrom(w, 0.1)), null, w.venue);
  }
});

test("walls and glass stop walkers, even on one big step", () => {
  for (const w of WALK_INS) {
    const glass = w.shell.windows[0];
    const mid = (glass.x0 + glass.x1) / 2 - w.floor.entrance[0];
    // straight at the storefront glass: she stops on the sidewalk side
    const outside = outFrom(w, 2.5, mid);
    const stopped = walk(outside, outFrom(w, -2, mid), 0.15, 60);
    const facade = w.aperture.center[0];
    const [nx] = w.aperture.normal;
    assert.ok((stopped[0] - facade) * nx > 0.3, `${w.venue} through glass`);
    for (const step of [3, 12]) {
      const leap = stepInArea(CITY_AREA, outside, outFrom(w, -2, mid), step);
      assert.ok((leap[0] - facade) * nx > 0, `${w.venue} leapt the glass`);
    }
    // from inside, a long step toward the back wall stays inside
    const inside = cityPoint(w.floor, [0, w.floor.entrance[1] - 1.6]);
    const back = cityPoint(w.floor, [0, w.shell.bounds.z0 - 6]);
    const leap = stepInArea(CITY_AREA, inside, back, 12);
    const local = localPoint(w.floor, leap);
    assert.ok(local[1] > w.shell.bounds.z0, `${w.venue} leapt the back wall`);
  }
});

test("cars stay outside every shell", () => {
  for (const w of WALK_INS) {
    assert.equal(onRoad(outFrom(w, 0), 0.9), false, w.venue);
    assert.equal(onRoad(outFrom(w, -3), 0.9), false, w.venue);
  }
});

test("the camera's boom passes the open door but stops at glass and ceiling", () => {
  for (const w of WALK_INS) {
    const [ix, iz] = outFrom(w, -2);
    const [ox, oz] = outFrom(w, 5);
    assert.equal(cameraClearance(ix, 1.5, iz, ox, 1.5, oz), 1, w.venue);
    const glass = w.shell.windows[0];
    const mid = (glass.x0 + glass.x1) / 2 - w.floor.entrance[0];
    const [gx, gz] = outFrom(w, -2, mid);
    const [hx, hz] = outFrom(w, 5, mid);
    assert.ok(cameraClearance(gx, 1.5, gz, hx, 1.5, hz) < 0.35, w.venue);
    assert.ok(cameraClearance(ix, 1.5, iz, ix, 9, iz) < 0.4, w.venue);
  }
});

test("the low tier fits at each pilot's sidewalk, doorway and inside", () => {
  for (const w of WALK_INS)
    for (const out of [3, 0, -3]) {
      const cost = lowTierCost(outFrom(w, out));
      const drawCalls = cost.drawCalls + WALK_IN_DRAW_CALLS;
      assert.ok(
        drawCalls < 250 && cost.triangles < 300_000,
        JSON.stringify({
          venue: w.venue,
          out,
          drawCalls,
          tris: cost.triangles,
        }),
      );
    }
});

test("the map's directory still lists every walk-in, landing outside its door", () => {
  for (const w of WALK_INS) {
    const place = VENUE_PLACES.find((p) => p.room === w.venue);
    assert.ok(place, w.venue);
    assert.equal(walkInVenueAt(...place.spawn.position), null, w.venue);
  }
});

test("interiors mount nearest first within 60 m and let go past 70 m", () => {
  const ramen = WALK_INS.find((w) => w.venue === "ramen-shop");
  const sushi = WALK_INS.find((w) => w.venue === "sushi-bar");
  assert.ok(ramen && sushi);
  const at = (w: WalkIn, out: number) => outFrom(w, out);
  // on the sidewalk outside Steam Ladle: it first, its neighbor second
  assert.deepEqual(interiorsToMount(...at(ramen, 3), [], 1), ["ramen-shop"]);
  assert.deepEqual([...interiorsToMount(...at(ramen, 3), [], 2)].sort(), [
    "ramen-shop",
    "sushi-bar",
  ]);
  // inside counts as nearest, whatever the aperture's distance
  assert.deepEqual(interiorsToMount(...at(sushi, -4), [], 1), ["sushi-bar"]);
  // 65 m out: nothing new mounts, but a mounted room stays
  assert.deepEqual(interiorsToMount(...at(ramen, 65), [], 2), []);
  assert.deepEqual(interiorsToMount(...at(ramen, 65), ["ramen-shop"], 2), [
    "ramen-shop",
  ]);
  assert.deepEqual(interiorsToMount(...at(ramen, 75), ["ramen-shop"], 2), []);
  // a shorter reach (the low tier's) mounts only up close
  assert.deepEqual(interiorsToMount(...at(ramen, 30), [], 1, 25), []);
  assert.deepEqual(interiorsToMount(...at(ramen, 20), [], 1, 25), [
    "ramen-shop",
  ]);
});
