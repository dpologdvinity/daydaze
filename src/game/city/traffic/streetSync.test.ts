// Street sync between online players: the street note a hit sends is parsed
// strictly (anything off is refused), and replaying it on a peer's walker
// gives the same fall as the one the sender played, from the shared clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PEDESTRIANS } from "../crowd/pedestrians.ts";
import {
  encodeStreet,
  parseStreet,
  streetFresh,
  STREET_MAX_ID,
  type StreetNote,
} from "./streetNote.ts";
import { replayWalker } from "./streetSync.ts";
import {
  knock,
  newStreet,
  streetPose,
  watch,
  type StreetPose,
} from "./streetKnocks.ts";

const walker: StreetNote = { k: "walker", i: 3, t: 1000.5, speed: 9, dir: 0.4 };
const out = (): StreetPose => ({
  x: 0,
  z: 0,
  yaw: 0,
  held: false,
  reaction: null,
});

test("the speed of a hit survives the wire exactly, so peers pick the same reaction", () => {
  const edge = { ...walker, speed: 2.999 };
  const parsed = parseStreet(encodeStreet(edge));
  assert.ok(parsed?.k === "walker");
  assert.equal(parsed.speed, 2.999);
});

test("a street note survives encode and parse", () => {
  assert.deepEqual(parseStreet(encodeStreet(walker)), walker);
  const car: StreetNote = { ...walker, k: "car", i: 7 };
  assert.deepEqual(parseStreet(encodeStreet(car)), car);
});

test("parseStreet refuses anything malformed", () => {
  const bad: unknown[] = [
    "not json",
    "null",
    "[]",
    "7",
    { ...walker, k: "boat" },
    { ...walker, i: -1 },
    { ...walker, i: 1.5 },
    { ...walker, i: STREET_MAX_ID + 1 },
    { ...walker, t: "1" },
    { ...walker, t: -1 },
    { ...walker, t: 1e12 },
    { ...walker, speed: -1 },
    { ...walker, speed: 101 },
    { ...walker, dir: 8 },
    { ...walker, dir: null },
    { k: "walker" },
  ];
  for (const b of bad)
    assert.equal(
      parseStreet(typeof b === "string" ? b : JSON.stringify(b)),
      null,
    );
  assert.equal(parseStreet("x".repeat(500)), null);
});

test("parseStreet drops fields it does not know", () => {
  const raw = JSON.stringify({ ...walker, extra: "<script>" });
  assert.deepEqual(parseStreet(raw), walker);
});

test("a note is fresh a few seconds after it was struck, not long after or before", () => {
  assert.ok(streetFresh(walker, walker.t + 0.2));
  assert.ok(streetFresh(walker, walker.t - 1));
  assert.ok(!streetFresh(walker, walker.t + 30));
  assert.ok(!streetFresh(walker, walker.t - 30));
});

test("a replayed walker note plays the fall the sender played", () => {
  const p = PEDESTRIANS[walker.i];
  const sender = newStreet();
  knock(
    sender,
    walker.t,
    walker.speed,
    Math.sin(walker.dir),
    Math.cos(walker.dir),
  );
  const peer = newStreet();
  assert.ok(replayWalker(peer, walker, walker.t + 0.3));
  for (const dt of [0, 0.2, 1, 3, 6]) {
    const a = streetPose(p, sender, walker.t + dt, out());
    const b = streetPose(p, peer, walker.t + dt, out());
    assert.deepEqual(b, a);
  }
});

test("a note that arrives late still lands the same fall", () => {
  const p = PEDESTRIANS[walker.i];
  const early = newStreet();
  const late = newStreet();
  replayWalker(early, walker, walker.t);
  replayWalker(late, walker, walker.t + 2);
  assert.deepEqual(
    streetPose(p, late, walker.t + 2.5, out()),
    streetPose(p, early, walker.t + 2.5, out()),
  );
});

test("replay refuses car notes, stale notes and a walker already hit later", () => {
  const s = newStreet();
  assert.equal(replayWalker(s, { ...walker, k: "car" }, walker.t), false);
  assert.equal(replayWalker(s, walker, walker.t + 60), false);
  assert.equal(s.ev, null);
  const later = newStreet();
  knock(later, walker.t + 1, 9, 1, 0);
  assert.equal(replayWalker(later, walker, walker.t + 1.2), false);
  assert.equal(later.ev?.at, walker.t + 1);
});

test("a local stare after the hit does not stop the fall from playing", () => {
  const p = PEDESTRIANS[walker.i];
  const s = newStreet();
  watch(s, p, walker.t + 0.5, [0, 0]);
  assert.ok(replayWalker(s, walker, walker.t + 0.8));
  assert.equal(s.ev?.kind, "knock");
  assert.ok(streetPose(p, s, walker.t + 1, out()).held);
});

test("a note too slow to hurt does nothing", () => {
  const s = newStreet();
  assert.equal(replayWalker(s, { ...walker, speed: 0 }, walker.t), false);
  assert.equal(s.ev, null);
});

test("a fight note carries only a supported NPC reaction and never a player target", () => {
  const note = { k: "fight", i: 5, t: 1000.5, reaction: "fight-jab" } as const;
  assert.deepEqual(parseStreet(encodeStreet(note)), note);
  assert.equal(
    parseStreet(JSON.stringify({ ...note, reaction: "get-up" })),
    null,
  );
  assert.equal(parseStreet(JSON.stringify({ ...note, i: "guest" })), null);
});
