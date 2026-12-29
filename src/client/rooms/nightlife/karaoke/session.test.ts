// Tests for the Karaoke Loft's song session (session.ts): the count-in waiting
// for the mic and the band, the wall-clock fallback with no audio, grading what
// the singer sings, missed notes, the streak cheer, the prize at the end, and a
// duet's turns and part scores. The clock is stubbed so the tests step time.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import {
  CHEER_STREAK,
  duetHooks,
  karaoke,
  leave,
  mine,
  nextNote,
  partnerScored,
  reachedMic,
  singOn,
  songNow,
  songPick,
  start,
  startDuet,
  tick,
} from "./session.ts";

describe("karaoke session", () => {
  /** The stubbed performance.now(), in milliseconds. */
  let nowMs = 1_000_000;
  beforeEach(() => {
    nowMs = 1_000_000;
    mock.method(performance, "now", () => nowMs);
    prizeDesk.set({ pending: null, queue: [] });
    leave();
  });
  afterEach(() => {
    leave();
    mock.restoreAll();
    duetHooks.done = null;
  });

  /** Walks to the mic and waits out the audio wait: ends in the singing phase. */
  function singing() {
    start();
    reachedMic();
    nowMs += 2000;
    tick();
    assert.equal(karaoke.get().phase, "singing");
  }

  test("the count-in waits for the singer to reach the mic", () => {
    start();
    nowMs += 3000;
    tick();
    assert.equal(karaoke.get().phase, "cueing");
    // a paused scene never walks her there: the wait gives up
    nowMs += 7000;
    tick();
    assert.equal(karaoke.get().phase, "singing");
  });

  test("with no audio the chart runs on the wall clock after a short wait", () => {
    start();
    reachedMic();
    tick();
    assert.equal(karaoke.get().phase, "cueing");
    nowMs += 2000;
    tick();
    const s = karaoke.get();
    assert.equal(s.phase, "singing");
    assert.equal(s.clock, "wall");
    assert.ok(s.notes.length > 0);
    assert.equal(songNow(), nowMs / 1000);
    // reaching the mic does nothing while off
    leave();
    reachedMic();
    assert.equal(karaoke.get().atMic, false);
  });

  test("singing right on time scores, a streak cheers, and a wrong lane misses", () => {
    singing();
    singOn(0); // before the first note's time: graded, the lane may be wrong
    const first = karaoke.get().song.length;
    assert.equal(first, 1);
    // sing the next notes on time and in lane until a streak cheers
    let cheered = false;
    for (let i = 0; i < 40 && !cheered; i++) {
      const note = nextNote();
      assert.ok(note);
      nowMs = note.at * 1000;
      singOn(note.lane);
      cheered = karaoke.get().cheerAt > 0;
    }
    assert.ok(CHEER_STREAK > 0);
    assert.equal(cheered, true);
    // not singing: ignored
    leave();
    singOn(1);
    assert.equal(karaoke.get().song.length, 0);
  });

  test("notes nobody sang go by, and the last one ends the song and pays", () => {
    singing();
    for (let i = 0; i < 500 && karaoke.get().phase === "singing"; i++) {
      const note = nextNote();
      assert.ok(note);
      nowMs = (note.at + 1) * 1000;
      tick();
    }
    assert.equal(karaoke.get().phase, "over");
    assert.equal(prizeDesk.get().pending?.game, "karaoke");
    // nothing more to do once it's over
    tick();
    assert.equal(nextNote(), null);
  });

  test("a duet: your lines are yours, the partner's pass by, both parts score", () => {
    const done: number[] = [];
    duetHooks.done = (score) => void done.push(score);
    startDuet("lead", { id: "pal", name: "Pal" }, songPick.get().id);
    reachedMic();
    nowMs += 2000;
    tick();
    assert.equal(karaoke.get().phase, "singing");
    assert.equal(mine(0), true);
    partnerScored(5);
    assert.equal(karaoke.get().duet?.theirs, 5);
    let sawPartnerLine = false;
    for (let i = 0; i < 500 && karaoke.get().phase === "singing"; i++) {
      const note = nextNote();
      assert.ok(note);
      const index = karaoke.get().song.length;
      if (!mine(index)) {
        sawPartnerLine = true;
        // not yours to sing
        singOn(note.lane);
        assert.equal(karaoke.get().song.length, index);
      }
      nowMs = (note.at + 0.001) * 1000;
      if (mine(index)) singOn(note.lane);
      else tick();
    }
    assert.equal(sawPartnerLine, true);
    assert.equal(karaoke.get().phase, "over");
    assert.equal(done.length, 1);
    assert.equal(karaoke.get().duet?.mine, done[0]);
    assert.equal(prizeDesk.get().pending?.score, done[0] * 2);
    // a partner score with no duet changes nothing
    leave();
    partnerScored(3);
    assert.equal(karaoke.get().duet, null);
    assert.equal(mine(7), true);
  });
});
