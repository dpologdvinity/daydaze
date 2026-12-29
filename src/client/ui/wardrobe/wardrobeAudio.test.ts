// Tests for wardrobe sound cues and rapid-selection cooldown throttling.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import type { OneShotId } from "../../../audio/soundIds.ts";
import {
  EQUIP_COOLDOWN_MS,
  SAVE_COOLDOWN_MS,
  WARDROBE_EQUIP_GAIN,
  WARDROBE_SAVE_GAIN,
  WARDROBE_SOUND_IDS,
  playWardrobeEquip,
  playWardrobeSave,
  preloadWardrobeSounds,
  resetWardrobeAudioCooldown,
} from "./wardrobeAudio.ts";

beforeEach(() => {
  resetWardrobeAudioCooldown();
});

test("preloadWardrobeSounds preloads both wardrobe one-shots", () => {
  const loaded: OneShotId[] = [];
  preloadWardrobeSounds((ids) => loaded.push(...ids));
  assert.deepEqual(loaded, WARDROBE_SOUND_IDS);
});

test("playWardrobeEquip plays once and throttles rapid selections", () => {
  const calls: Array<[OneShotId, number]> = [];
  const play = (id: OneShotId, gain: number) => {
    calls.push([id, gain]);
  };

  assert.equal(playWardrobeEquip(1000, play), true);
  assert.equal(playWardrobeEquip(1000 + EQUIP_COOLDOWN_MS - 1, play), false);
  assert.equal(playWardrobeEquip(1000 + EQUIP_COOLDOWN_MS, play), true);

  assert.deepEqual(calls, [
    ["wardrobe-equip", WARDROBE_EQUIP_GAIN],
    ["wardrobe-equip", WARDROBE_EQUIP_GAIN],
  ]);
});

test("playWardrobeSave plays once and throttles rapid saves", () => {
  const calls: Array<[OneShotId, number]> = [];
  const play = (id: OneShotId, gain: number) => {
    calls.push([id, gain]);
  };

  assert.equal(playWardrobeSave(2000, play), true);
  assert.equal(playWardrobeSave(2000 + SAVE_COOLDOWN_MS - 1, play), false);
  assert.equal(playWardrobeSave(2000 + SAVE_COOLDOWN_MS, play), true);

  assert.deepEqual(calls, [
    ["wardrobe-save", WARDROBE_SAVE_GAIN],
    ["wardrobe-save", WARDROBE_SAVE_GAIN],
  ]);
});

test("equip and save cooldowns are independent", () => {
  const calls: Array<[OneShotId, number]> = [];
  const play = (id: OneShotId, gain: number) => {
    calls.push([id, gain]);
  };

  assert.equal(playWardrobeEquip(3000, play), true);
  assert.equal(playWardrobeSave(3000, play), true);
  assert.deepEqual(calls, [
    ["wardrobe-equip", WARDROBE_EQUIP_GAIN],
    ["wardrobe-save", WARDROBE_SAVE_GAIN],
  ]);
});
