// The derby horn and sale chime stay silent and never throw without Web Audio.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resetSharedAudioBusForTests } from "./audioBus.ts";
import { playDerbyHorn, playSaleChime } from "./cozyLoopsSound.ts";

test("derby horn and sale chime are silent without Web Audio", () => {
  resetSharedAudioBusForTests();
  assert.equal(playDerbyHorn(), false);
  assert.equal(playSaleChime(), false);
});
