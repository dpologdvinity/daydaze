// Little Manila plaza and performance nook (Slice 2): verifies lot bounds,
// paving height, clear seating and greenery, sittable benches facing the
// nook, overhead festival strings, and radius-aware sidewalk walk routes.
import assert from "node:assert/strict";
import test from "node:test";
import { isBlocked, stepInArea } from "../../area.ts";
import { pointInPolygon, type Vec2 } from "../../core/walk.ts";
import { groundHeightAt, surfaceHeightAt } from "../buildings/ground.ts";
import { neighborhoodAt } from "../cells.ts";
import { CITY_ALL_SEATS } from "../citySeats.ts";
import { BUILDINGS, CITY_AREA, CITY_SURFACES } from "../layout.ts";
import { DECOR } from "../street/meshyDecor.ts";
import {
  LITTLE_MANILA_PLAZA,
  PLAZA_FURNITURE,
  PLAZA_LANTERNS,
  PLAZA_LUMINAIRE_AT,
  PLAZA_NOOK,
  PLAZA_POLES,
  PLAZA_REACH,
  PLAZA_STAGE_PROPS,
  PLAZA_STRINGS,
  PLAZA_Y,
  plazaDistance,
  plazaNear,
} from "./littleManilaPlaza.ts";

/** Walks the radius-aware city walker from `from` to `to` in frame-sized steps. */
function walk(from: Vec2, to: Vec2): Vec2 {
  let at = from;
  for (let i = 0; i < 600; i++) {
    const next = stepInArea(CITY_AREA, at, to, 0.1);
    if (next[0] === at[0] && next[1] === at[1]) break;
    at = next;
  }
  return at;
}

const insidePlaza = ([x, z]: Vec2, pad = 0): boolean =>
  x >= LITTLE_MANILA_PLAZA.x0 + pad &&
  x <= LITTLE_MANILA_PLAZA.x1 - pad &&
  z >= LITTLE_MANILA_PLAZA.z0 + pad &&
  z <= LITTLE_MANILA_PLAZA.z1 - pad;

test("the plaza square sits inside Little Manila, flush with the sidewalk, at PLAZA_Y", () => {
  const { x0, x1, z0, z1 } = LITTLE_MANILA_PLAZA;
  for (const corner of [
    [x0, z0],
    [x1, z0],
    [x1, z1],
    [x0, z1],
  ] satisfies Vec2[]) {
    assert.equal(neighborhoodAt(corner), "little-manila", `${corner}`);
    for (const b of BUILDINGS) {
      assert.equal(pointInPolygon(b.footprint, corner), false, b.id);
    }
  }
  // Meets the south avenue sidewalk (z = 11) with continuous 0.14 m height.
  assert.equal(z0, 11);
  assert.equal(groundHeightAt(PLAZA_NOOK.x, 10), PLAZA_Y);
  assert.equal(groundHeightAt(PLAZA_NOOK.x, 12), PLAZA_Y);
  assert.equal(groundHeightAt(PLAZA_NOOK.x, 21), PLAZA_Y);
  assert.equal(surfaceHeightAt(PLAZA_NOOK.x, PLAZA_NOOK.z), PLAZA_Y);
  assert.ok(
    CITY_SURFACES.some(
      (s) =>
        s.kind === "square" &&
        pointInPolygon(s.polygon, [PLAZA_NOOK.x, PLAZA_NOOK.z]),
    ),
  );
});

test("the capiz luminaire and mango-leaf bandstand rest flush on the plaza paving", () => {
  for (const id of [
    "little-manila-plaza-capiz-luminaire",
    "little-manila-mango-leaf-bandstand",
  ]) {
    const piece = DECOR.find((p) => p.id === id);
    assert.ok(piece, `missing ${id}`);
    assert.equal(piece.position[1], PLAZA_Y, `${id} y`);
  }
});

test("plaza seating and greenery stand inside the lot at PLAZA_Y, clear of decor and walls", () => {
  const luminaire = DECOR.find(
    (p) => p.id === "little-manila-plaza-capiz-luminaire",
  );
  const bandstand = DECOR.find(
    (p) => p.id === "little-manila-mango-leaf-bandstand",
  );
  assert.ok(luminaire && bandstand);

  for (const spot of PLAZA_FURNITURE) {
    assert.equal(spot.y, PLAZA_Y, `${spot.kind} y`);
    assert.ok(
      insidePlaza([spot.x, spot.z], 1),
      `${spot.kind} at ${spot.x}, ${spot.z} near edge`,
    );
    assert.ok(
      Math.hypot(
        spot.x - PLAZA_LUMINAIRE_AT[0],
        spot.z - PLAZA_LUMINAIRE_AT[1],
      ) > 2.2,
      `${spot.kind} crowds luminaire`,
    );
    assert.ok(
      Math.hypot(spot.x - PLAZA_NOOK.x, spot.z - PLAZA_NOOK.z) > 4.2,
      `${spot.kind} crowds bandstand`,
    );
    for (const b of BUILDINGS) {
      assert.equal(pointInPolygon(b.footprint, [spot.x, spot.z]), false, b.id);
    }
  }
  assert.equal(PLAZA_FURNITURE.filter((f) => f.kind === "bench").length, 3);
});

test("each plaza bench produces sittable seats facing the bandstand nook", () => {
  const benches = PLAZA_FURNITURE.filter((f) => f.kind === "bench");
  for (const bench of benches) {
    const matching = CITY_ALL_SEATS.filter(
      (s) =>
        s.room === "city" &&
        Math.hypot(s.at[0] - bench.x, s.at[1] - bench.z) < 0.75,
    );
    assert.equal(matching.length, 2, `bench at ${bench.x}, ${bench.z} seats`);
    for (const seat of matching) {
      // Dot product of seat forward vector with direction to bandstand center > 0.
      const fx = Math.sin(seat.yaw);
      const fz = Math.cos(seat.yaw);
      const tx = PLAZA_NOOK.x - seat.at[0];
      const tz = PLAZA_NOOK.z - seat.at[1];
      assert.ok(fx * tx + fz * tz > 0, `seat ${seat.id} faces away from nook`);
      assert.equal(isBlocked(CITY_AREA, seat.approach), false, seat.id);
    }
  }
});

test("festival string lights and poles stay inside the plaza and overhead", () => {
  assert.equal(PLAZA_POLES.length, 4);
  assert.equal(PLAZA_STRINGS.length, 4);
  assert.ok(PLAZA_LANTERNS.length >= 20);
  for (const pole of PLAZA_POLES) {
    assert.ok(insidePlaza(pole, 1), `pole ${pole}`);
    assert.equal(isBlocked(CITY_AREA, pole), true, `pole ${pole} solid`);
  }
  for (const l of PLAZA_LANTERNS) {
    assert.ok(insidePlaza([l.x, l.z]), `lantern ${l.x}, ${l.z}`);
    // Clear of walker head height even at maximum sag.
    assert.ok(l.y - PLAZA_Y >= 3.5, `lantern low at ${l.y}`);
  }
});

test("stage props stand neatly behind the open bandstand center", () => {
  assert.ok(PLAZA_STAGE_PROPS.length >= 2);
  for (const prop of PLAZA_STAGE_PROPS) {
    const dist = Math.hypot(
      prop.at[0] - PLAZA_NOOK.x,
      prop.at[1] - PLAZA_NOOK.z,
    );
    assert.ok(dist >= 1.0 && dist <= 2.0, `prop ${prop.kind} dist ${dist}`);
    assert.ok(prop.at[1] > PLAZA_NOOK.z, `${prop.kind} stays in rear half`);
  }
  assert.equal(isBlocked(CITY_AREA, [PLAZA_NOOK.x, PLAZA_NOOK.z]), false);
});

test("radius-aware walk routes connect every sidewalk side into the plaza, nook, benches, and back", () => {
  // Center sidewalk -> forecourt -> bandstand center -> back to sidewalk
  const into = walk([-204, 9], [PLAZA_NOOK.x, PLAZA_NOOK.z]);
  assert.ok(
    Math.hypot(into[0] - PLAZA_NOOK.x, into[1] - PLAZA_NOOK.z) < 0.2,
    `center in stopped at ${into}`,
  );
  const back = walk([PLAZA_NOOK.x, PLAZA_NOOK.z], [-204, 9]);
  assert.ok(
    Math.hypot(back[0] - -204, back[1] - 9) < 0.2,
    `center back stopped at ${back}`,
  );
  // West sidewalk around luminaire -> forecourt -> back
  const west = walk([-212, 9], [-204, 21]);
  assert.ok(Math.hypot(west[0] - -204, west[1] - 21) < 0.2, `west: ${west}`);
  const westBack = walk([-204, 21], [-212, 9]);
  assert.ok(
    Math.hypot(westBack[0] - -212, westBack[1] - 9) < 0.2,
    `westBack: ${westBack}`,
  );
  // East sidewalk -> forecourt -> back
  const east = walk([-196, 9], [-200, 24]);
  assert.ok(Math.hypot(east[0] - -200, east[1] - 24) < 0.2, `east: ${east}`);
  const eastBack = walk([-200, 24], [-196, 9]);
  assert.ok(
    Math.hypot(eastBack[0] - -196, eastBack[1] - 9) < 0.2,
    `eastBack: ${eastBack}`,
  );
});

test("plazaNear gates streaming by tier distance", () => {
  assert.equal(plazaNear(PLAZA_NOOK.x, PLAZA_NOOK.z, "low"), true);
  assert.equal(plazaDistance(PLAZA_NOOK.x, PLAZA_NOOK.z) < 10, true);
  assert.equal(plazaNear(0, 0, "low"), false);
  assert.equal(plazaNear(0, 0, "high"), false);
  assert.ok(PLAZA_REACH.low < PLAZA_REACH.high);
});
