// Named city spots (?spot=<building-id>): in front of a door, or on the street
// side of a doorless building, back to it so the full camera frames it; unknown
// ids are null.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pointInPolygon, yawTowards, type Vec2 } from "../walk.ts";
import {
  BUILDINGS,
  CITY_SURFACES,
  PROPS,
  ROAD_NODES,
  type Building,
} from "./layout.ts";
import { FURNITURE, PARKED_CARS } from "./dressing.ts";
import { regulationPoles } from "./regulationPoles.ts";
import { onSidewalk } from "./sidewalk.ts";
import { POLES } from "./poles.ts";
import {
  crossings,
  lightSpots,
  signalSpot,
  streetPolePoints,
  streetSignCorners,
} from "./streetPoles.ts";
import {
  CAMERA_OVER_KERB,
  SPOT_CAR_GAP,
  SPOT_PROP_MIN,
  cameraFor,
  parkedClearance,
  spotFor,
} from "./spots.ts";

/** The heading straight away from `to`, within a hair. */
const facesAway = (yaw: number, from: readonly number[], to: Vec2) => {
  const towards = yawTowards([from[0] ?? 0, from[1] ?? 0], to);
  return Math.abs(Math.cos(yaw - towards) + 1) < 1e-9;
};

const centroid = (b: Building): [number, number] => [
  b.footprint.reduce((s, p) => s + p[0], 0) / b.footprint.length,
  b.footprint.reduce((s, p) => s + p[1], 0) / b.footprint.length,
];
const dist = (a: readonly number[], b: readonly number[]) =>
  Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0));
const inside = (b: Building, [x, z]: readonly number[]) => {
  const xs = b.footprint.map((p) => p[0]);
  const zs = b.footprint.map((p) => p[1]);
  return (
    (x ?? 0) > Math.min(...xs) &&
    (x ?? 0) < Math.max(...xs) &&
    (z ?? 0) > Math.min(...zs) &&
    (z ?? 0) < Math.max(...zs)
  );
};

test("a door spot stands outside the door's trigger, out from the building", () => {
  for (const b of BUILDINGS) {
    if (!b.door) continue;
    const spot = spotFor(b.id);
    assert.ok(spot, b.id);
    const door = b.door.position;
    assert.ok(dist(spot.position, door) > b.door.radius, b.id);
    // out from the building, not into it
    assert.ok(!inside(b, spot.position), b.id);
  }
});

test("a doorless building's spot is outside it, back to it", () => {
  const doorless = BUILDINGS.filter((b) => !b.door);
  assert.ok(doorless.length > 0);
  for (const b of doorless) {
    const spot = spotFor(b.id);
    assert.ok(spot, b.id);
    assert.ok(!inside(b, spot.position), b.id);
    assert.ok(facesAway(spot.yaw, spot.position, centroid(b)), b.id);
  }
});

test("an unknown building has no spot", () => {
  assert.equal(spotFor("nowhere"), null);
  assert.equal(spotFor(""), null);
});

test("spot and full camera have clearance from props, furniture and parked cars", () => {
  const pulse = spotFor("pulse");
  assert.ok(pulse);
  // Pulse's full camera must not be blocked by the parked taxi at [113, 5.2]
  const pulseCamX =
    pulse.position[0] + 0.6 * Math.cos(pulse.yaw) + 4.1 * Math.sin(pulse.yaw);
  const pulseCamZ =
    pulse.position[1] - 0.6 * Math.sin(pulse.yaw) + 4.1 * Math.cos(pulse.yaw);
  assert.ok(
    Math.hypot(pulseCamX - 113, pulseCamZ - 5.2) >= 1.8,
    `Pulse camera too close to taxi: ${Math.hypot(pulseCamX - 113, pulseCamZ - 5.2).toFixed(2)}m`,
  );

  const museum = spotFor("museum");
  assert.ok(museum);
  // Museum player spot must clear the mailbox at [-261, 9.9]
  assert.ok(
    Math.hypot(museum.position[0] - -261, museum.position[1] - 9.9) >= 1.5,
    `Museum spot too close to mailbox: ${Math.hypot(museum.position[0] - -261, museum.position[1] - 9.9).toFixed(2)}m`,
  );
});

test("no spot or full camera stands inside or against a parked car", () => {
  const tight: string[] = [];
  for (const b of BUILDINGS) {
    const spot = spotFor(b.id);
    if (!spot) continue;
    const [x, z] = spot.position;
    const cam: Vec2 = [
      x + 0.6 * Math.cos(spot.yaw) + 4.1 * Math.sin(spot.yaw),
      z - 0.6 * Math.sin(spot.yaw) + 4.1 * Math.cos(spot.yaw),
    ];
    // samples along the whole player-to-camera line
    const line = [0, 0.25, 0.5, 0.75, 1].map((k): Vec2 => [
      x + (cam[0] - x) * k,
      z + (cam[1] - z) * k,
    ]);
    for (const car of PARKED_CARS) {
      for (const p of line) {
        const gap = parkedClearance(car, p);
        if (gap < SPOT_CAR_GAP)
          tight.push(`${b.id}: ${gap.toFixed(2)} m from a ${car.body}`);
      }
    }
  }
  assert.deepEqual(tight, []);
});

const onRoad = (p: Vec2) =>
  CITY_SURFACES.some((s) => s.kind === "road" && pointInPolygon(s.polygon, p));

/** Meters from `p` to the segment a-b. */
function segmentGap(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len2 = dx * dx + dz * dz;
  const t = len2
    ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / len2))
    : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dz));
}

test("every building spot stands on a sidewalk and off the road", () => {
  const bad: string[] = [];
  for (const b of BUILDINGS) {
    const spot = spotFor(b.id);
    if (!spot) continue;
    if (!onSidewalk(spot.position[0], spot.position[1]))
      bad.push(`${b.id}: not on a sidewalk`);
    if (onRoad(spot.position)) bad.push(`${b.id}: in the road`);
  }
  assert.deepEqual(bad, []);
});

test("a door spot stands off the road and its camera is at most CAMERA_OVER_KERB over the kerb", () => {
  const bad: string[] = [];
  for (const b of BUILDINGS) {
    const spot = b.door && spotFor(b.id);
    if (!spot) continue;
    const cam = cameraFor(spot.position, spot.yaw);
    if (onRoad(spot.position)) bad.push(`${b.id}: player in the road`);
    // CAMERA_OVER_KERB back along the view line from a camera in the road
    const back: Vec2 = [
      cam[0] - CAMERA_OVER_KERB * Math.sin(spot.yaw),
      cam[1] - CAMERA_OVER_KERB * Math.cos(spot.yaw),
    ];
    if (onRoad(cam) && onRoad(back)) bad.push(`${b.id}: camera in the road`);
  }
  assert.deepEqual(bad, []);
});

test("a door spot faces square out of its facade, not at an angle", () => {
  const bad: string[] = [];
  for (const b of BUILDINGS) {
    const spot = b.door && spotFor(b.id);
    if (!b.door || !spot) continue;
    const xs = b.footprint.map((p) => p[0]);
    const zs = b.footprint.map((p) => p[1]);
    const [dx, dz] = b.door.position;
    // the nearest face of the building's box, and its outward normal
    const faces: readonly (readonly [number, Vec2])[] = [
      [Math.abs(dx - Math.min(...xs)), [-1, 0]],
      [Math.abs(dx - Math.max(...xs)), [1, 0]],
      [Math.abs(dz - Math.min(...zs)), [0, -1]],
      [Math.abs(dz - Math.max(...zs)), [0, 1]],
    ];
    const [, n] = faces.reduce((a, c) => (c[0] < a[0] ? c : a));
    if (
      Math.abs(Math.sin(spot.yaw) * n[0] + Math.cos(spot.yaw) * n[1] - 1) > 1e-6
    )
      bad.push(b.id);
  }
  assert.deepEqual(bad, []);
});

/** Where the view ray from `cam` through the player reaches the door's wall. */
function behindThe(door: Vec2, pos: Vec2, cam: Vec2): Vec2 {
  const reach =
    Math.max(Math.hypot(pos[0] - door[0], pos[1] - door[1]), 3) + 0.5;
  const len = Math.hypot(pos[0] - cam[0], pos[1] - cam[1]) || 1;
  return [
    pos[0] + ((pos[0] - cam[0]) / len) * reach,
    pos[1] + ((pos[1] - cam[1]) / len) * reach,
  ];
}

/** Doors with a bench, mailbox or tree right in front of them: no spot can
 * see the door clear (#934). */
const KNOWN_BLOCKED = new Set([
  "arts-2",
  "arts-11",
  "food-drive-in-skate-diner",
  // a street pole stands 0.4 m from the door itself (#1044)
  "food-bistro-rue",
]);

test("no pole, tree or lamp stands between a door spot's camera and its door", () => {
  const things: Vec2[] = [
    ...PROPS.map((p): Vec2 => [p.position[0], p.position[1]]),
    ...FURNITURE.map((f): Vec2 => [f.x, f.z]),
    ...regulationPoles().map((p): Vec2 => [p.x, p.z]),
    // each rendered pole category named here, not through the aggregate
    ...streetSignCorners().map((c): Vec2 => [c.x, c.z]),
    ...lightSpots().map((l): Vec2 => [l.x, l.z]),
    ...POLES.map((p): Vec2 => [p.x, p.z]),
    ...crossings().map((c): Vec2 => {
      const nw = signalSpot(c.corners[1] ?? { x: c.x, y: 0, z: c.z, yaw: 0 });
      return [nw.x, nw.z];
    }),
  ];
  const bad: string[] = [];
  for (const b of BUILDINGS) {
    const spot = b.door && spotFor(b.id);
    if (!b.door || !spot || KNOWN_BLOCKED.has(b.id)) continue;
    const cam = cameraFor(spot.position, spot.yaw);
    for (const t of things)
      if (
        segmentGap(t, cam, b.door.position) < SPOT_PROP_MIN ||
        // the view ray on to the wall behind her: a pole there crosses her on screen
        segmentGap(t, cam, behindThe(b.door.position, spot.position, cam)) <
          SPOT_PROP_MIN
      ) {
        bad.push(`${b.id}: ${t}`);
        break;
      }
  }
  assert.deepEqual(bad, []);
});

test("streetPolePoints lists every rendered pole category", () => {
  const all = new Set(streetPolePoints().map((p) => p.join(",")));
  for (const p of POLES) assert.ok(all.has(`${p.x},${p.z}`), "utility pole");
  for (const l of lightSpots()) assert.ok(all.has(`${l.x},${l.z}`), "light");
  for (const c of streetSignCorners())
    assert.ok(all.has(`${c.x},${c.z}`), "street-name pole");
  // nodes where only one road meets carry no street-name pole
  assert.ok(streetSignCorners().length < ROAD_NODES.length);
});
