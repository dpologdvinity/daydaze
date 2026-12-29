// ParkBand and playBandEvent driven through a running fake context: each part
// voices the right sources, and update() follows distance, tune changes and
// suspended contexts.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { BandEvent } from "../game/city/events/bandTunes.ts";
import { bandAt, type BandNow } from "../game/city/events/bandShell.ts";
import { getSharedAudioBus } from "./audioBus.ts";
import { ParkBand, playBandEvent } from "./parkBand.ts";
import {
  makeRecordingContext,
  withRunningAudio,
  newRec,
} from "./recordingContext.ts";

const event = (part: BandEvent["part"], midi: number[]): BandEvent => ({
  beat: 0,
  part,
  midi,
  beats: 1,
});

function voice(e: BandEvent): { started: number; created: string[] } {
  const rec = newRec();
  const ctx = makeRecordingContext(rec);
  playBandEvent(ctx, ctx.destination, e, 0, 0.5);
  return rec;
}

test("kick is one sine drum, snare is noise, no tone filter", () => {
  assert.deepEqual(voice(event("kick", [])).created, ["gain", "osc"]);
  const snare = voice(event("snare", []));
  assert.ok(snare.created.includes("buffer"));
  assert.ok(!snare.created.includes("osc"));
});

test("lead layers two voices, bass one, a chord one per note", () => {
  assert.equal(voice(event("lead", [72])).started, 2);
  assert.equal(voice(event("bass", [40])).started, 1);
  assert.equal(voice(event("chord", [60, 64, 67])).started, 3);
  // missing pitches fall back instead of throwing
  assert.equal(voice(event("lead", [])).started, 2);
  assert.equal(voice(event("bass", [])).started, 1);
});

function playingNow(): Extract<BandNow, { playing: true }> {
  for (let sec = 0; sec < 86400; sec += 30) {
    const now = bandAt(sec);
    if (now.playing) return now;
  }
  throw new Error("the band never plays");
}

test("update is silent when the band is off or far away", () => {
  withRunningAudio((rec) => {
    const band = new ParkBand();
    const now = playingNow();
    band.update(now, 10_000);
    assert.equal(rec.created.length, 0, "no nodes for an unheard band");
    band.update({ ...now, playing: false, nextAt: 0, onStage: false }, 0);
    assert.equal(rec.created.length, 0);
  });
});

test("update schedules due events once and re-plays a changed tune", () => {
  withRunningAudio((rec) => {
    const band = new ParkBand();
    const now = { ...playingNow(), into: 0 };
    band.update(now, 0);
    const first = rec.started;
    assert.ok(first > 0, "events at the start were voiced");
    band.update(now, 0);
    assert.equal(rec.started, first, "same slice is not scheduled twice");
    band.update({ ...now, index: now.index + 1 }, 0);
    assert.ok(rec.started > first, "a new tune starts from its first event");
    band.update({ ...now, playing: true }, 10_000);
    band.update(now, 0);
    assert.ok(rec.started > first);
    band.stop();
    band.stop();
  });
});

test("update schedules nothing while the context is not running, and resumes once it is", () => {
  for (const state of ["suspended", "interrupted", "closed"]) {
    withRunningAudio((rec) => {
      const ctx = getSharedAudioBus().getContext();
      assert.ok(ctx, "the bus made a context");
      Reflect.set(ctx, "state", state);
      let resumed = 0;
      ctx.resume = () => {
        resumed++;
        return Promise.resolve();
      };
      const band = new ParkBand();
      const now = { ...playingNow(), into: 0 };
      for (let i = 0; i < 5; i++) band.update(now, 0);
      assert.equal(rec.started, 0, `${state}: nothing scheduled`);
      assert.equal(resumed, state === "closed" ? 0 : 5, `${state} resumes`);
      Reflect.set(ctx, "state", "running");
      band.update(now, 0);
      assert.ok(rec.started > 0, "the first events play once it runs");
    });
  }
});
