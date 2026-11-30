// Route calculation for walking to a parked car: direct walk when clear,
// street waypoints when buildings or venue doors block the path.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_AREA, PIER } from "./layout.ts";
import { HOME_PARKING } from "./drive.ts";
import { carApproachRoute } from "./carRoute.ts";
import { stepWalker, type Walker } from "../walker.ts";
import { portalAt } from "../portals.ts";
import { stepTowards } from "../walk.ts";

test("close proximity returns empty route", () => {
  const route = carApproachRoute([14, 5.4], [14, 5.4]);
  assert.deepEqual(route, []);
});

test("direct unobstructed path in the square returns single destination target", () => {
  const start: [number, number] = [8, 12];
  const target = HOME_PARKING.at;
  const route = carApproachRoute(start, target);
  assert.deepEqual(route, [target]);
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

  const walker: Walker = {
    pos: [...start],
    yaw: 0,
    target: [...route[0]],
    leaving: false,
  };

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
