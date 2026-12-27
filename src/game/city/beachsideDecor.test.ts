// Beachside's Meshy decor: every conch shower and shell seat is solid for the
// player's body (the radius-aware check the walker uses), stands clear of the
// beach's other furniture and fixtures, sits where it is meant to (a shower by
// a beach access, a seat beside a deck bench), and leaves the walks from the
// sidewalk to the sand and along the deck open.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BODY_RADIUS, isBlocked } from "../world/area.ts";
import {
  createWalker,
  setTarget,
  SIM_STEP,
  stepWalker,
} from "../world/walker.ts";
import type { Vec2 } from "../world/walk.ts";
import {
  BEACH_ACCESS_XS,
  BENCH_ROW_XS,
  benchX,
  DECK,
  DECK_LANE_Z,
  SHOP_Z1,
  SEA_BENCH_Z,
} from "./boardwalk.ts";
import {
  BEACHSIDE_DECOR_BLOCKERS,
  SEAT_MODEL,
  SEATS,
  SHOWER_MODEL,
  SHOWERS,
} from "./beachsideDecor.ts";
import { FISHING_SPOTS } from "../minigames/fishing.ts";
import { FURNITURE } from "./dressing.ts";
import { BONFIRES, CITY_AREA, PIER, PROPS, VOLLEYBALL } from "./layout.ts";

/** Walks from `start` to `target` over the city's real walk rules; true if it gets there. */
function walks(start: Vec2, target: Vec2): boolean {
  const walker = createWalker({ position: start, yaw: 0 });
  setTarget(walker, CITY_AREA, target);
  for (let step = 0; step * SIM_STEP < 90 && walker.target; step++) {
    if (stepWalker(walker, CITY_AREA, null, SIM_STEP).portal) return false;
  }
  return Math.hypot(walker.pos[0] - target[0], walker.pos[1] - target[1]) < 0.3;
}

const PIECES = [
  ...SHOWERS.map((spot) => ({ spot, half: SHOWER_MODEL, what: "shower" })),
  ...SEATS.map((spot) => ({ spot, half: SEAT_MODEL, what: "seat" })),
];

test("every piece is solid at its base, with the body's radius", () => {
  assert.equal(BEACHSIDE_DECOR_BLOCKERS.length, PIECES.length);
  assert.ok(SHOWERS.length >= 6 && SEATS.length >= 6);
  for (const { spot, half, what } of PIECES) {
    const at = `${what} at (${spot.x}, ${spot.z})`;
    assert.equal(isBlocked(CITY_AREA, [spot.x, spot.z]), true, at);
    // a step off the base's face is still a body's width from it
    assert.equal(
      isBlocked(CITY_AREA, [spot.x + half.halfX + 0.05, spot.z]),
      true,
      at,
    );
    assert.equal(
      isBlocked(CITY_AREA, [spot.x, spot.z + half.halfZ + 0.05]),
      true,
      at,
    );
    const clear = BODY_RADIUS + 0.1;
    assert.equal(
      isBlocked(CITY_AREA, [spot.x + half.halfX + clear, spot.z]),
      false,
      at,
    );
    assert.equal(
      isBlocked(CITY_AREA, [spot.x - half.halfX - clear, spot.z]),
      false,
      at,
    );
    assert.equal(
      isBlocked(CITY_AREA, [spot.x, spot.z - half.halfZ - clear]),
      false,
      at,
    );
    assert.equal(
      isBlocked(CITY_AREA, [spot.x, spot.z + half.halfZ + clear]),
      false,
      at,
    );
  }
});

/** Half the width along x of the deck furniture a piece may stand beside. */
const FURNITURE_HALF: Readonly<Record<string, number>> = {
  boardbench: 0.9,
  trashcan: 0.4,
};

test("no piece stands over other beach furniture, another piece or a sand fixture", () => {
  for (const { spot, half, what } of PIECES) {
    const at = `${what} at (${spot.x}, ${spot.z})`;
    for (const f of FURNITURE) {
      // the rail runs along the deck's edge, a low rope clear of the bases
      if (f.kind === "rail") continue;
      // a body fits between the piece and the furniture
      const reach =
        half.halfX + (FURNITURE_HALF[f.kind] ?? 0.4) + 2 * BODY_RADIUS;
      const inX = Math.abs(f.x - spot.x) < reach;
      const inZ = Math.abs(f.z - spot.z) < half.halfZ + 0.6;
      assert.ok(!(inX && inZ), `${at} meets a ${f.kind}`);
    }
    for (const {
      position: [px, pz],
    } of PROPS) {
      // lamps and palms are 0.5 m posts: a body fits between them and a piece
      const apart =
        Math.abs(px - spot.x) > half.halfX + 0.25 + 2 * BODY_RADIUS ||
        Math.abs(pz - spot.z) > half.halfZ + 0.25 + 2 * BODY_RADIUS;
      assert.ok(apart, `${at} meets a post at (${px}, ${pz})`);
    }
    for (const other of PIECES) {
      if (other.spot === spot) continue;
      const apart =
        Math.abs(other.spot.x - spot.x) >
          half.halfX + other.half.halfX + 2 * BODY_RADIUS ||
        Math.abs(other.spot.z - spot.z) >
          half.halfZ + other.half.halfZ + 2 * BODY_RADIUS;
      assert.ok(apart, `${at} meets ${other.what} at ${other.spot.x}`);
    }
    assert.ok(Math.abs(spot.x - PIER.x) > 8, `${at} by the pier's approach`);
    for (const [bx, bz] of BONFIRES)
      assert.ok(Math.hypot(spot.x - bx, spot.z - bz) > 7, `${at} by a bonfire`);
    assert.ok(
      Math.abs(spot.x - VOLLEYBALL.x) > VOLLEYBALL.half + 4 ||
        Math.abs(spot.z - VOLLEYBALL.z) > VOLLEYBALL.depth + 4,
      `${at} by the volleyball court`,
    );
  }
});

test("a shower stands inside the west edge of a beach access, with the rail open there", () => {
  const rails = FURNITURE.filter((f) => f.kind === "rail" && f.z < DECK.z1);
  for (const spot of SHOWERS) {
    const gap = BEACH_ACCESS_XS.find((x) => spot.x > x - 4.5 && spot.x < x);
    assert.notEqual(gap, undefined, `shower at ${spot.x}`);
    // no rail post across the 9 m opening
    assert.equal(
      rails.some((r) => Math.abs(r.x - (gap ?? 0)) < 4.4),
      false,
    );
    assert.ok(spot.z < DECK.z1 - 0.2, "on the deck's side of the rail");
  }
});

test("a seat has a deck bench three meters east of it, in the same row", () => {
  for (const spot of SEATS) {
    const row = BENCH_ROW_XS.find(
      (r) => Math.abs(benchX(r) - 3 - spot.x) < 0.01,
    );
    assert.notEqual(row, undefined, `seat at ${spot.x}`);
    assert.ok(
      FURNITURE.some(
        (f) =>
          f.kind === "boardbench" &&
          Math.abs(f.x - (spot.x + 3)) < 0.01 &&
          Math.abs(f.z - spot.z) < 0.01 &&
          f.z === SEA_BENCH_Z,
      ),
      `bench beside the seat at ${spot.x}`,
    );
  }
});

test("a walker crosses the deck to the sand at every beach access", () => {
  for (const x of BEACH_ACCESS_XS)
    assert.ok(walks([x, SHOP_Z1 + 1.5], [x, DECK.z1 + 6]), `access at ${x}`);
});

test("a walker reaches the front of every piece from the deck's lane, and walks the lane past it", () => {
  for (const { spot, half, what } of PIECES) {
    const at = `${what} at ${spot.x}`;
    // the walker goes straight, so it rounds the piece in three legs
    const beside: Vec2 = [
      spot.x + half.halfX + BODY_RADIUS + 0.2,
      spot.z - half.halfZ - 1,
    ];
    const front: Vec2 = [spot.x, spot.z + half.halfZ + BODY_RADIUS + 0.15];
    assert.ok(walks([spot.x, DECK_LANE_Z], beside), `beside the ${at}`);
    const corner: Vec2 = [beside[0], front[1]];
    assert.ok(walks(beside, corner), `corner of the ${at}`);
    assert.ok(walks(corner, front), `front of the ${at}`);
    assert.ok(
      walks([spot.x - 3, DECK_LANE_Z], [spot.x + 3, DECK_LANE_Z]),
      `lane past the ${at}`,
    );
  }
});

test("the walk back from the pier's fishing spot runs straight south across the deck", () => {
  // The car approach leaves the spot along its own x (carRoute.ts), so a solid
  // in that lane would pin the player on the deck (the fishing and driving test).
  const [x, z] = FISHING_SPOTS.boardwalk.position;
  assert.ok(walks([x, z], [x, SHOP_Z1 - 10]));
});
