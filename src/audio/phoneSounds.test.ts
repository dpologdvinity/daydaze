// Unit tests for phone and message audio cues: foreground-only gating for
// incoming sounds, deduplication, cooldowns, preload, and toast progression.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PHONE_CUE_CONFIG,
  PHONE_SOUND_IDS,
  createPhoneAudioController,
  isNewToast,
} from "./phoneSounds.ts";

describe("phoneSounds", () => {
  it("plays incoming cues in the foreground with quiet UI gains", () => {
    const calls: Array<[string, number]> = [];
    const play = async (id: string, gain = 1) => {
      calls.push([id, gain]);
    };
    const ctrl = createPhoneAudioController();

    const played = ctrl.playCue("message-received", {
      play,
      now: () => 1000,
      isHidden: () => false,
    });
    assert.equal(played, true);
    assert.deepEqual(calls, [
      ["phone-message-received", PHONE_CUE_CONFIG["message-received"].gain],
    ]);
    assert.ok(calls[0][1] <= 0.4);
  });

  it("suppresses incoming cues when the tab is hidden", () => {
    const calls: Array<[string, number]> = [];
    const play = async (id: string, gain = 1) => {
      calls.push([id, gain]);
    };
    const ctrl = createPhoneAudioController();

    assert.equal(
      ctrl.playCue("message-received", {
        play,
        now: () => 1000,
        isHidden: () => true,
      }),
      false,
    );
    assert.equal(
      ctrl.playCue("notification", {
        play,
        now: () => 1000,
        isHidden: () => true,
      }),
      false,
    );
    assert.equal(calls.length, 0);
  });

  it("enforces per-cue cooldowns", () => {
    const calls: string[] = [];
    const play = async (id: string) => {
      calls.push(id);
    };
    const ctrl = createPhoneAudioController();

    assert.equal(
      ctrl.playCue("message-received", {
        play,
        now: () => 1000,
        isHidden: () => false,
      }),
      true,
    );
    assert.equal(
      ctrl.playCue("message-received", {
        play,
        now: () => 1200,
        isHidden: () => false,
      }),
      false,
    );
    assert.equal(
      ctrl.playCue("message-received", {
        play,
        now: () => 1450,
        isHidden: () => false,
      }),
      true,
    );
    assert.equal(calls.length, 2);
  });

  it("deduplicates identical incoming events within the dedup window", () => {
    const calls: string[] = [];
    const play = async (id: string) => {
      calls.push(id);
    };
    const ctrl = createPhoneAudioController();

    assert.equal(
      ctrl.playCue("message-received", {
        dedupKey: "peer-1:hey",
        play,
        now: () => 1000,
        isHidden: () => false,
      }),
      true,
    );
    // Past cooldown (400ms), still inside dedup window (2000ms)
    assert.equal(
      ctrl.playCue("message-received", {
        dedupKey: "peer-1:hey",
        play,
        now: () => 1600,
        isHidden: () => false,
      }),
      false,
    );
    // Different key plays once past cooldown
    assert.equal(
      ctrl.playCue("message-received", {
        dedupKey: "peer-1:hello",
        play,
        now: () => 1600,
        isHidden: () => false,
      }),
      true,
    );
    // Same key plays again after dedup window expires
    assert.equal(
      ctrl.playCue("message-received", {
        dedupKey: "peer-1:hey",
        play,
        now: () => 3100,
        isHidden: () => false,
      }),
      true,
    );
    assert.equal(calls.length, 3);
  });

  it("always lets outgoing user actions play even if hidden flag is true", () => {
    const calls: string[] = [];
    const play = async (id: string) => {
      calls.push(id);
    };
    const ctrl = createPhoneAudioController();

    assert.equal(
      ctrl.playCue("order", { play, now: () => 1000, isHidden: () => true }),
      true,
    );
    assert.equal(
      ctrl.playCue("message-sent", {
        play,
        now: () => 1000,
        isHidden: () => true,
      }),
      true,
    );
    assert.deepEqual(calls, ["phone-message-pop", "phone-message-sent"]);
  });

  it("preloads all registered phone sound ids", () => {
    let loaded: readonly string[] = [];
    const ctrl = createPhoneAudioController();
    ctrl.preload((ids) => {
      loaded = ids;
    });
    assert.deepEqual(loaded, PHONE_SOUND_IDS);
  });

  it("isNewToast ignores remounts, clears, and duplicate ids", () => {
    assert.equal(isNewToast(null, 5, 4), false);
    assert.equal(isNewToast("Order arrived", 4, 4), false);
    assert.equal(isNewToast("Order arrived", 3, 4), false);
    assert.equal(isNewToast("Order arrived", 5, 4), true);
  });
});
