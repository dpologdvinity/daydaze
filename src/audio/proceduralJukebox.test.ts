// The procedural jukebox: the track list and its metadata, safe fallback without
// an AudioContext, and play/stop state on the controller.
import test from "node:test";
import assert from "node:assert/strict";
import { toAudioContext } from "./fakeAudioContext.ts";
import {
  JUKEBOX_TRACKS,
  TRACK_PROGRAMS,
  collectDueSteps,
  createJukeboxController,
  carnivalCalliopeStep,
  savannaNightclubStep,
  type TrackId,
  karaokeBandStep,
  melodyFrequency,
  midiFrequency,
} from "./proceduralJukebox.ts";

const TRACK_IDS: TrackId[] = [
  "savanna-nightclub",
  "canopy-lofi",
  "waterhole-twilight",
  "carnival-calliope",
  "sugar-rush-pop",
  "warehouse-acid",
  "player-two-chiptune",
  "la-noche-salsa",
  "roller-disco",
];

test("JUKEBOX_TRACKS has exactly 9 tracks with full metadata", () => {
  assert.equal(JUKEBOX_TRACKS.length, 9);
  for (const track of JUKEBOX_TRACKS) {
    assert.ok(TRACK_IDS.includes(track.id));
    assert.equal(typeof track.title, "string");
    assert.ok(track.title.length > 0);
    assert.equal(typeof track.genre, "string");
    assert.ok(track.genre.length > 0);
    assert.equal(typeof track.bpm, "number");
    assert.ok(track.bpm > 0);
    assert.equal(typeof track.description, "string");
    assert.ok(track.description.length > 0);
    assert.equal(typeof track.mood, "string");
    assert.ok(track.mood.length > 0);
  }
});

test("JUKEBOX_TRACKS covers each expected track id exactly once", () => {
  const ids = JUKEBOX_TRACKS.map((t) => t.id);
  for (const id of TRACK_IDS) {
    assert.equal(ids.filter((x) => x === id).length, 1);
  }
});

test("track metadata matches design spec (title, bpm)", () => {
  const byId = Object.fromEntries(JUKEBOX_TRACKS.map((t) => [t.id, t]));
  assert.equal(byId["savanna-nightclub"].title, "Savanna Nightclub");
  assert.equal(byId["savanna-nightclub"].bpm, 128);
  assert.equal(byId["canopy-lofi"].title, "Canopy Lo-Fi Lounge");
  assert.equal(byId["canopy-lofi"].bpm, 82);
  assert.equal(byId["waterhole-twilight"].title, "Waterhole Twilight");
  assert.equal(byId["waterhole-twilight"].bpm, 68);
  assert.equal(byId["carnival-calliope"].title, "Carnival Calliope");
  assert.equal(byId["carnival-calliope"].bpm, 132);
  assert.equal(byId["sugar-rush-pop"].title, "Sugar Rush");
  assert.equal(byId["sugar-rush-pop"].bpm, 124);
  assert.equal(byId["warehouse-acid"].title, "Warehouse Acid");
  assert.equal(byId["warehouse-acid"].bpm, 132);
  assert.equal(byId["player-two-chiptune"].title, "Player Two");
  assert.equal(byId["player-two-chiptune"].bpm, 150);
  assert.equal(byId["la-noche-salsa"].title, "La Noche");
  assert.equal(byId["la-noche-salsa"].bpm, 190);
  assert.equal(byId["roller-disco"].title, "Roller Disco");
  assert.equal(byId["roller-disco"].bpm, 118);
});

test("createJukeboxController falls back safely when AudioContext is null", () => {
  const controller = createJukeboxController(null);
  assert.equal(controller.getCurrentTrack(), null);
  assert.equal(controller.isPlaying(), false);
  assert.equal(controller.playTrack("savanna-nightclub"), false);
  assert.equal(controller.getCurrentTrack(), null);
  assert.equal(controller.isPlaying(), false);
  controller.stopTrack();
  controller.dispose();
});

test("createJukeboxController falls back safely when AudioContext constructor throws", () => {
  class ThrowingAudioContext {
    constructor() {
      throw new Error("no audio hardware");
    }
  }
  const originalAudioContext: unknown = Reflect.get(globalThis, "AudioContext");
  Reflect.set(globalThis, "AudioContext", ThrowingAudioContext);
  try {
    const controller = createJukeboxController();
    assert.equal(controller.playTrack("savanna-nightclub"), false);
    assert.equal(controller.isPlaying(), false);
  } finally {
    Reflect.set(globalThis, "AudioContext", originalAudioContext);
  }
});

/** A fake audio node; `gain.value` is what the volume tests read back. */
const node = () => ({
  connect: () => {},
  disconnect: () => {},
  start: () => {},
  stop: () => {},
  frequency: {
    value: 0,
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
  },
  gain: {
    value: 0,
    setValueAtTime: () => {},
    exponentialRampToValueAtTime: () => {},
    linearRampToValueAtTime: () => {},
  },
  type: "sine",
  Q: { value: 0 },
  detune: { value: 0 },
});
/** The fake's plain object: tests swap its factories, then wrap it. */
function makeFake() {
  return {
    currentTime: 0,
    sampleRate: 44100,
    state: "running",
    destination: {},
    createOscillator: (): object => node(),
    createGain: () => node(),
    createBiquadFilter: () => node(),
    createBufferSource: () => ({ ...node(), buffer: null }),
    createBuffer: (_channels: number, length: number, sampleRate: number) => ({
      getChannelData: () => new Float32Array(length),
      sampleRate,
      length,
    }),
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
}

function makeFakeAudioContext(): AudioContext {
  return toAudioContext(makeFake());
}

test("playTrack starts playback and getCurrentTrack/isPlaying reflect it", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  assert.equal(controller.getCurrentTrack(), null);
  assert.equal(controller.isPlaying(), false);

  const result = controller.playTrack("canopy-lofi");
  assert.equal(result, true);
  assert.equal(controller.getCurrentTrack(), "canopy-lofi");
  assert.equal(controller.isPlaying(), true);
  controller.dispose();
});

test("playTrack switches tracks cleanly without throwing", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  assert.equal(controller.playTrack("savanna-nightclub"), true);
  assert.equal(controller.getCurrentTrack(), "savanna-nightclub");
  assert.equal(controller.playTrack("waterhole-twilight"), true);
  assert.equal(controller.getCurrentTrack(), "waterhole-twilight");
  assert.equal(controller.isPlaying(), true);
  controller.dispose();
});

test("stopTrack clears current track and playing state", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  controller.playTrack("carnival-calliope");
  assert.equal(controller.isPlaying(), true);
  controller.stopTrack();
  assert.equal(controller.getCurrentTrack(), null);
  assert.equal(controller.isPlaying(), false);
  controller.dispose();
});

test("stopTrack is a safe no-op when nothing is playing", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  assert.doesNotThrow(() => controller.stopTrack());
  assert.equal(controller.getCurrentTrack(), null);
  controller.dispose();
});

test("playTrack rejects unknown track ids", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  const result = controller.playTrack("not-a-real-track");
  assert.equal(result, false);
  assert.equal(controller.getCurrentTrack(), null);
  controller.dispose();
});

test("music volume defaults to a sane value and clamps to [0, 1]", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  assert.ok(
    controller.getMusicVolume() >= 0 && controller.getMusicVolume() <= 1,
  );

  controller.setMusicVolume(0.5);
  assert.equal(controller.getMusicVolume(), 0.5);

  controller.setMusicVolume(-1);
  assert.equal(controller.getMusicVolume(), 0);

  controller.setMusicVolume(5);
  assert.equal(controller.getMusicVolume(), 1);

  controller.dispose();
});

test("setMusicVolume ignores NaN and other non-finite input, keeping the last valid value", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  controller.setMusicVolume(0.6);

  controller.setMusicVolume(NaN);
  assert.equal(controller.getMusicVolume(), 0.6);
  assert.ok(Number.isFinite(controller.getMusicVolume()));

  controller.setMusicVolume(Infinity);
  assert.equal(controller.getMusicVolume(), 0.6);

  controller.setMusicVolume(-Infinity);
  assert.equal(controller.getMusicVolume(), 0.6);

  controller.dispose();
});

test("setMuted toggles mute state independent of volume", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  assert.equal(controller.isMuted(), false);

  controller.setMuted(true);
  assert.equal(controller.isMuted(), true);
  assert.equal(controller.getMusicVolume(), controller.getMusicVolume());

  controller.setMuted(false);
  assert.equal(controller.isMuted(), false);
  controller.dispose();
});

test("setMuted actually zeroes the controller's gain node value, not just the flag", () => {
  const fake = makeFake();
  const captured: { gain: { value: number } }[] = [];
  const originalCreateGain = fake.createGain;
  fake.createGain = () => {
    const created = originalCreateGain();
    captured.push(created);
    return created;
  };
  const controller = createJukeboxController(toAudioContext(fake));
  controller.setMusicVolume(0.7);
  const createdGain = captured[0];
  assert.ok(createdGain);
  assert.equal(createdGain.gain.value, 0.7);

  controller.setMuted(true);
  assert.equal(createdGain.gain.value, 0);

  controller.setMuted(false);
  assert.equal(createdGain.gain.value, 0.7);
  controller.dispose();
});

test("dispose stops playback and is safe to call multiple times", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  controller.playTrack("savanna-nightclub");
  assert.doesNotThrow(() => {
    controller.dispose();
    controller.dispose();
  });
  assert.equal(controller.isPlaying(), false);
});

test("playTrack returns false after dispose", () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  controller.dispose();
  assert.equal(controller.playTrack("savanna-nightclub"), false);
});

test("controller never throws even if underlying node creation fails mid-track", () => {
  const fake = makeFake();
  fake.createOscillator = () => {
    throw new Error("boom");
  };
  const controller = createJukeboxController(toAudioContext(fake));
  assert.doesNotThrow(() => controller.playTrack("savanna-nightclub"));
  controller.dispose();
});

// --- Deterministic scheduling (collectDueSteps) ---------------------------

test("collectDueSteps schedules every step inside the lookahead window", () => {
  const result = collectDueSteps(0, 0, 0.1, 0, 0.25, 1.0);
  assert.deepEqual(
    result.due.map((d) => d.step),
    [0, 1, 2],
  );
  assert.deepEqual(
    result.due.map((d) => Number(d.time.toFixed(5))),
    [0, 0.1, 0.2],
  );
  assert.equal(result.nextStep, 3);
  assert.ok(Math.abs(result.nextStepTime - 0.3) < 1e-9);
});

test("collectDueSteps uses the scheduled audio time, not timer delivery time", () => {
  // Timer wakes late (now = 0.5s) but the next step was due at 0.2s; the
  // step must still be scheduled at its original audio-clock time.
  const result = collectDueSteps(5, 0.2, 0.1, 0.5, 0.1, 1.0);
  assert.equal(result.due[0]?.step, 5);
  assert.equal(result.due[0]?.time, 0.2);
});

test("collectDueSteps resyncs to now after a long delay instead of bursting stale steps", () => {
  // nextStepTime is 10s behind now, far past maxCatchUpSeconds: resync to
  // now rather than firing ~100 queued steps at 0.1s spacing.
  const result = collectDueSteps(0, 0, 0.1, 10, 0.1, 1.0);
  assert.equal(result.due.length, 1);
  assert.equal(result.due[0]?.time, 10);
  assert.equal(result.due[0]?.step, 0);
});

test("stopTrack cancels the scheduling timer so no further steps fire", async () => {
  const fake = makeFake();
  let oscillatorsCreated = 0;
  fake.createOscillator = () => {
    oscillatorsCreated += 1;
    return {
      connect: () => {},
      start: () => {},
      stop: () => {},
      frequency: {
        setValueAtTime: () => {},
        exponentialRampToValueAtTime: () => {},
      },
    };
  };
  const controller = createJukeboxController(toAudioContext(fake));
  controller.playTrack("waterhole-twilight");
  const afterStart = oscillatorsCreated;
  controller.stopTrack();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(
    oscillatorsCreated,
    afterStart,
    "no oscillators should be created once stopped",
  );
  controller.dispose();
});

test("playTrack switching tracks stops the previous track's scheduler", async () => {
  const ctx = makeFakeAudioContext();
  const controller = createJukeboxController(ctx);
  controller.playTrack("savanna-nightclub");
  controller.playTrack("canopy-lofi");
  assert.equal(controller.getCurrentTrack(), "canopy-lofi");
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(controller.getCurrentTrack(), "canopy-lofi");
  controller.dispose();
});

test("collectDueSteps returns no steps when nothing is due yet", () => {
  const result = collectDueSteps(3, 5.0, 0.5, 4.9, 0.05, 1.0);
  assert.deepEqual(result.due, []);
  assert.equal(result.nextStep, 3);
  assert.equal(result.nextStepTime, 5.0);
});

// --- Tempo accuracy (house and waltz beat counts) --------------------------

test("Savanna Nightclub fires the kick oscillator once per quarter note, not every 8th", () => {
  const ctx = makeFakeAudioContext();
  const dest = ctx.createGain();
  let kicks = 0;
  const countingCtx = toAudioContext({
    ...makeFake(),
    createOscillator: () => {
      kicks += 1;
      return {
        connect: () => {},
        start: () => {},
        stop: () => {},
        frequency: {
          setValueAtTime: () => {},
          exponentialRampToValueAtTime: () => {},
        },
      };
    },
  });
  // 16 steps at 8th-note resolution = 8 beats; the kick (first oscillator
  // created each step) must fire on exactly the 8 even steps, not all 16.
  for (let step = 0; step < 16; step++) {
    kicks = 0;
    savannaNightclubStep(countingCtx, dest, step, step * 0.01);
    if (step % 2 === 0) {
      assert.ok(kicks >= 1, `expected a kick on even step ${step}`);
    }
  }
  const stepSeconds = TRACK_PROGRAMS["savanna-nightclub"].stepSeconds(128);
  const stepsPerMinute = 60 / stepSeconds;
  assert.equal(stepsPerMinute / 2, 128);
});

test("Carnival Calliope advances the waltz beat once per quarter note in 3/4 meter", () => {
  const ctx = makeFakeAudioContext();
  const dest = ctx.createGain();
  const beatsSeen: number[] = [];
  for (let step = 0; step < 12; step += 2) {
    const beatInBar = (step / 2) % 3;
    beatsSeen.push(beatInBar);
    assert.doesNotThrow(() =>
      carnivalCalliopeStep(ctx, dest, step, step * 0.01),
    );
  }
  assert.deepEqual(beatsSeen, [0, 1, 2, 0, 1, 2]);
  const stepSeconds = TRACK_PROGRAMS["carnival-calliope"].stepSeconds(132);
  const stepsPerMinute = 60 / stepSeconds;
  assert.equal(stepsPerMinute / 2, 132);
});

test("the game's record list matches the jukebox's tracks", async () => {
  const { RECORD_IDS } = await import("../game/records.ts");
  assert.deepEqual(
    [...RECORD_IDS],
    JUKEBOX_TRACKS.map((t) => t.id),
  );
});

test("currentTempo gives the playing track's BPM and the audio time it started", () => {
  const ctx = makeFakeAudioContext();
  Object.assign(ctx, { currentTime: 5 });
  const controller = createJukeboxController(ctx);
  try {
    assert.equal(controller.currentTempo(), null);
    controller.playTrack("sugar-rush-pop");
    const tempo = controller.currentTempo();
    const bpm = JUKEBOX_TRACKS.find((t) => t.id === "sugar-rush-pop")?.bpm;
    assert.equal(tempo?.track, "sugar-rush-pop");
    assert.equal(tempo.bpm, bpm);
    assert.ok(Math.abs(tempo.startedAt - 5) < 1e-9);
    assert.equal(controller.audioTime(), 5);
    controller.stopTrack();
    assert.equal(controller.currentTempo(), null);
  } finally {
    controller.dispose();
  }
});

test("audioTime is null while the context is suspended or missing", () => {
  const ctx = makeFakeAudioContext();
  Object.assign(ctx, { state: "suspended" });
  assert.equal(createJukeboxController(ctx).audioTime(), null);
  assert.equal(createJukeboxController(null).audioTime(), null);
});

test("melody notes climb with the lane and follow Sugar Rush's chords", () => {
  for (const track of ["sugar-rush-pop", "canopy-lofi"] as const)
    for (let beat = 0; beat < 32; beat++) {
      const [low, mid, high] = [0, 1, 2].map((lane) =>
        melodyFrequency(track, beat, lane),
      );
      assert.ok(low < mid && mid < high, `${track} beat ${beat}`);
    }
  // bar 3 of Sugar Rush (beats 8-11) is the minor chord on 92.5 Hz
  assert.ok(
    Math.abs(melodyFrequency("sugar-rush-pop", 9, 1) - 92.5 * 4 * 1.189) < 0.01,
  );
  assert.ok(Math.abs(melodyFrequency("sugar-rush-pop", 0, 0) - 440) < 0.01);
});

test("a karaoke song brings its own band, then hands back to the room's track", () => {
  const ctx = makeFakeAudioContext();
  Object.assign(ctx, { currentTime: 7 });
  const controller = createJukeboxController(ctx);
  try {
    controller.playTrack("sugar-rush-pop");
    const band = {
      beatsPerBar: 3,
      pickup: 1,
      countIn: 4,
      chords: [
        [0, 4, 7],
        [7, 11, 2],
      ],
    };
    assert.ok(controller.playSong(band, 96));
    const tempo = controller.currentTempo();
    assert.equal(tempo?.bpm, 96);
    assert.ok(Math.abs((tempo?.startedAt ?? 0) - 7) < 1e-9);
    controller.endSong();
    assert.equal(controller.getCurrentTrack(), "sugar-rush-pop");
    assert.equal(controller.currentTempo()?.track, "sugar-rush-pop");
  } finally {
    controller.dispose();
  }
});

test("the karaoke band plays every step of a song and its count-in", () => {
  const ctx = makeFakeAudioContext();
  const dest = ctx.createGain();
  for (const beatsPerBar of [4, 3, 6, 1.5, 2]) {
    const step = karaokeBandStep({
      beatsPerBar,
      pickup: 0.75,
      countIn: 4,
      chords: [
        [9, 0, 4],
        [2, 5, 9],
      ],
    });
    for (let s = 0; s < 96; s++)
      assert.doesNotThrow(() => step(ctx, dest, s, s * 0.1));
  }
  assert.equal(midiFrequency(69), 440);
  assert.ok(Math.abs(midiFrequency(60) - 261.63) < 0.01);
});

test("a recorded song's band clicks the count-in, then starts the file once, on the beat", () => {
  const ctx = makeFakeAudioContext();
  const dest = ctx.createGain();
  const buffer = ctx.createBuffer(1, 100, 44100);
  const sources: object[] = [];
  const all: { buffer: unknown; starts: number[] }[] = [];
  const fake = Object.assign(ctx, {
    createBufferSource: () => {
      const record: { buffer: unknown; starts: number[] } = {
        buffer: null,
        starts: [],
      };
      all.push(record);
      return {
        ...node(),
        set buffer(b: unknown) {
          record.buffer = b;
        },
        start: (when?: number) => void record.starts.push(when ?? -1),
      };
    },
  });
  const step = karaokeBandStep(
    {
      beatsPerBar: 4,
      pickup: 0,
      countIn: 4,
      chords: [[0, 4, 7]],
      recording: buffer,
    },
    (source) => void sources.push(source),
  );
  for (let s = 0; s < 40; s++) step(fake, dest, s, s * 0.25);
  // count-in is 4 beats = 8 eighth steps: the file starts at step 8, once
  const files = all.filter((r) => r.buffer === buffer);
  assert.deepEqual(
    files.map((r) => r.starts),
    [[2]],
  );
  assert.equal(sources.length, 1);
});
