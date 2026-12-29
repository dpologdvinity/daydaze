// Tests for the mini-golf playback audio tracker: miss, rail hit, bumper hit,
// sunk putt, and roll loop start/stop on hole reset or exit.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HOLES,
  putt,
  type PuttHit,
  type PuttResult,
} from "../../../../game/minigames/minigolf.ts";
import { createGolfAudioTracker, type GolfAudioSink } from "./audio.ts";

function makeSink() {
  const events: string[] = [];
  const strikes: number[] = [];
  const impacts: { kind: PuttHit["kind"]; speed: number }[] = [];
  const speeds: number[] = [];
  let cupDrops = 0;
  let stops = 0;

  const sink: GolfAudioSink = {
    playStrike(strength) {
      strikes.push(strength);
      events.push("strike");
      return true;
    },
    playImpact(kind, speed) {
      impacts.push({ kind, speed });
      events.push(`impact:${kind}`);
      return true;
    },
    playCupDrop() {
      cupDrops += 1;
      events.push("drop");
      return true;
    },
    createRollLoop() {
      return {
        setSpeed(speed) {
          speeds.push(speed);
        },
        stop() {
          stops += 1;
        },
      };
    },
  };

  return {
    sink,
    events,
    strikes,
    impacts,
    speeds,
    get cupDrops() {
      return cupDrops;
    },
    get stops() {
      return stops;
    },
  };
}

test("miss putt plays strike once, rolls across green, stops loop at end, and does not drop", () => {
  const rec = makeSink();
  const tracker = createGolfAudioTracker(rec.sink);
  const miss = putt(HOLES[0], HOLES[0].tee, { aim: 0, power: 0.25 });
  assert.equal(miss.holed, false);

  for (let k = 0; k < miss.frames.length; k++) {
    tracker.update(miss, k);
  }
  assert.equal(rec.strikes.length, 1);
  assert.ok(rec.speeds.length > 0 && rec.speeds.some((s) => s > 0));
  assert.equal(rec.cupDrops, 0);
  // stop() called once when starting a new putt and once when reaching final frame
  assert.equal(rec.stops, 2);
});

test("rail hit putt triggers rail impact events once at their recorded frames", () => {
  const rec = makeSink();
  const tracker = createGolfAudioTracker(rec.sink);
  const rail = putt(HOLES[0], HOLES[0].tee, { aim: Math.PI / 3, power: 0.6 });
  const expectedRails = rail.hits.filter((h) => h.kind === "rail").length;
  assert.ok(expectedRails > 0);

  for (let k = 0; k < rail.frames.length; k++) {
    tracker.update(rail, k);
    // Repeated tick on the same frame must not re-fire impacts.
    tracker.update(rail, k);
  }
  assert.equal(rec.strikes.length, 1);
  assert.equal(
    rec.impacts.filter((h) => h.kind === "rail").length,
    expectedRails,
  );
  assert.equal(rec.cupDrops, 0);
});

test("bumper hit putt triggers bumper impact events", () => {
  const rec = makeSink();
  const tracker = createGolfAudioTracker(rec.sink);
  const bumper = putt(HOLES[2], HOLES[2].tee, { aim: 0, power: 0.8 });
  const expectedBumpers = bumper.hits.filter((h) => h.kind === "bumper").length;
  assert.ok(expectedBumpers > 0);

  for (let k = 0; k < bumper.frames.length; k++) {
    tracker.update(bumper, k);
  }
  assert.equal(
    rec.impacts.filter((h) => h.kind === "bumper").length,
    expectedBumpers,
  );
});

test("sunk putt plays strike, stops roll loop at cup, and fires cup drop once", () => {
  const rec = makeSink();
  const tracker = createGolfAudioTracker(rec.sink);

  // Find a deterministic sunk putt on Hole 1.
  let sunk: PuttResult | null = null;
  for (let p = 0.2; p <= 0.9; p += 0.02) {
    const r = putt(HOLES[0], HOLES[0].tee, { aim: 0, power: p });
    if (r.holed) {
      sunk = r;
      break;
    }
  }
  assert.ok(sunk, "expected to find a sunk putt on Hole 1");

  for (let k = 0; k < sunk.frames.length; k++) {
    tracker.update(sunk, k);
  }
  // Extra end-frame ticks before settle() must not replay cup drop.
  tracker.update(sunk, sunk.frames.length - 1);
  tracker.update(sunk, sunk.frames.length);

  assert.equal(rec.strikes.length, 1);
  assert.equal(rec.cupDrops, 1);
  assert.equal(rec.events[0], "strike");
  assert.equal(rec.events[rec.events.length - 1], "drop");
});

test("roll loop stops immediately on hole reset, exit, or null putt transition", () => {
  const rec = makeSink();
  const tracker = createGolfAudioTracker(rec.sink);

  // Null while idle is a no-op.
  tracker.update(null, 0);
  assert.equal(rec.stops, 0);

  const roll = putt(HOLES[0], HOLES[0].tee, { aim: 0, power: 0.4 });
  tracker.update(roll, 1);
  assert.equal(rec.stops, 1);

  // Hole reset clears course.putt -> update(null, 0) stops the roll loop.
  tracker.update(null, 0);
  assert.equal(rec.stops, 2);

  // Unmount/exit calls reset() directly while mid-roll.
  tracker.update(roll, 2);
  assert.equal(rec.stops, 3);
  tracker.reset();
  assert.equal(rec.stops, 4);
});

test("tracker handles empty frames, single-frame putts and negative frame indices", () => {
  const rec = makeSink();
  const tracker = createGolfAudioTracker(rec.sink);

  const empty: PuttResult = {
    rest: [0, 0],
    holed: false,
    frames: [],
    hits: [],
  };
  tracker.update(empty, -1);
  assert.equal(rec.strikes.length, 1);
  assert.equal(rec.strikes[0], 0.5);
  assert.equal(rec.cupDrops, 0);

  const twoFrame: PuttResult = {
    rest: [0, -0.1],
    holed: false,
    frames: [
      [0, 0],
      [0, -0.1],
    ],
    hits: [],
  };
  tracker.update(twoFrame, -3);
  assert.equal(rec.strikes.length, 2);
  assert.ok(rec.speeds.length >= 1);
});
