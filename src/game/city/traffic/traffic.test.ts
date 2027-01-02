// City traffic: lights never both go green, cars stay on asphalt and keep their
// distance, jeepneys look and start right, and traffic keeps moving.
import { test } from "node:test";
import assert from "node:assert/strict";
import { neighborhoodAt } from "../cells.ts";
import { CITY_SURFACES } from "../layout.ts";
import {
  EDGES,
  JEEPNEY_COLORS,
  SIGNAL_PHASES,
  VEHICLE_LENGTH,
  cabAtCurb,
  cabToward,
  carPose,
  createTraffic,
  haltCar,
  signalAt,
  signalledJunctions,
  stepTraffic,
  syncClock,
  type Traffic,
  type TrafficCar,
} from "./traffic.ts";
import { pointInPolygon } from "../../core/walk.ts";

const DT = 1 / 50;
const run = (
  t: Traffic,
  seconds: number,
  player: [number, number] | null = null,
) => {
  for (let i = 0; i < seconds / DT; i++) stepTraffic(t, DT, player);
};
const pose = { x: 0, z: 0, yaw: 0 };

test("the avenue and the cross streets never both have green", () => {
  const cycle = SIGNAL_PHASES.reduce((a, b) => a + b, 0);
  let sawEw = false;
  let sawNs = false;
  for (let t = 0; t < cycle * 2; t += 0.25) {
    const ew = signalAt(t, "ew");
    const ns = signalAt(t, "ns");
    assert.ok(ew === "red" || ns === "red", `both lit at ${t}s`);
    sawEw ||= ew === "green";
    sawNs ||= ns === "green";
  }
  assert.ok(sawEw && sawNs);
});

test("two clients run a different number of ticks and still show the same lights", () => {
  const a = createTraffic(8, 11);
  const b = createTraffic(8, 11);
  // a has run a while, b dropped frames: their own clocks have drifted apart
  run(a, 30);
  run(b, 7.3);
  // just before the avenue's green ends: one extra tick would flip the light
  const cycle = SIGNAL_PHASES.reduce((x, y) => x + y, 0);
  const wall =
    1_763_500_000 - (1_763_500_000 % cycle) + SIGNAL_PHASES[0] - 0.01;
  // the client's frame: pin the clock before every tick, so the lights a
  // tick reads (lightRoom) never depend on how many ticks the frame ran
  const lastTickTime = (t: Traffic, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      syncClock(t, wall);
      stepTraffic(t, DT, null);
    }
    return t.time;
  };
  const ta = lastTickTime(a, 1);
  const tb = lastTickTime(b, 7);
  assert.equal(ta, tb);
  for (const axis of ["ew", "ns"] as const)
    assert.equal(signalAt(ta, axis), signalAt(tb, axis));
});

test("cars stay on the asphalt while they drive for two minutes", () => {
  const roads = CITY_SURFACES.filter((s) => s.kind === "road");
  const t = createTraffic(20, 3);
  for (let step = 0; step < 120 / DT; step++) {
    stepTraffic(t, DT, null);
    if (step % 25) continue;
    for (const car of t.cars) {
      carPose(car, pose);
      assert.ok(
        roads.some((r) => pointInPolygon(r.polygon, [pose.x, pose.z])),
        `car ${car.id} left the road at ${pose.x.toFixed(1)}, ${pose.z.toFixed(1)}`,
      );
    }
  }
});

test("cars and jeepneys on one lane keep their distance", () => {
  const t = createTraffic(40, 5);
  assert.ok(t.cars.some((c) => c.kind === "jeepney"));
  for (let step = 0; step < 90 / DT; step++) {
    stepTraffic(t, DT, null);
    if (step % 50) continue;
    for (const a of t.cars)
      for (const b of t.cars) {
        if (a === b || a.lane.edge !== b.lane.edge || a.lane.way !== b.lane.way)
          continue;
        // bumper to bumper, with each vehicle's own length
        const clear =
          Math.abs(a.s - b.s) -
          (VEHICLE_LENGTH[a.kind] + VEHICLE_LENGTH[b.kind]) / 2;
        assert.ok(clear > 0, `${a.kind} ${a.id} and ${b.kind} ${b.id} overlap`);
      }
  }
});

test("jeepneys are longer, brightly painted, and start in Little Manila", () => {
  assert.ok(VEHICLE_LENGTH.jeepney > VEHICLE_LENGTH.car + 1);
  // the low tier's traffic still has a few
  const t = createTraffic(12, 11);
  assert.deepEqual(
    t.cars.map((c) => c.kind),
    createTraffic(12, 11).cars.map((c) => c.kind),
  );
  const jeepneys = t.cars.filter((c) => c.kind === "jeepney");
  assert.ok(jeepneys.length >= 1 && jeepneys.length <= 6);
  for (const c of jeepneys) {
    const { from, to } = EDGES[c.lane.edge];
    const mid: [number, number] = [
      (from[0] + to[0]) / 2,
      (from[1] + to[1]) / 2,
    ];
    assert.equal(neighborhoodAt(mid), "little-manila");
    assert.ok(JEEPNEY_COLORS.some((color) => color === c.color));
  }
});

test("traffic keeps moving: every car gets somewhere", () => {
  const t = createTraffic(16, 7);
  const start = t.cars.map(
    (c) => `${c.lane.edge}:${c.lane.way}:${c.s.toFixed(1)}`,
  );
  run(t, 60);
  const moved = t.cars.filter(
    (c, i) => `${c.lane.edge}:${c.lane.way}:${c.s.toFixed(1)}` !== start[i],
  );
  assert.equal(moved.length, t.cars.length);
});

test("a car stops for the player standing in its lane", () => {
  const t = createTraffic(1, 1);
  const car = t.cars[0];
  car.s = 40;
  carPose(car, pose);
  // stand 10 m ahead of the car, in its lane
  const ahead: [number, number] = [
    pose.x + Math.cos(pose.yaw) * 10,
    pose.z - Math.sin(pose.yaw) * 10,
  ];
  run(t, 10, ahead);
  assert.equal(car.speed, 0);
  carPose(car, pose);
  const gap = Math.hypot(ahead[0] - pose.x, ahead[1] - pose.z);
  assert.ok(gap > 3, `stopped ${gap.toFixed(1)} m away`);
});

/** One car cruising at the avenue's limit, 10 m into a long lane, and a
 * point `ahead` meters in front of its center, in its lane. */
function cruising(ahead: number): {
  t: Traffic;
  car: TrafficCar;
  person: [number, number];
} {
  const t = createTraffic(1, 1);
  const car = t.cars[0];
  car.lane = { edge: 0, way: 1 };
  car.s = 10;
  car.speed = EDGES[0].speedLimit;
  carPose(car, pose);
  return {
    t,
    car,
    person: [
      pose.x + Math.cos(pose.yaw) * ahead,
      pose.z - Math.sin(pose.yaw) * ahead,
    ],
  };
}

test("a driver who sees someone far ahead stops short of her", () => {
  const { t, car, person } = cruising(40);
  for (let i = 0; i < 10 / DT; i++)
    assert.equal(stepTraffic(t, DT, person), null, `hit at step ${i}`);
  assert.equal(car.speed, 0);
  carPose(car, pose);
  const gap = Math.hypot(person[0] - pose.x, person[1] - pose.z);
  assert.ok(gap > VEHICLE_LENGTH.car / 2 + 0.5, `stopped ${gap.toFixed(1)} m`);
});

test("the driver keeps going for a reaction time before the brakes bite", () => {
  const { t, car, person } = cruising(30);
  const limit = car.speed;
  for (let i = 0; i < 0.6 / DT; i++) stepTraffic(t, DT, person);
  assert.ok(car.speed > limit - 0.2, `already ${car.speed.toFixed(1)} m/s`);
  for (let i = 0; i < 1 / DT; i++) stepTraffic(t, DT, person);
  assert.ok(car.speed < limit - 3, `still ${car.speed.toFixed(1)} m/s`);
});

test("someone stepping out inside the stopping distance gets hit", () => {
  const { t, car, person } = cruising(8);
  let hit = null;
  for (let i = 0; i < 3 / DT && !hit; i++) hit = stepTraffic(t, DT, person);
  assert.ok(hit, "no hit");
  assert.equal(hit.car, car);
  assert.ok(hit.speed > 8, `hit at ${hit.speed.toFixed(1)} m/s`);
  // the hit and the stamp on the brakes take most of its speed at once, so
  // it stops short of where she lands
  assert.ok(car.speed < hit.speed * 0.4, `still ${car.speed.toFixed(1)} m/s`);
  // the car keeps braking after the hit
  for (let i = 0; i < 4 / DT; i++) stepTraffic(t, DT, null);
  assert.ok(car.speed < 3);
  // the driver stamped on the brakes all the same: one screech
  assert.equal(t.alarms, 1);
});

test("one hit is reported once, though she is still in front of the car", () => {
  const { t, person } = cruising(5);
  let hits = 0;
  // she stays where she was struck (no throw here): the car must not hit her
  // again and again as it stops
  for (let i = 0; i < 3 / DT; i++) if (stepTraffic(t, DT, person)) hits++;
  assert.equal(hits, 1);
});

test("a hard stop for someone in the road counts as an alarm (screech and horn)", () => {
  const { t, person } = cruising(25);
  const before = t.alarms;
  for (let i = 0; i < 3 / DT; i++) stepTraffic(t, DT, person);
  assert.equal(t.alarms, before + 1);
});

test("a driver brakes for a remote player on foot, and never hits her", () => {
  const { t, car, person } = cruising(40);
  for (let i = 0; i < 10 / DT; i++)
    assert.equal(
      stepTraffic(t, DT, null, null, null, false, false, null, [person]),
      null,
    );
  assert.equal(car.speed, 0);
  carPose(car, pose);
  const gap = Math.hypot(person[0] - pose.x, person[1] - pose.z);
  assert.ok(gap > VEHICLE_LENGTH.car / 2 + 0.5, `stopped ${gap.toFixed(1)} m`);
});

test("a remote player in the road is no hit even when the car cannot stop", () => {
  const { t, person } = cruising(5);
  for (let i = 0; i < 3 / DT; i++)
    assert.equal(
      stepTraffic(t, DT, null, null, null, false, false, null, [person]),
      null,
    );
});

test("a remote player behind the car changes nothing", () => {
  const { t, car, person } = cruising(-30);
  const limit = car.speed;
  for (let i = 0; i < 2 / DT; i++)
    stepTraffic(t, DT, null, null, null, false, false, null, [person]);
  assert.ok(car.speed >= limit - 0.2, `slowed to ${car.speed.toFixed(1)} m/s`);
});

test("traffic yields to the player's own car as before, and never knocks it down", () => {
  const { t, car, person } = cruising(40);
  for (let i = 0; i < 10 / DT; i++)
    assert.equal(stepTraffic(t, DT, person, null, null, true), null);
  assert.equal(car.speed, 0);
});

test("lanes run along real road edges", () => {
  assert.ok(EDGES.length > 0);
  for (const e of EDGES) assert.ok(e.laneOffset > 1 && e.length > 50);
});

test("traffic brakes for a bus in its path", () => {
  const t = createTraffic(1, 3);
  const car = t.cars[0];
  carPose(car, pose);
  const bus: [number, number] = [
    pose.x + Math.cos(pose.yaw) * 12,
    pose.z - Math.sin(pose.yaw) * 12,
  ];
  for (let i = 0; i < 150; i++) stepTraffic(t, DT, null, bus);
  carPose(car, pose);
  assert.ok(Math.hypot(pose.x - bus[0], pose.z - bus[1]) > 4);
  assert.ok(car.speed < 0.1);
});

test("traffic brakes for the ice-cream truck as well as the city bus", () => {
  const t = createTraffic(1, 3);
  const car = t.cars[0];
  carPose(car, pose);
  const truck: [number, number] = [
    pose.x + Math.cos(pose.yaw) * 12,
    pose.z - Math.sin(pose.yaw) * 12,
  ];
  for (let i = 0; i < 150; i++) stepTraffic(t, DT, null, null, truck);
  carPose(car, pose);
  assert.ok(Math.hypot(pose.x - truck[0], pose.z - truck[1]) > 4);
  assert.ok(car.speed < 0.1);
});

// ------------------------------------------------------------------- taxi

function drive(t: Traffic, cab: TrafficCar, seconds: number): number {
  for (let i = 0; i < seconds * 50; i++) {
    stepTraffic(t, 1 / 50, null);
    if (cab.trip?.arrived) return i / 50;
  }
  return Infinity;
}

test("a cab rolls in and stops at the curb on the rider's side, in its lane", () => {
  const t = createTraffic(0);
  const rider: [number, number] = [-30, 12];
  const cab = cabAtCurb(900, [-30, 0], rider);
  t.cars.push(cab);
  assert.ok(drive(t, cab, 30) < 30);
  const p = { x: 0, z: 0, yaw: 0 };
  carPose(cab, p);
  // stopped, and on the rider's (south) side of the center line
  assert.ok(Math.abs(p.x - -30) < 1.5, `x ${p.x}`);
  assert.ok(p.z > 0 && p.z < 6, `z ${p.z}`);
});

test("a hailed cab comes from just up the street, not a block away", () => {
  const cab = cabAtCurb(903, [-30, 0], [-30, 12]);
  const back = (cab.trip?.stop.s ?? 0) - cab.s;
  assert.ok(back > 0 && back <= 25, `starts ${back} m back`);
});

test("a cab hailed by a corner starts clear of the junction", () => {
  // a long edge, hailed a meter from either end, from either side
  const e = EDGES.find((edge) => edge.length > 60);
  assert.ok(e);
  const side: [number, number] = [-e.dir[1] * 12, e.dir[0] * 12];
  for (const end of [e.from, e.to]) {
    const curb: [number, number] = [
      end[0] + ((e.to[0] - e.from[0]) / e.length) * (end === e.from ? 1 : -1),
      end[1] + ((e.to[1] - e.from[1]) / e.length) * (end === e.from ? 1 : -1),
    ];
    for (const sign of [1, -1]) {
      const rider: [number, number] = [
        curb[0] + sign * side[0],
        curb[1] + sign * side[1],
      ];
      const cab = cabAtCurb(904, curb, rider);
      // the junction curve takes the lane's first 6 m (TURN)
      assert.ok(cab.s >= 6, `starts ${cab.s} m along, in the junction`);
      assert.ok((cab.trip?.stop.s ?? 0) > cab.s, "never rolls in");
    }
  }
});

test("the cab drives to a faraway place along the streets and stops there", () => {
  const t = createTraffic(0);
  const cab = cabAtCurb(901, [-30, 0], [-30, 12]);
  t.cars.push(cab);
  drive(t, cab, 30);
  cabToward(cab, [8, 290]);
  assert.equal(cab.trip?.arrived, false);
  assert.ok(drive(t, cab, 400) < 400, "never arrived");
  const p = { x: 0, z: 0, yaw: 0 };
  carPose(cab, p);
  assert.ok(Math.hypot(p.x - 8, p.z - 256) < 8, `${p.x},${p.z}`);
});

test("the cab waits at a red light like any car", () => {
  const t = createTraffic(0);
  const cab = cabAtCurb(902, [-30, 0], [-30, 12]);
  t.cars.push(cab);
  drive(t, cab, 30);
  cabToward(cab, [250, -280]);
  let waited = false;
  for (let i = 0; i < 400 * 50 && !cab.trip?.arrived; i++) {
    stepTraffic(t, 1 / 50, null);
    if (cab.speed === 0 && !cab.trip?.arrived) waited = true;
  }
  assert.ok(waited, "never stopped for a light on a long cross-town trip");
});

test("haltCar stops a car as the one that hit someone, less the time since", () => {
  const t = createTraffic(4, 1);
  const car = t.cars[0];
  car.speed = 10;
  assert.ok(haltCar(car, 10, 1));
  assert.ok(car.halt > 0 && car.halt < 4);
  assert.ok(car.speed < 10);
  const old = t.cars[1];
  old.speed = 10;
  assert.equal(haltCar(old, 10, 30), false);
  assert.equal(old.halt, 0);
  assert.equal(old.speed, 10);
  // a car already slower than the hit leaves it is not sped up
  const slow = t.cars[2];
  slow.speed = 0.1;
  haltCar(slow, 10, 0);
  assert.equal(slow.speed, 0.1);
});

test("signalledJunctions returns the world positions of junctions with lights", () => {
  const junctions = signalledJunctions();
  assert.ok(junctions.length > 0);
  for (const [x, z] of junctions) {
    assert.ok(Number.isFinite(x) && Number.isFinite(z));
  }
});

test("a driver passing behind a held crash clears it once bypass climbs", () => {
  const t = createTraffic(2, 1);
  const lead = t.cars[0];
  const follower = t.cars[1];
  follower.lane = { ...lead.lane };
  follower.next = null;
  lead.next = null;
  lead.s = 25;
  follower.s = 17;
  lead.speed = 0;
  follower.speed = 2;
  assert.ok(lead.crash && follower.crash);
  lead.crash.damage = 0.4;
  lead.crash.hold = 10;
  lead.crash.bypass = 0;
  follower.crash.damage = 0.2;
  follower.crash.hold = 0;
  follower.crash.bypass = 0;
  for (let i = 0; i < 100; i++) stepTraffic(t, 0.02, null);
  assert.ok(follower.crash.bypass > 0);
  // jump bypass past the 2.65 threshold so the follower ignores the wreck
  follower.crash.bypass = 2.7;
  follower.s = 17;
  follower.speed = 2;
  lead.crash.hold = 10;
  stepTraffic(t, 0.02, null);
  assert.ok(follower.speed > 0);
});
