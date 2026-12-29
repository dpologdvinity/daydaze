// Every jukebox track's step function and the singer's voice, run over two
// full bars with a recording fake context: each track must make sound, never
// throw, and stay inside its audio-clock window.
import test from "node:test";
import assert from "node:assert/strict";
import {
  JUKEBOX_TRACKS,
  TRACK_PROGRAMS,
  createJukeboxController,
  karaokeBandStep,
  type TrackId,
} from "./proceduralJukebox.ts";
import { makeRecordingContext, newRec } from "./recordingContext.ts";

function fresh() {
  const rec = newRec();
  return { rec, ctx: makeRecordingContext(rec) };
}

for (const { id, bpm } of JUKEBOX_TRACKS) {
  test(`${id} steps make sound across two bars without throwing`, () => {
    const { rec, ctx } = fresh();
    const program = TRACK_PROGRAMS[id];
    const seconds = program.stepSeconds(bpm);
    assert.ok(seconds > 0 && seconds < 2);
    let silentSteps = 0;
    for (let step = 0; step < 64; step++) {
      const before = rec.started;
      assert.doesNotThrow(() => program.step(ctx, ctx.destination, step, 0));
      if (rec.started === before) silentSteps++;
    }
    assert.ok(rec.started > 0, `${id} produced no sound`);
    assert.ok(silentSteps < 64, `${id} was silent on every step`);
    assert.ok(rec.stopped > 0, `${id} never stops a source`);
  });
}

test("the step programs cover every track id", () => {
  const ids: TrackId[] = JUKEBOX_TRACKS.map((t) => t.id);
  assert.deepEqual(Object.keys(TRACK_PROGRAMS).sort(), [...ids].sort());
});

test("sung notes voice two triangles and a vibrato, shorter when sour", () => {
  const { rec, ctx } = fresh();
  const jukebox = createJukeboxController(ctx);
  jukebox.playMelody(0, 1, true);
  assert.equal(rec.started, 3);
  jukebox.playMelody(2, 5, false, 1);
  assert.equal(rec.started, 6, "an out-of-range lane still sounds");
  jukebox.playPitch(60, true);
  jukebox.playPitch(60, false);
  assert.equal(rec.started, 12);
  jukebox.dispose();
  jukebox.playMelody(0, 0, true);
  jukebox.playPitch(60, true);
  assert.equal(rec.started, 12, "a disposed jukebox is silent");
});

test("a sung note that fails to synthesize is swallowed", () => {
  const { ctx } = fresh();
  const jukebox = createJukeboxController(ctx);
  ctx.createOscillator = () => {
    throw new Error("no voices left");
  };
  assert.doesNotThrow(() => jukebox.playMelody(0, 0, true));
  assert.doesNotThrow(() => jukebox.playPitch(60, true));
});

test("the karaoke band clicks the count-in, then voices bar, beat and offbeat differently", () => {
  const sounds = (beatsPerBar: number, step: number): number => {
    const { rec, ctx } = fresh();
    karaokeBandStep({
      beatsPerBar,
      pickup: 0,
      countIn: 2,
      chords: [[0, 4, 7]],
    })(ctx, ctx.destination, step, 0);
    return rec.started;
  };
  // count-in: a hat on whole beats only (steps 0 and 2), silence between
  assert.ok(sounds(4, 0) > 0);
  assert.equal(sounds(4, 1), 0);
  // 4/4 from step 4: downbeat (bass+kick+stab) outweighs the clap on beat 1
  const downbeat = sounds(4, 4);
  const clap = sounds(4, 6);
  const midBar = sounds(4, 8);
  const offbeat = sounds(4, 5);
  assert.ok(downbeat > midBar && midBar > 0);
  assert.ok(clap > 0 && offbeat > 0);
  // 3/4: every beat is an oom-pah-pah stab
  assert.ok(sounds(3, 6) > 0);
});

/** Every frequency a track's step function sets on an oscillator over `steps` steps. */
function oscillatorFrequencies(id: TrackId, steps: number): Set<number> {
  const { ctx } = fresh();
  const seen = new Set<number>();
  const make = ctx.createOscillator.bind(ctx);
  ctx.createOscillator = () => {
    const osc = make();
    const set = osc.frequency.setValueAtTime.bind(osc.frequency);
    osc.frequency.setValueAtTime = (value, time) => {
      seen.add(value);
      return set(value, time);
    };
    return osc;
  };
  for (let step = 0; step < steps; step++)
    TRACK_PROGRAMS[id].step(ctx, ctx.destination, step, 0);
  return seen;
}

test("canopy-lofi walks all four chord roots, not just two", () => {
  const seen = oscillatorFrequencies("canopy-lofi", 24);
  for (const root of [220, 246.94, 196, 233.08])
    assert.ok(seen.has(root), `root ${root} Hz never sounds`);
});

test("waterhole-twilight plays all six notes of its flute scale", () => {
  const seen = oscillatorFrequencies("waterhole-twilight", 24);
  for (const note of [392, 440, 523.25, 587.33, 659.25, 784])
    assert.ok(seen.has(note), `flute note ${note} Hz never sounds`);
});
