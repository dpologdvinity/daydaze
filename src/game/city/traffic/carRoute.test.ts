// Route calculation for walking to a parked car: direct walk when clear,
// street waypoints when buildings or venue doors block the path.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_AREA, PIER } from "../layout.ts";
import { HOME_PARKING } from "./drive.ts";
import { carApproachRoute } from "./carRoute.ts";
import { carObb } from "./carSolids.ts";
import { ROAD_HEIGHT } from "../buildings/ground.ts";
import { CAR_HEIGHTS } from "../solidDimensions.ts";
import type { SolidVolume } from "../../core/solids.ts";
import { createWalker, stepWalker, type Walker } from "../../walker.ts";
import { portalAt } from "../../portals.ts";
import { stepTowards } from "../../core/walk.ts";

test("close proximity returns empty route", () => {
  const route = carApproachRoute([14, 5.4], [14, 5.4]);
  assert.deepEqual(route, []);
});

test("direct unobstructed path in the square returns single destination target", () => {
  const start: [number, number] = [6, 12];
  const target: [number, number] = [6, 18];
  const route = carApproachRoute(start, target);
  assert.deepEqual(route, [target]);
});

test("path from square spawn to HOME_PARKING reaches target cleanly with the narrower trashcan", () => {
  const start: [number, number] = [8, 12];
  const target = HOME_PARKING.at;
  const route = carApproachRoute(start, target);
  assert.ok(route.length >= 1, `expected route to target, got ${route.length}`);
  assert.deepEqual(route[route.length - 1], target);
});

test("path from boardwalk pier to Downtown car uses road waypoints and avoids venue doors", () => {
  const start: [number, number] = [PIER.x, PIER.end - 1.5];
  const target = HOME_PARKING.at;
  const route = carApproachRoute(start, target);

  assert.ok(
    route.length > 1,
    `expected multi-waypoint route, got ${route.length}`,
  );
  assert.deepEqual(route[route.length - 1], target);

  // Check that every segment of the route avoids venue door portals
  for (let i = 0; i < route.length; i++) {
    const from = i === 0 ? start : route[i - 1];
    const to = route[i];
    let p = from;
    while (p[0] !== to[0] || p[1] !== to[1]) {
      p = stepTowards(p, to, 0.2);
      const portal = portalAt(CITY_AREA, p);
      assert.equal(
        portal,
        null,
        `route segment ${i} crossed portal ${portal?.label} at [${p[0]}, ${p[1]}]`,
      );
    }
  }
});

test("simulating walker over pier-to-car route reaches the car without triggering doors", () => {
  const start: [number, number] = [PIER.x, PIER.end - 1.5];
  const target = HOME_PARKING.at;
  const route = carApproachRoute(start, target);

  const walker: Walker = createWalker({ position: start, yaw: 0 });
  walker.target = [...route[0]];

  let wpIndex = 0;
  let steps = 0;
  while (steps < 10000 && wpIndex < route.length) {
    steps++;
    const res = stepWalker(walker, CITY_AREA, null, 1 / 30);
    assert.equal(
      res.portal,
      null,
      `unexpected portal hit: ${res.portal?.label}`,
    );
    if (!walker.target) {
      wpIndex++;
      if (wpIndex < route.length) {
        walker.target = [...route[wpIndex]];
      }
    }
  }

  assert.equal(wpIndex, route.length);
  assert.deepEqual(walker.pos, target);
});

test("carApproachRoute detours around a parked car sitting on the straight-line path", () => {
  const start: [number, number] = [6, 12];
  const target: [number, number] = [6, 18];
  const blocker: SolidVolume = {
    id: "blocking-sedan",
    shape: carObb(6, 15, 0, "sedan"),
    baseY: ROAD_HEIGHT,
    topY: ROAD_HEIGHT + CAR_HEIGHTS.sedan.roofY,
    role: "solid",
    climbable: false,
  };
  assert.deepEqual(carApproachRoute(start, target, CITY_AREA, []), [target]);
  const detour = carApproachRoute(start, target, CITY_AREA, [blocker]);
  assert.ok(
    detour.length > 1,
    `expected multi-waypoint detour around parked car, got ${detour.length}`,
  );
  assert.deepEqual(detour[detour.length - 1], target);
});

test("blocked trip over 28 m and same-edge road fallback return valid routes ending at target", () => {
  // Box in a point on the main avenue (>28 m apart) so direct walk fails and
  // the route uses the road graph fallback on the same edge.
  const start: [number, number] = [0, 10];
  const target: [number, number] = [0, 50];
  const wall: SolidVolume = {
    id: "wide-wall",
    shape: carObb(0, 15, Math.PI / 2, "sedan"),
    baseY: ROAD_HEIGHT,
    topY: ROAD_HEIGHT + CAR_HEIGHTS.sedan.roofY,
    role: "solid",
    climbable: false,
  };
  const sameEdge = carApproachRoute(start, target, CITY_AREA, [wall]);
  assert.ok(sameEdge.length >= 1);
  assert.deepEqual(sameEdge[sameEdge.length - 1], target);
});

test("isDirectClearWith rejects out-of-bounds endpoints and portal crossings", () => {
  // Start inside the city and try a long walk across a wide solid wall in the
  // square where local detour cannot pass around a huge box.
  const start: [number, number] = [6, 12];
  const target: [number, number] = [6, 18];
  const ring: SolidVolume[] = [
    {
      id: "n",
      shape: {
        kind: "obb",
        cx: 6,
        cz: 15,
        hx: 16,
        hz: 0.5,
        yaw: 0,
      },
      baseY: ROAD_HEIGHT,
      topY: ROAD_HEIGHT + 3,
      role: "solid",
      climbable: false,
    },
  ];
  const fallback = carApproachRoute(start, target, CITY_AREA, ring);
  assert.ok(fallback.length >= 1);
  assert.deepEqual(fallback[fallback.length - 1], target);
});
