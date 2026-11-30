// The songbook: melodies parse into notes and rests, 80+ public-domain songs in
// 15+ genres with unique ids, and each song sings on the band.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CREDITS } from "./credits.ts";
import { LANES, LEAD_IN } from "./karaokeGame.ts";
import {
  GENRES,
  MAX_SONG_NOTES,
  SONGS,
  bandCountIn,
  bandPlan,
  beatScale,
  parseMelody,
  songById,
  songChart,
} from "./karaokeSongs.ts";

test("a melody string reads as notes on beats, rests leaving gaps", () => {
  assert.deepEqual(parseMelody("C4/1 r/1 E4/0.5 F#4/0.5 Bb3/2"), [
    { beat: 0, midi: 60 },
    { beat: 2, midi: 64 },
    { beat: 2.5, midi: 66 },
    { beat: 3, midi: 58 },
  ]);
  assert.throws(() => parseMelody("H4/1"));
  assert.throws(() => parseMelody("C4/0"));
});

test("every song parses, has a unique id, and is singable", () => {
  const ids = new Set<string>();
  for (const song of SONGS) {
    assert.ok(!ids.has(song.id), `${song.id} twice`);
    ids.add(song.id);
    const notes = parseMelody(song.melody);
    assert.ok(notes.length >= 16, `${song.id}: ${notes.length} notes`);
    assert.ok(notes.length <= MAX_SONG_NOTES, song.id);
    for (const n of notes) assert.ok(n.midi >= 50 && n.midi <= 84, song.id);
  }
});

test("the songbook is big and wide: 80+ songs in 15+ genres, each public domain or Creative Commons", () => {
  assert.ok(SONGS.length >= 80, `${SONGS.length} songs`);
  assert.ok(new Set(SONGS.map((s) => s.genre)).size >= 15);
  for (const song of SONGS) {
    // published in 1929 or earlier: the US public domain, melody and words;
    // a later song must be a licensed recording (tested below)
    assert.ok(Number.isInteger(song.year), `${song.id}: no year`);
    if (!song.recording)
      assert.ok(song.year <= 1929, `${song.id}: ${song.year} is too recent`);
    assert.ok(song.composer.trim().length > 1, `${song.id}: no composer`);
    assert.ok(song.credit.trim().length > 1, `${song.id}: no credit`);
    // the picker's credit line gives a known author's year (when the tune was
    // written, which may be before it was first published)
    if (!song.composer.startsWith("Traditional") && !song.recording)
      assert.match(song.credit, /\b1[5-9]\d\d\b/, `${song.id}: credit`);
    assert.ok(song.title.trim().length > 1, song.id);
  }
});

test("every genre in the songbook has songs", () => {
  for (const genre of GENRES)
    assert.ok(
      SONGS.some((s) => s.genre === genre),
      `no ${genre} song`,
    );
});

test("blues and tango each have a real repertoire", () => {
  const count = (genre: string) =>
    SONGS.filter((s) => s.genre === genre).length;
  assert.ok(count("blues") >= 5, `${count("blues")} blues songs`);
  assert.ok(count("tango") >= 2, `${count("tango")} tangos`);
});

test("a song sings on the band's beat, at the multiple nearest its own tempo", () => {
  assert.equal(beatScale(108, 124), 1);
  assert.equal(beatScale(52, 124), 2);
  assert.equal(beatScale(168, 82), 0.5);
});

test("a song's chart follows its melody: rhythm on the band's beat, lanes by contour", () => {
  const song = songById("ode-to-joy");
  assert.ok(song);
  const span = 60 / 120;
  const notes = songChart(song, 120, 10, 10);
  const melody = parseMelody(song.melody);
  assert.equal(notes.length, melody.length);
  notes.forEach((n, i) => {
    const m = melody[i];
    assert.ok(m);
    assert.equal(n.pitch, m.midi);
    assert.ok(Math.abs(n.at - (10 + (LEAD_IN + m.beat) * span)) < 1e-9);
    assert.ok(n.lane >= 0 && n.lane < LANES);
  });
  // the lowest note (C4) is on the low lane, the highest (G4) on the high one
  const low = notes.find((n) => n.pitch === 60);
  const high = notes.find((n) => n.pitch === 67);
  assert.equal(low?.lane, 0);
  assert.equal(high?.lane, 2);
});

test("joining mid-track, the song starts on the band's next beat", () => {
  const song = songById("jingle-bells");
  assert.ok(song);
  // band started at 0 at 120 bpm (beat 0.5 s); now 3.2 s: next beat is 3.5
  const notes = songChart(song, 120, 0, 3.2);
  assert.ok(Math.abs((notes[0]?.at ?? 0) - (3.5 + LEAD_IN * 0.5)) < 1e-9);
});

test("the band harmonizes a song: its key from the melody, a chord per bar that fits", () => {
  const ode = songById("ode-to-joy");
  assert.ok(ode);
  const plan = bandPlan(ode);
  assert.equal(plan.tonic % 12, 0); // C major
  assert.equal(plan.minor, false);
  assert.equal(plan.beatsPerBar, 4);
  // bar 1 (E E F G) sits on C, bar 4 (E. D D) on G
  assert.deepEqual(plan.chords[0], [0, 4, 7]);
  assert.deepEqual(plan.chords[3], [7, 11, 2]);
  const green = songById("greensleeves");
  assert.ok(green);
  const minor = bandPlan(green);
  assert.equal(minor.tonic % 12, 9); // A minor
  assert.equal(minor.minor, true);
  for (const song of SONGS) {
    const p = bandPlan(song);
    assert.ok(p.chords.length >= 2, song.id);
    for (const c of p.chords) assert.equal(c.length, 3, song.id);
  }
});

test("every song's bars start on the band's eighth-note grid", () => {
  for (const song of SONGS) {
    const { pickup, beatsPerBar } = bandPlan(song);
    assert.ok(Number.isInteger(pickup * 2), `${song.id} pickup ${pickup}`);
    assert.ok(
      Number.isInteger(beatsPerBar * 2),
      `${song.id} bar ${beatsPerBar}`,
    );
  }
});

test("songs whose tune ends off the home note are banded in their real key", () => {
  const key = (id: string) => {
    const song = songById(id);
    assert.ok(song);
    const p = bandPlan(song);
    return [p.tonic % 12, p.minor];
  };
  assert.deepEqual(key("habanera"), [2, true]); // D minor
  assert.deepEqual(key("the-entertainer"), [0, false]); // C major
  assert.deepEqual(key("daisy-bell"), [0, false]); // C major
  assert.deepEqual(key("sakura"), [9, true]); // A, minor-ish
});

test("a recorded song's chart starts its melody at the file's offset after the count-in", () => {
  const song = songById("history-repeats");
  assert.ok(song?.recording);
  const span = 60 / song.bpm;
  const notes = songChart(song, song.bpm, 10);
  const first = parseMelody(song.melody)[0];
  assert.ok(first);
  assert.ok(
    Math.abs(
      (notes[0]?.at ?? 0) -
        (10 + LEAD_IN * span + song.recording.offset + first.beat * span),
    ) < 1e-9,
  );
});

test("every Creative Commons song is licensed, credited and has timed lyrics", () => {
  const recorded = SONGS.filter((s) => s.recording);
  assert.ok(recorded.length >= 3, `${recorded.length} recorded songs`);
  const credits = CREDITS.flatMap((g) => g.entries);
  for (const song of recorded) {
    const r = song.recording;
    assert.ok(r);
    // CC0, CC BY or CC BY-SA only: never NC or ND
    assert.match(r.license, /^CC(?:0 1\.0| BY(?:-SA)? [1-4]\.\d)$/, song.id);
    assert.match(r.url, /^https:\/\//, song.id);
    assert.ok(r.artist.trim(), `${song.id}: no artist`);
    assert.match(r.file, /^[a-z0-9-]+$/, song.id);
    assert.ok(r.offset >= 0, song.id);
    // the on-screen credit is the credits-screen entry, license and all
    const entry = credits.find((c) => c.url === r.url);
    assert.ok(entry, `${song.id}: not in src/game/credits.ts`);
    assert.equal(entry.author, r.artist, song.id);
    assert.equal(entry.license, r.license, song.id);
    assert.ok(entry.title.includes(song.title), song.id);
    // timed lyrics: in order, one line each, and nothing blank
    assert.ok(r.lyrics.length >= 8, `${song.id}: ${r.lyrics.length} lines`);
    r.lyrics.forEach((line, i) => {
      assert.ok(line.text.trim(), `${song.id}: blank line ${i}`);
      assert.ok(
        i === 0 || line.at > (r.lyrics[i - 1]?.at ?? 0),
        `${song.id}: line ${i} out of order`,
      );
    });
  }
});

test("a recorded song's band counts in to the melody's start when the file isn't playing", () => {
  const recorded = songById("history-repeats");
  assert.ok(recorded?.recording);
  // 2.04 s into the file is 2.72 beats at 80 bpm, rounded to the band's half beats
  assert.equal(bandCountIn(recorded, false), LEAD_IN + 2.5);
  // with the file playing, the file holds the offset itself
  assert.equal(bandCountIn(recorded, true), LEAD_IN);
  const plain = songById("ode-to-joy");
  assert.ok(plain);
  assert.equal(bandCountIn(plain, false), LEAD_IN);
});
