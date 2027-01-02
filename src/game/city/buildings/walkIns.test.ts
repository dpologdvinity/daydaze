// The walk-in placement registry (#665): transformed points and facing, a
// walk from the sidewalk into each pilot venue and back out, walls and
// glass that stop walkers and the camera, cars kept outside, and the low
// tier's budget at each pilot's sidewalk, doorway and inside.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clampToArea, isBlocked, stepInArea } from "../../area.ts";
import { portalAt } from "../../portals.ts";
import type { Vec2 } from "../../core/walk.ts";
import { FOOD_ROOM_EXITS } from "../../food/storefronts.ts";
import { lowTierCost } from "../budget.ts";
import { compactProxyIndices, type ProxyIndexRange } from "./walkInShells.ts";
import { onRoad } from "../traffic/drive.ts";
import { onSidewalk } from "../sidewalk.ts";
import { BUILDINGS, CITY_AREA } from "../layout.ts";
import { VENUE_PLACES } from "../places.ts";
import {
  CLUB_LOTS,
  INDOOR_SIGHTLINE_RANGE,
  WALK_INS,
  cameraClearance,
  cityDirection,
  cityPoint,
  inWalkInSightline,
  localPoint,
  peerVenueAt,
  pointOutFrom as outFrom,
  walkInArrival,
  walkInAt,
  walkInFor,
  venueFor,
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

/** The venues inside bigger buildings (#670). */
const CLUBS: readonly string[] = CLUB_LOTS.map((l) => l.venue);

const near = (a: Vec2, b: Vec2, eps = 1e-6) =>
  Math.abs(a[0] - b[0]) < eps && Math.abs(a[1] - b[1]) < eps;

/** How far p stands out of a walk-in's facade, along its normal. */
const outOf = (w: WalkIn, p: Vec2) =>
  (p[0] - w.aperture.center[0]) * w.aperture.normal[0] +
  (p[1] - w.aperture.center[1]) * w.aperture.normal[1];

/** A room-local x on the front wall away from the door: the middle of the
 * first window, or (a club, with none) 2 m past the door toward the
 * shell's middle. */
const besideDoor = (w: WalkIn) => {
  const glass = w.shell.windows[0];
  if (glass) return (glass.x0 + glass.x1) / 2;
  const x = w.floor.entrance[0];
  const toward = x > (w.shell.bounds.x0 + w.shell.bounds.x1) / 2 ? -1 : 1;
  return x + toward * (w.aperture.width / 2 + 2);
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

test("exactly the pilot food shops, the clubs and the shops have placements, one per building", () => {
  assert.deepEqual(
    WALK_INS.map((w) => w.venue).sort(),
    [...PILOTS, ...CLUBS].sort(),
  );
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
    // the aperture is on the building's street face, square to its door
    // marker on the sidewalk
    const marker =
      FOOD_ROOM_EXITS.find((e) => e.room === w.venue)?.door ??
      CLUB_LOTS.find((l) => l.venue === w.venue)?.door;
    assert.ok(marker, w.venue);
    const [nx, nz] = w.aperture.normal;
    const across =
      (marker[0] - w.aperture.center[0]) * nz -
      (marker[1] - w.aperture.center[1]) * nx;
    assert.ok(Math.abs(across) < 1e-6, w.venue);
    assert.ok(outOf(w, marker) > 0, `${w.venue} marker on the street side`);
    for (const p of [
      [1.5, -0.3],
      [-3.2, 4.4],
    ] satisfies Vec2[])
      assert.ok(near(localPoint(w.floor, cityPoint(w.floor, p)), p), w.venue);
  }
});

test("each shell, walls included, is its storefront's footprint or stands inside its building", () => {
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
    const [x0, z0, x1, z1] = box(w.footprint);
    const [bx0, bz0, bx1, bz1] = box(b.footprint);
    const lot = CLUB_LOTS.find((l) => l.venue === w.venue);
    if (!lot) assert.deepEqual([x0, z0, x1, z1], [bx0, bz0, bx1, bz1], w.venue);
    else {
      // the registry's copy of the lot is still the layout's
      assert.deepEqual(
        [lot.rect.x0, lot.rect.z0, lot.rect.x1, lot.rect.z1],
        [bx0, bz0, bx1, bz1],
        w.venue,
      );
      assert.ok(x0 >= bx0 && z0 >= bz0 && x1 <= bx1 && z1 <= bz1, w.venue);
    }
    assert.ok(w.aperture.width > 2 * 0.35 + 0.6, "room to pass the jambs");
  }
});

test("the boxing gym has a continuous paved route from Main Avenue", () => {
  const gym = walkInFor("boxing-gym");
  assert.ok(gym);
  const route: Vec2[] = [
    [167, -12.5],
    [167, -65],
    [156, -65],
    outFrom(gym, 2.5),
  ];
  for (let i = 1; i < route.length; i++) {
    const start = route[i - 1];
    const end = route[i];
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    for (let j = 0; j <= Math.ceil(length); j++) {
      const t = j / Math.ceil(length);
      assert.ok(
        onSidewalk(
          start[0] + (end[0] - start[0]) * t,
          start[1] + (end[1] - start[1]) * t,
        ),
      );
    }
    assert.ok(near(walk(start, end, 0.15, Math.ceil(length / 0.15) + 1), end));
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
    // straight at the storefront glass (or a club's blank front wall):
    // she stops on the sidewalk side
    const x = besideDoor(w);
    const z1 = w.shell.bounds.z1;
    const outside = cityPoint(w.floor, [x, z1 + 2.5]);
    const behind = cityPoint(w.floor, [x, z1 - 2]);
    const stopped = walk(outside, behind, 0.15, 60);
    assert.ok(outOf(w, stopped) > 0.3, `${w.venue} through the front`);
    for (const step of [3, 12]) {
      const leap = stepInArea(CITY_AREA, outside, behind, step);
      assert.ok(outOf(w, leap) > 0, `${w.venue} leapt the front`);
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
    const x = besideDoor(w);
    const [gx, gz] = cityPoint(w.floor, [x, w.shell.bounds.z1 - 2]);
    const [hx, hz] = cityPoint(w.floor, [x, w.shell.bounds.z1 + 5]);
    assert.ok(cameraClearance(gx, 1.5, gz, hx, 1.5, hz) < 0.35, w.venue);
    // straight up, the boom stops at the ceiling, whatever its height
    assert.ok(
      cameraClearance(ix, 1.5, iz, ix, 9, iz) < (w.shell.height - 1.5) / 7.5,
      w.venue,
    );
  }
});

test("the low tier fits at each pilot's sidewalk, doorway and inside", () => {
  // Tightened in #1629 after merging WalkInShells proxy meshes into one draw call.
  for (const w of WALK_INS)
    for (const out of [3, 0, -3]) {
      const cost = lowTierCost(outFrom(w, out));
      assert.ok(
        cost.drawCalls <= 317 && cost.triangles <= 710_000,
        JSON.stringify({
          venue: w.venue,
          out,
          drawCalls: cost.drawCalls,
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

test("venueFor keys the city by the walk-in she stands in and every other room by itself", () => {
  assert.equal(venueFor("city", "ramen-shop"), "ramen-shop");
  assert.equal(venueFor("city", null), "city");
  assert.equal(venueFor("karaoke", null), "karaoke");
  // a stale walk-in venue from a city visit never leaks into another room
  assert.equal(venueFor("karaoke", "ramen-shop"), "karaoke");
});

test("peerVenueAt derives city peer venues from accepted positions only", () => {
  const karaoke = WALK_INS.find((w) => w.venue === "karaoke");
  assert.ok(karaoke);
  const inside = outFrom(karaoke, -2);
  const outside = outFrom(karaoke, 2);
  assert.equal(peerVenueAt("city", null), null);
  assert.equal(peerVenueAt("city", undefined), null);
  assert.equal(peerVenueAt("city", { x: inside[0], z: inside[1] }), "karaoke");
  assert.equal(peerVenueAt("city", { x: outside[0], z: outside[1] }), "city");
  // standalone rooms ignore city walk-in coordinates
  assert.equal(peerVenueAt("plaza", { x: inside[0], z: inside[1] }), "plaza");
  assert.equal(peerVenueAt("karaoke", null), "karaoke");
});

test("a friend join lands inside each walk-in's doorway, facing in, and nowhere for other rooms", () => {
  for (const w of WALK_INS) {
    const at = walkInArrival("city", w.venue);
    assert.ok(at, w.venue);
    assert.equal(walkInVenueAt(...at.position), w.venue);
    // facing opposite the facade's outward normal, so she looks into the room
    const dot =
      Math.sin(at.yaw) * w.aperture.normal[0] +
      Math.cos(at.yaw) * w.aperture.normal[1];
    assert.ok(dot < -0.99, `${w.venue} faces ${dot}`);
  }
  assert.equal(walkInArrival("city", "amusement-park"), undefined);
  assert.equal(walkInArrival("city", "city"), undefined);
  // a friend in the standalone room that shares a walk-in's id gets no city spot
  assert.equal(walkInArrival("karaoke", "karaoke"), undefined);
});

test("walkInAt returns the placement only inside the shell and inWalkInSightline keeps only the front half-space in range", () => {
  for (const w of WALK_INS) {
    const inside = outFrom(w, -2);
    assert.equal(walkInAt(...inside), w, w.venue);
    assert.equal(walkInVenueAt(...inside), w.venue, w.venue);
    assert.equal(walkInAt(...outFrom(w, 0.5)), null, w.venue);
    assert.equal(walkInAt(...outFrom(w, 3)), null, w.venue);

    // straight out of the door up to the sightline range stays visible
    assert.equal(inWalkInSightline(w, ...outFrom(w, 0)), true, w.venue);
    assert.equal(
      inWalkInSightline(w, ...outFrom(w, INDOOR_SIGHTLINE_RANGE)),
      true,
      w.venue,
    );
    assert.equal(
      inWalkInSightline(w, ...outFrom(w, INDOOR_SIGHTLINE_RANGE + 0.1)),
      false,
      w.venue,
    );
    // behind the facade plane is always culled
    assert.equal(inWalkInSightline(w, ...outFrom(w, -0.1)), false, w.venue);
    // sideways along the facade plane respects the radius
    assert.equal(
      inWalkInSightline(w, ...outFrom(w, 0, INDOOR_SIGHTLINE_RANGE)),
      true,
      w.venue,
    );
    assert.equal(
      inWalkInSightline(w, ...outFrom(w, 0, INDOOR_SIGHTLINE_RANGE + 0.1)),
      false,
      w.venue,
    );
  }
});

test("compactProxyIndices hides mounted venues and restores them cleanly", () => {
  const full = new Uint16Array([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  const ranges: ProxyIndexRange[] = [
    { venue: "boba-matcha", start: 0, count: 3 },
    { venue: "ramen-shop", start: 3, count: 3 },
    { venue: "karaoke", start: 6, count: 3 },
  ];
  const out = new Uint16Array(full.length);

  assert.equal(compactProxyIndices(out, full, ranges, []), 9);
  assert.deepEqual([...out], [0, 1, 2, 3, 4, 5, 6, 7, 8]);

  const countOne = compactProxyIndices(out, full, ranges, ["ramen-shop"]);
  assert.equal(countOne, 6);
  assert.deepEqual([...out.subarray(0, countOne)], [0, 1, 2, 6, 7, 8]);

  const countTwo = compactProxyIndices(out, full, ranges, [
    "boba-matcha",
    "karaoke",
  ]);
  assert.equal(countTwo, 3);
  assert.deepEqual([...out.subarray(0, countTwo)], [3, 4, 5]);

  assert.equal(
    compactProxyIndices(out, full, ranges, [
      "boba-matcha",
      "ramen-shop",
      "karaoke",
    ]),
    0,
  );

  // unknown mounted id leaves all ranges intact
  const countUnknown = compactProxyIndices(out, full, ranges, ["pulse"]);
  assert.equal(countUnknown, 9);
  assert.deepEqual([...out], [0, 1, 2, 3, 4, 5, 6, 7, 8]);

  // Uint32Array support
  const full32 = new Uint32Array([70000, 70001, 70002, 70003, 70004, 70005]);
  const out32 = new Uint32Array(full32.length);
  const ranges32: ProxyIndexRange[] = [
    { venue: "boba-matcha", start: 0, count: 3 },
    { venue: "karaoke", start: 3, count: 3 },
  ];
  const count32 = compactProxyIndices(out32, full32, ranges32, ["boba-matcha"]);
  assert.equal(count32, 3);
  assert.deepEqual([...out32.subarray(0, count32)], [70003, 70004, 70005]);
});
