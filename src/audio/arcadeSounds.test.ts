// Unit tests for Boardwalk Arcade cue mapping, cooldowns and Ogg assets.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { beforeEach, test } from "node:test";
import {
  ARCADE_COOLDOWNS,
  ARCADE_SOUND_IDS,
  SKEE_WIN_SCORE,
  playArcadeSound,
  resetArcadeCooldowns,
  skeeEndSound,
  skeeScoreSound,
} from "./arcadeSounds.ts";

beforeEach(() => {
  resetArcadeCooldowns();
});

test("skeeScoreSound distinguishes gutter, standard rings and bonus rings", () => {
  assert.equal(skeeScoreSound(0), "arcade-fail");
  assert.equal(skeeScoreSound(10), "arcade-coin");
  assert.equal(skeeScoreSound(20), "arcade-coin");
  assert.equal(skeeScoreSound(30), "arcade-coin");
  assert.equal(skeeScoreSound(40), "arcade-coin");
  assert.equal(skeeScoreSound(50), "arcade-bonus");
  assert.equal(skeeScoreSound(100), "arcade-bonus");
});

test("skeeEndSound picks win or game-over at the score threshold", () => {
  assert.equal(skeeEndSound(0), "arcade-gameover");
  assert.equal(skeeEndSound(SKEE_WIN_SCORE - 1), "arcade-gameover");
  assert.equal(skeeEndSound(SKEE_WIN_SCORE), "arcade-win");
  assert.equal(skeeEndSound(450), "arcade-win");
});

test("playArcadeSound enforces per-cue cooldowns without blocking other cues", () => {
  assert.equal(playArcadeSound("arcade-select", 0.5, 1000), true);
  assert.equal(
    playArcadeSound(
      "arcade-select",
      0.5,
      1000 + ARCADE_COOLDOWNS["arcade-select"] - 1,
    ),
    false,
  );
  // A different cue can still play immediately.
  assert.equal(playArcadeSound("arcade-hit", 0.6, 1010), true);
  // Once the cooldown elapses, the original cue plays again.
  assert.equal(
    playArcadeSound(
      "arcade-select",
      0.5,
      1000 + ARCADE_COOLDOWNS["arcade-select"],
    ),
    true,
  );
});

test("every arcade sound id has an encoded Ogg Opus asset on disk", () => {
  for (const id of ARCADE_SOUND_IDS) {
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      `missing public/audio/${id}.ogg`,
    );
  }
});
