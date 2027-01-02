// Unit tests for metalDetectorAudio pure mapping and safe no-audio behavior.
import assert from "node:assert/strict";
import test from "node:test";
import {
  pingFrequencyForBand,
  playDetectorPing,
  playDigProbe,
  playTreasureFound,
} from "./metalDetectorAudio.ts";

test("pingFrequencyForBand rises monotonically with proximity and silences none", () => {
  assert.equal(pingFrequencyForBand("none"), null);
  const faint = pingFrequencyForBand("faint");
  const warm = pingFrequencyForBand("warm");
  const strong = pingFrequencyForBand("strong");
  const target = pingFrequencyForBand("target");
  assert.ok(
    faint !== null && warm !== null && strong !== null && target !== null,
  );
  assert.ok(faint > 0 && warm > faint && strong > warm && target > strong);
});

test("audio cues safely no-op when Web Audio is unavailable in Node", () => {
  assert.doesNotThrow(() => {
    playDetectorPing("none");
    playDetectorPing("target");
    playDigProbe(true);
    playDigProbe(false);
    playTreasureFound(true);
    playTreasureFound(false);
  });
});
