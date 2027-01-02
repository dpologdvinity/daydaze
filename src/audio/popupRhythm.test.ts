// The plaza backing uses the shared music bus, distance and a single live beat.
import assert from "node:assert/strict";
import { test } from "node:test";
import { getSharedAudioBus } from "./audioBus.ts";
import { PopupRhythm } from "./popupRhythm.ts";
import { withRunningAudio } from "./recordingContext.ts";

test("silent when audio is unavailable or the listener is far away", () => {
  const rhythm = new PopupRhythm();
  rhythm.update("street-performer", 0, 0);
  rhythm.stop();
  withRunningAudio((rec) => {
    rhythm.update("street-performer", 0, 50);
    assert.equal(rec.started, 0);
    rhythm.stop();
  });
});

test("party adds a bass hit, skips repeated or missed beats, and restarts after cleanup", () => {
  withRunningAudio((rec) => {
    const rhythm = new PopupRhythm();
    rhythm.update("popup-party", 0, 0);
    assert.equal(rec.started, 2);
    rhythm.update("popup-party", 0.1, 15);
    assert.equal(rec.started, 2);
    rhythm.update("popup-party", 0.5, 0);
    assert.equal(rec.started, 3);
    rhythm.update("popup-party", 10, 100);
    assert.equal(rec.started, 3);
    rhythm.update("street-performer", 10, 0);
    assert.equal(rec.started, 4);
    rhythm.update("street-performer", 9, 0);
    assert.equal(rec.started, 4);
    rhythm.stop();
    rhythm.stop();
    rhythm.update("street-performer", 0, 0);
    assert.equal(rec.started, 5);
    rhythm.stop();
  });
});

test("suspended audio does not queue sounds for later playback", () => {
  withRunningAudio((rec) => {
    const ctx = getSharedAudioBus().getContext();
    assert.ok(ctx);
    Reflect.set(ctx, "state", "suspended");
    const rhythm = new PopupRhythm();
    rhythm.update("popup-party", 0, 0);
    rhythm.update("popup-party", 1, 0);
    assert.equal(rec.started, 0);
    Reflect.set(ctx, "state", "running");
    rhythm.update("popup-party", 1.5, 0);
    assert.equal(rec.started, 1);
    rhythm.stop();
  });
});
