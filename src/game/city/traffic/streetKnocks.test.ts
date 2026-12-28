// Walkers and cars: a knocked-down walker lands where the car threw her, gets
// up and walks on from where she was hit; a walker notices a car after about
// a second and dodges or freezes; bystanders stop and look; nobody jumps.
import { createNpcBody } from "../../core/npcBodies.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PEDESTRIANS, pedestrianAt } from "../crowd/pedestrians.ts";
import {
  RETURN_SECONDS,
  constrainStreetWalker,
  freezes,
  evadeFastCar,
  knock,
  holdForFight,
  heldForFight,
  releaseFightWatcher,
  replayFightReaction,
  newStreet,
  noticeDelay,
  settle,
  startle,
  streetPose,
  yieldStreetWalker,
  threatened,
  touches,
  watch,
  type CarNow,
  type StreetPose,
} from "./streetKnocks.ts";
import { yawTowards } from "../../core/walk.ts";
import { isBlocked } from "../../area.ts";
import { CITY_AREA } from "../layout.ts";
import { hash } from "../hash.ts";

const p = PEDESTRIANS[3];
const fresh = (): StreetPose => ({
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
});
const dist = (a: StreetPose, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);

test("nearby speeding cars and sirens make walkers flinch, then resume", () => {
  const at = pedestrianAt(p, 10);
  const car = { x: at.x + 8, z: at.z, speed: 16, siren: false };
  const s = newStreet();
  evadeFastCar(s, p, 10, car);
  assert.equal(streetPose(p, s, 10.3, fresh()).reaction, "hit-front");
  assert.equal(streetPose(p, s, 15, fresh()).held, false);
  const siren = newStreet();
  evadeFastCar(siren, p, 10, { ...car, speed: 0, siren: true });
  assert.ok(streetPose(p, siren, 10.3, fresh()).held);
  for (const other of [
    { ...car, speed: 15 },
    { ...car, x: at.x + 13 },
  ]) {
    const unaffected = newStreet();
    evadeFastCar(unaffected, p, 10, other);
    assert.equal(unaffected.ev, null);
  }
});

test("evasion moves sideways within the sidewalk even when the car is behind", () => {
  const walker = {
    ...p,
    a: [0, 0] as const,
    b: [20, 0] as const,
    speed: 0,
    bounds: [-1, 21, -2, 2] as const,
  };
  for (const car of [
    { x: -8, z: 0, speed: 20, siren: false },
    { x: 0, z: 1, speed: 20, siren: false },
    { x: 0, z: -1, speed: 20, siren: false },
  ]) {
    const s = newStreet();
    evadeFastCar(s, walker, 0, car);
    const at = streetPose(walker, s, 0.8, fresh());
    assert.equal(at.x, 0);
    assert.ok(Math.abs(at.z) > 0.5 && Math.abs(at.z) <= 2);
    if (car.z !== 0) assert.ok(at.z * car.z < 0);
  }
});

test("evasion does not move walkers into city blockers", () => {
  for (const walker of PEDESTRIANS) {
    const at = pedestrianAt(walker, 10);
    if (isBlocked(CITY_AREA, [at.x, at.z])) continue;
    for (const offset of [-2, 2]) {
      const s = newStreet();
      evadeFastCar(s, walker, 10, {
        x: at.x + offset,
        z: at.z + offset,
        speed: 20,
        siren: false,
      });
      const pose = streetPose(walker, s, 10.8, fresh());
      assert.equal(isBlocked(CITY_AREA, [pose.x, pose.z]), false);
    }
  }
});

test("a pending car dodge takes priority over a nearby siren", () => {
  const s = newStreet();
  const at = pedestrianAt(p, 10);
  const car = { x: at.x - 8, z: at.z, fx: 1, fz: 0, speed: 10 };
  startle(s, p, 0, 10, car);
  evadeFastCar(s, p, 10.1, { ...car, siren: true });
  assert.equal(s.ev, null);
});

test("with nothing happening she walks her usual path", () => {
  const s = newStreet();
  for (const t of [0, 13.7, 99]) {
    const a = streetPose(p, s, t, fresh());
    const b = pedestrianAt(p, t);
    assert.ok(dist(a, b) < 1e-9);
    assert.equal(a.held, false);
    assert.equal(a.reaction, null);
  }
});

test("a knockdown throws her along the car's way, then she gets up and walks on from there", () => {
  const s = newStreet();
  const t0 = 50;
  const hitAt = pedestrianAt(p, t0);
  knock(s, t0, 9, 1, 0);
  // thrown along +x, lying there through the fall
  const down = streetPose(p, s, t0 + 1, fresh());
  assert.ok(down.held);
  assert.equal(down.reaction, "trip-fall");
  assert.ok(
    down.x - hitAt.x > 1.5,
    `thrown ${(down.x - hitAt.x).toFixed(1)} m`,
  );
  assert.ok(Math.abs(down.z - hitAt.z) < 1e-6);
  // then the get-up, still where she landed
  const hold = s.ev?.hold ?? 0;
  const up = streetPose(p, s, t0 + hold - 0.2, fresh());
  assert.equal(up.reaction, "get-up");
  assert.ok(dist(up, down) < 1e-6);
  // long after, she is back on her path, as far along as if the fall took no
  // time from her walk
  const later = t0 + hold + RETURN_SECONDS + 5;
  settle(s, later);
  assert.equal(s.ev, null);
  const back = streetPose(p, s, later, fresh());
  assert.ok(dist(back, pedestrianAt(p, later - hold)) < 1e-6);
});

test("nothing jumps: a knock, its get-up and her walk back are smooth", () => {
  const s = newStreet();
  knock(s, 20, 14, 0, 1);
  let prev = streetPose(p, s, 20, fresh());
  for (let t = 20; t < 32; t += 0.02) {
    settle(s, t);
    const now = streetPose(p, s, t, fresh());
    // the throw itself is the fastest thing: a few meters in a third of a second
    assert.ok(dist(now, prev) < 0.5, `jump of ${dist(now, prev)} at ${t}`);
    prev = now;
  }
});

test("a fast car throws her into a hard fall, a slow one only makes her stumble", () => {
  const hard = newStreet();
  knock(hard, 0, 14, 1, 0);
  assert.equal(streetPose(p, hard, 0.5, fresh()).reaction, "hard-landing");
  const bump = newStreet();
  knock(bump, 0, 2, 1, 0);
  assert.equal(streetPose(p, bump, 0.5, fresh()).reaction, "stumble");
  // too slow to matter
  const none = newStreet();
  knock(none, 0, 0.2, 1, 0);
  knock(none, NaN, 14, 1, 0);
  assert.equal(none.ev, null);
});

test("people notice a car after about a second, each in her own time; a few freeze", () => {
  const delays = PEDESTRIANS.map((_, i) => noticeDelay(i));
  for (const d of delays) assert.ok(d >= 0.7 && d <= 1.5, `${d}`);
  assert.ok(new Set(delays.map((d) => d.toFixed(2))).size > 10);
  const share =
    PEDESTRIANS.filter((_, i) => freezes(i)).length / PEDESTRIANS.length;
  assert.ok(share > 0.1 && share < 0.35, `${share}`);
});

/** A car `back` meters behind where she is at `t`, heading straight at her. */
function carAt(t: number, back: number, speed = 10): CarNow {
  const at = pedestrianAt(p, t);
  return { x: at.x - back, z: at.z, fx: 1, fz: 0, speed };
}

test("a car bearing down is a threat; one passing beside or behind her is not", () => {
  const at = pedestrianAt(p, 0);
  assert.equal(threatened(carAt(0, 15), at), true);
  assert.equal(threatened(carAt(0, 60), at), false);
  assert.equal(threatened({ ...carAt(0, 15), z: at.z + 4 }, at), false);
  assert.equal(threatened({ ...carAt(0, -5) }, at), false);
  assert.equal(threatened(carAt(0, 15, 0.3), at), false);
});

test("she reacts only after her notice delay, then gets out of the car's line or freezes", () => {
  const dodger = PEDESTRIANS.findIndex((_, i) => !freezes(i));
  const freezer = PEDESTRIANS.findIndex((_, i) => freezes(i));
  for (const i of [dodger, freezer]) {
    const q = PEDESTRIANS[i];
    const s = newStreet();
    const car: CarNow = (() => {
      const at = pedestrianAt(q, 10);
      return { x: at.x - 20, z: at.z, fx: 1, fz: 0, speed: 10 };
    })();
    // seen, but not yet noticed
    startle(s, q, i, 10, car);
    startle(s, q, i, 10 + noticeDelay(i) - 0.1, car);
    assert.equal(s.ev, null);
    startle(s, q, i, 10 + noticeDelay(i) + 0.05, car);
    assert.ok(s.ev);
    const t = 10 + noticeDelay(i) + 0.6;
    const pose = streetPose(q, s, t, fresh());
    if (i === dodger) {
      // out of the car's line, sideways
      assert.ok(Math.abs(pose.z - car.z) > 1.4, `${pose.z - car.z}`);
      assert.match(pose.reaction ?? "", /^hit-/);
    } else {
      assert.ok(pose.held);
      assert.equal(pose.reaction, "hit-front");
      // she faces the car
      assert.ok(Math.abs(Math.sin(pose.yaw) - -1) < 1e-6);
    }
  }
});

test("a notice cut short by a stare starts over: the next car still takes her delay", () => {
  const i = PEDESTRIANS.findIndex((_, k) => !freezes(k));
  const q = PEDESTRIANS[i];
  const s = newStreet();
  const at = pedestrianAt(q, 10);
  const car: CarNow = { x: at.x - 20, z: at.z, fx: 1, fz: 0, speed: 10 };
  // she sees the car, then turns to stare at a hit nearby before reacting
  startle(s, q, i, 10, car);
  watch(s, q, 10.2, [at.x + 5, at.z]);
  startle(s, q, i, 10.5, car);
  // long after the stare, a new car: no instant dodge
  const later = 30;
  settle(s, later);
  const now = streetPose(q, s, later, fresh());
  const next: CarNow = { x: now.x - 20, z: now.z, fx: 1, fz: 0, speed: 10 };
  startle(s, q, i, later, next);
  assert.equal(s.ev, null);
});

test("bystanders stop and turn to look at the spot", () => {
  const s = newStreet();
  const at = pedestrianAt(p, 5);
  const spot: [number, number] = [at.x + 6, at.z + 6];
  watch(s, p, 5, spot);
  const pose = streetPose(p, s, 5.5, fresh());
  assert.ok(pose.held);
  assert.ok(Math.abs(pose.yaw - yawTowards([at.x, at.z], spot)) < 1e-6);
  // and a knock still overrides a look
  knock(s, 6, 9, 1, 0);
  assert.equal(streetPose(p, s, 6.5, fresh()).reaction, "trip-fall");
  // but not the other way around
  watch(s, p, 6.6, spot);
  assert.equal(streetPose(p, s, 6.7, fresh()).reaction, "trip-fall");
});

test("a car touches someone inside its outline, not beside or behind it", () => {
  const car: CarNow = { x: 0, z: 0, fx: 0, fz: 1, speed: 5 };
  assert.equal(touches(car, 4.4, 1.9, { x: 0, z: 2.3 }), true);
  assert.equal(touches(car, 4.4, 1.9, { x: 1.1, z: 0 }), true);
  assert.equal(touches(car, 4.4, 1.9, { x: 2, z: 0 }), false);
  assert.equal(touches(car, 4.4, 1.9, { x: 0, z: 3 }), false);
  assert.equal(touches(car, 4.4, 1.9, { x: 0, z: -3 }), false);
});

test("a pedestrian waits for the player to clear the lane, then walks on", () => {
  const walker = {
    ...p,
    a: [0, 0] as const,
    b: [20, 0] as const,
    start: 0,
    speed: 1,
  };
  delete walker.stop;
  const player = createNpcBody("player", 2, 0, 0);
  const state = newStreet();
  let time = 0;
  for (let i = 0; i < 100; i++) {
    time += 0.05;
    yieldStreetWalker(walker, state, time, 0.05, [player]);
    assert.ok(streetPose(walker, state, time, fresh()).x <= 1.31);
  }
  assert.equal(state.waiting, true);
  player.shape.cz = 2;
  for (let i = 0; i < 40; i++) {
    time += 0.05;
    yieldStreetWalker(walker, state, time, 0.05, [player]);
  }
  assert.equal(state.waiting, false);
  assert.ok(streetPose(walker, state, time, fresh()).x > 3);
});

test("a pedestrian waits at a car parked across her lane, then walks on", () => {
  const walker = {
    ...p,
    a: [0, 0] as const,
    b: [20, 0] as const,
    start: 0,
    speed: 1,
  };
  delete walker.stop;
  const car = {
    id: "parked-car",
    shape: { kind: "obb", cx: 4, cz: 0, hx: 1, hz: 2.2, yaw: 0 },
    baseY: 0,
    topY: 1.5,
    role: "solid",
    climbable: false,
  } as const;
  const state = newStreet();
  let time = 0;
  for (let i = 0; i < 100; i++) {
    time += 0.05;
    yieldStreetWalker(walker, state, time, 0.05, [], 1, null, undefined, [car]);
    assert.ok(streetPose(walker, state, time, fresh()).x < 3 - 0.35 + 0.16);
  }
  assert.equal(state.waiting, true);
  for (let i = 0; i < 40; i++) {
    time += 0.05;
    yieldStreetWalker(walker, state, time, 0.05, [], 1, null, undefined, []);
  }
  assert.equal(state.waiting, false);
  assert.ok(streetPose(walker, state, time, fresh()).x > 3);
});

test("a car parked on top of a pedestrian does not trap her", () => {
  const walker = {
    ...p,
    a: [0, 0] as const,
    b: [20, 0] as const,
    start: 0,
    speed: 1,
  };
  delete walker.stop;
  const car = {
    id: "parked-car",
    shape: { kind: "obb", cx: 1, cz: 0, hx: 1.5, hz: 2.2, yaw: 0 },
    baseY: 0,
    topY: 1.5,
    role: "solid",
    climbable: false,
  } as const;
  const state = newStreet();
  yieldStreetWalker(walker, state, 1.05, 0.05, [], 1, null, undefined, [car]);
  assert.equal(state.waiting, false);
});

test("a cyclist yields to a parked car with her wider clearance", () => {
  const bike = PEDESTRIANS.find((w) => w.bike);
  assert.ok(bike);
  const rider = { ...bike, a: [0, 0] as const, b: [40, 0] as const, start: 0 };
  delete rider.stop;
  // her next step ends 0.4 m short of the car: clear for a walker, not a bike
  const step = rider.speed * 0.05;
  const car = {
    id: "parked-car",
    shape: { kind: "obb", cx: step + 0.4 + 1, cz: 0, hx: 1, hz: 2.2, yaw: 0 },
    baseY: 0,
    topY: 1.5,
    role: "solid",
    climbable: false,
  } as const;
  const state = newStreet();
  yieldStreetWalker(rider, state, 0.05, 0.05, [], 1, null, undefined, [car]);
  assert.equal(state.waiting, true);
  const { bike: _bike, ...walker } = rider;
  const free = newStreet();
  yieldStreetWalker(walker, free, 0.05, 0.05, [], 1, null, undefined, [car]);
  assert.equal(free.waiting, false);
  // with nothing in her way she rides on
  const open = newStreet();
  yieldStreetWalker(rider, open, 0.05, 0.05, []);
  assert.equal(open.waiting, false);
  // a thrown cyclist stops short of a car further on
  const far = { ...car, shape: { ...car.shape, cx: 3 } };
  knock(open, 0.05, 9, 1, 0);
  for (let i = 1; i <= 10; i++) {
    const now = 0.05 + i * 0.05;
    constrainStreetWalker(rider, open, now, 0.05, [], now - 0.05, undefined, [
      far,
    ]);
    const at = streetPose(rider, open, now, fresh());
    assert.ok(at.x <= far.shape.cx - far.shape.hx - 0.5 + 1e-6);
  }
});

test("a paused frame or a running reaction leaves the lane state alone", () => {
  const state = newStreet();
  state.yieldLag = 2;
  yieldStreetWalker(p, state, 10, 0, []);
  assert.equal(state.yieldLag, 2);
  knock(state, 10, 9, 1, 0);
  yieldStreetWalker(p, state, 10.05, 0.05, []);
  assert.equal(state.yieldLag, 2);
  assert.equal(state.waiting, false);
});

test("a visibly sick player makes a pedestrian retreat along the same clear lane", () => {
  const walker = {
    ...p,
    a: [0, 0] as const,
    b: [20, 0] as const,
    start: 0,
    speed: 1,
  };
  delete walker.stop;
  const player = createNpcBody("sick", 3, 0, 0, 2.65);
  const state = newStreet();
  const before = streetPose(walker, state, 1, fresh());
  yieldStreetWalker(walker, state, 1.1, 0.1, [player], 1.55);
  const retreat = streetPose(walker, state, 1.1, fresh());
  assert.ok(retreat.x < before.x, "she walks away from the sick player");
  assert.equal(retreat.z, 0);
  assert.ok(Math.sin(retreat.yaw) < -0.9);
  assert.equal(state.speedScale, 1.55);

  state.coldHold = true;
  yieldStreetWalker(walker, state, 1.2, 0.1, [player], 1.55);
  const sneezing = streetPose(walker, state, 1.2, fresh());
  assert.ok(sneezing.held);
  assert.ok(Math.abs(sneezing.x - retreat.x) < 1e-6);
});

test("a thrown pedestrian stops before another solid person", () => {
  const s = newStreet();
  const t = 12;
  const start = pedestrianAt(p, t);
  const ahead = pedestrianAt(p, t + 1);
  const d = Math.hypot(ahead.x - start.x, ahead.z - start.z);
  assert.ok(d > 0);
  const fx = (ahead.x - start.x) / d;
  const fz = (ahead.z - start.z) / d;
  const person = createNpcBody(
    "other",
    start.x + fx * 1.1,
    0.14,
    start.z + fz * 1.1,
  );
  knock(s, t, 9, fx, fz);
  for (let i = 1; i <= 20; i++) {
    const now = t + i * 0.05;
    constrainStreetWalker(p, s, now, 0.05, [person], now - 0.05);
    const at = streetPose(p, s, now, fresh());
    assert.ok(
      Math.hypot(at.x - person.shape.cx, at.z - person.shape.cz) >= 0.7 - 1e-6,
    );
    assert.equal(isBlocked(CITY_AREA, [at.x, at.z]), false);
  }
});

test("two approaching walkers commit their body positions without merging", () => {
  const { stop: _stop, ...walker } = p;
  const left = {
    ...walker,
    a: [0, 0] as const,
    b: [10, 0] as const,
    start: 0,
    speed: 1,
  };
  const right = {
    ...walker,
    a: [0.9, 0] as const,
    b: [-10, 0] as const,
    start: 0,
    speed: 1,
  };
  const a = newStreet();
  const b = newStreet();
  const bodyA = createNpcBody("left", 0, 0.14, 0);
  const bodyB = createNpcBody("right", 0.9, 0.14, 0);
  const people = [bodyA, bodyB];
  yieldStreetWalker(left, a, 0.15, 0.15, people, 1, null, bodyA);
  bodyA.shape.cx = streetPose(left, a, 0.15, fresh()).x;
  yieldStreetWalker(right, b, 0.15, 0.15, people, 1, null, bodyB);
  bodyB.shape.cx = streetPose(right, b, 0.15, fresh()).x;
  assert.ok(bodyB.shape.cx - bodyA.shape.cx >= 0.7 - 1e-6);
  assert.ok(b.waiting);
});

test("a sick player upstairs does not change the street walker's pace", () => {
  const s = newStreet();
  const t = 10;
  const at = pedestrianAt(p, t);
  const upstairs = createNpcBody("upstairs", at.x, 3, at.z, 3);
  yieldStreetWalker(p, s, t + 0.05, 0.05, [upstairs], 2, upstairs);
  assert.equal(s.speedScale, 1);
  assert.equal(s.waiting, false);
  assert.equal(s.yieldLag, 0);
});

test("fight witnesses hold their positions and return to walking when released", () => {
  const s = newStreet();
  const time = 10;
  const at = pedestrianAt(p, time);
  const spot = [at.x, at.z] as const;
  assert.equal(holdForFight(s, p, time, spot, [at.x + 1, at.z]), true);
  assert.equal(holdForFight(s, p, time + 1, spot, spot), false);
  const held = streetPose(p, s, time + 2, fresh());
  assert.equal(held.held, true);
  assert.ok(dist(held, at) < 0.001);
  releaseFightWatcher(s, time + 3);
  assert.equal(streetPose(p, s, time + 4, fresh()).held, false);
  settle(s, time + 6);
  assert.equal(s.ev, null);
  assert.equal(s.lag, 3);
});

test("an ongoing fight hold expires when a car knocks the pedestrian down", () => {
  const state = newStreet();
  const time = 30;
  const at = pedestrianAt(p, time);
  assert.ok(holdForFight(state, p, time, [at.x, at.z], [at.x + 1, at.z]));
  assert.equal(heldForFight(state, time + 1), true);
  knock(state, time + 1, 15, 1, 0);
  assert.equal(heldForFight(state, time + 1), false);
  const knockEvent = state.ev;
  releaseFightWatcher(state, time + 1);
  assert.equal(state.ev, knockEvent);
});

test("peer fight knockdowns replay for pedestrians and cannot interrupt a fall", () => {
  const s = newStreet();
  const at = pedestrianAt(p, 10);
  const from = [at.x + 1, at.z] as const;
  assert.equal(replayFightReaction(s, p, Number.NaN, from, "fight-jab"), false);
  assert.equal(s.ev, null);
  assert.equal(replayFightReaction(s, p, 10, from, "fight-jab"), true);
  assert.equal(streetPose(p, s, 10.1, fresh()).reaction, "fight-jab");
  assert.equal(replayFightReaction(s, p, 9, from, "fight-jab"), false);
  assert.equal(replayFightReaction(s, p, 11, from, "trip-fall"), true);
  assert.equal(replayFightReaction(s, p, 11.1, from, "fight-hit"), false);
  assert.equal(streetPose(p, s, 11.1, fresh()).reaction, "trip-fall");
});

test("a car turning away clears the pedestrian's pending notice", () => {
  const state = newStreet();
  const at = pedestrianAt(p, 10);
  const car = { x: at.x, z: at.z - 4, fx: 0, fz: 1, speed: 9 };
  startle(state, p, 3, 10, car);
  assert.equal(state.noticed, 10);
  startle(state, p, 3, 10.1, { ...car, x: at.x + 100 });
  assert.ok(Number.isNaN(state.noticed));
  assert.equal(state.ev, null);
});

test("a centered pedestrian dodges to her chosen side", () => {
  for (const side of [1, -1]) {
    const index = PEDESTRIANS.findIndex(
      (_, i) => !freezes(i) && (hash(i, 207) < 0.5 ? 1 : -1) === side,
    );
    assert.ok(index >= 0);
    const walker = { ...PEDESTRIANS[index], speed: 0 };
    const state = newStreet();
    const at = pedestrianAt(walker, 10);
    const car = { x: at.x - 4, z: at.z, fx: 1, fz: 0, speed: 9 };
    startle(state, walker, index, 10, car);
    const reactionTime = 10 + noticeDelay(index) + 0.01;
    startle(state, walker, index, reactionTime, car);
    assert.equal(state.ev?.kind, "dodge");
    const pose = streetPose(walker, state, reactionTime + 0.5, fresh());
    assert.ok((pose.z - at.z) * side > 0);
  }
});

test("fight witnesses look from their present position when their destination is blocked", () => {
  const blocked = CITY_AREA.blockers[0]?.[0];
  assert.ok(blocked && isBlocked(CITY_AREA, blocked));
  const state = newStreet();
  const at = pedestrianAt(p, 10);
  assert.ok(holdForFight(state, p, 10, blocked, [at.x + 1, at.z]));
  assert.ok(dist(streetPose(p, state, 11, fresh()), at) < 0.001);
});

test("fight holds preserve a displaced walker and reject remote reactions", () => {
  const s = newStreet();
  const time = 10;
  const at = pedestrianAt(p, time);
  const displayed = [at.x + 2, at.z - 1] as const;
  assert.ok(holdForFight(s, p, time, displayed, [at.x, at.z], displayed));
  const held = streetPose(p, s, time, fresh());
  assert.ok(Math.abs(held.x - displayed[0]) < 0.001);
  assert.ok(Math.abs(held.z - displayed[1]) < 0.001);
  assert.equal(
    replayFightReaction(s, p, time + 1, displayed, "fight-hit"),
    false,
  );
  assert.equal(heldForFight(s, time + 1), true);
});

test("a long fight holds its opponent until explicit release", () => {
  const state = newStreet();
  const time = 10;
  const at = pedestrianAt(p, time);
  const spot = [at.x, at.z] as const;
  assert.ok(holdForFight(state, p, time, spot, spot));
  const later = time + 180;
  settle(state, later);
  assert.equal(heldForFight(state, later), true);
  assert.ok(dist(streetPose(p, state, later, fresh()), at) < 0.001);
  releaseFightWatcher(state, later);
  settle(state, later + 10);
  assert.equal(state.ev, null);
  assert.equal(state.lag, 180);
});
