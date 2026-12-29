// Unit tests for volleyball session audio cues (volleySession.ts).
// Covers serves, clean hits (dig, rally, kill), missed swings (early & timeout),
// net contacts, point resets, match over, and listener restoration.

import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { VolleyContact } from "../../../audio/volleyballAudio.ts";
import { prizeDesk } from "../../ui/state/prizeDesk.ts";
import {
  leave,
  press,
  setVolleyAudio,
  start,
  tick,
  volley,
} from "./volleySession.ts";

describe("volleySession audio cues", () => {
  const cues: { kind: VolleyContact; level: number }[] = [];
  let savedPending: ReturnType<typeof prizeDesk.get>["pending"] = null;
  let savedQueue: ReturnType<typeof prizeDesk.get>["queue"] = [];

  beforeEach(() => {
    const desk = prizeDesk.get();
    savedPending = desk.pending;
    savedQueue = desk.queue;
    prizeDesk.set({ pending: null, queue: [] });
    cues.length = 0;
    setVolleyAudio((kind, level) => {
      cues.push({ kind, level });
    });
    leave();
  });

  afterEach(() => {
    leave();
    setVolleyAudio();
    prizeDesk.set({ pending: savedPending, queue: savedQueue });
  });

  it("cues a serve on start", () => {
    start(1000, "volleyball");
    assert.equal(volley.get().phase, "incoming");
    assert.deepEqual(cues, [{ kind: "serve", level: 0.95 }]);
  });

  it("cues clean dig, rally spike, opponent return, and kill", () => {
    start(0, "volleyball");
    cues.length = 0;

    // Perfect dig at arrives -> sets up spike with one clean hit cue.
    const digAt = volley.get().arrives;
    press(digAt, "incoming");
    assert.equal(volley.get().phase, "incoming");
    assert.equal(volley.get().match.touch, "spike");
    assert.deepEqual(cues, [{ kind: "hit", level: 0.7 }]);

    // Good (not perfect) spike -> rally, flies back to opponents.
    cues.length = 0;
    const spikeAt = volley.get().arrives;
    press(spikeAt + 120, "incoming");
    assert.equal(volley.get().phase, "away");
    assert.deepEqual(cues, [{ kind: "hit", level: 0.85 }]);

    // After AWAY pause, opponent hits it back.
    cues.length = 0;
    tick(spikeAt + 120 + 950);
    assert.equal(volley.get().phase, "incoming");
    assert.equal(volley.get().match.touch, "dig");
    assert.deepEqual(cues, [{ kind: "hit", level: 0.75 }]);

    // Clean dig then perfect spike -> kill.
    const dig2 = volley.get().arrives;
    press(dig2, "incoming");
    cues.length = 0;
    const spike2 = volley.get().arrives;
    press(spike2, "incoming");
    assert.equal(volley.get().phase, "between");
    assert.equal(volley.get().match.you, 1);
    assert.deepEqual(cues, [{ kind: "hit", level: 1 }]);
  });

  it("cues miss on early dig and on late timeout, then serves on point reset", () => {
    start(0, "volleyball");
    cues.length = 0;

    // Early dig -> shanked miss.
    press(volley.get().since + 10, "incoming");
    assert.equal(volley.get().phase, "between");
    assert.equal(volley.get().flight?.shot, "miss");
    assert.deepEqual(cues, [{ kind: "miss", level: 0.8 }]);

    // Point reset after BETWEEN pause -> new serve.
    cues.length = 0;
    tick(volley.get().since + 1450);
    assert.equal(volley.get().phase, "incoming");
    assert.equal(volley.get().match.them, 1);
    assert.deepEqual(cues, [{ kind: "serve", level: 0.95 }]);

    // Timeout (no swing) -> late miss.
    cues.length = 0;
    tick(volley.get().arrives + 450);
    assert.equal(volley.get().phase, "between");
    assert.equal(volley.get().flight?.shot, "miss");
    assert.deepEqual(cues, [{ kind: "miss", level: 0.8 }]);
  });

  it("cues net contact when a mistimed spike reaches the net", () => {
    start(0, "volleyball");
    press(volley.get().arrives, "incoming"); // clean dig -> now spike
    cues.length = 0;

    // Early spike -> into the net; cue waits until the flight hits the net.
    press(volley.get().since + 10, "incoming");
    const flight = volley.get().flight;
    assert.equal(volley.get().phase, "between");
    assert.equal(flight?.shot, "net");
    assert.equal(cues.length, 0);

    if (!flight) throw new Error("expected net flight");
    const hitAt = flight.at + flight.seconds * 1000;
    tick(hitAt - 1);
    assert.equal(cues.length, 0);

    tick(hitAt);
    assert.deepEqual(cues, [{ kind: "net", level: 0.85 }]);

    // Subsequent ticks during the same flight do not replay the net cue.
    tick(hitAt + 100);
    assert.deepEqual(cues, [{ kind: "net", level: 0.85 }]);
  });

  it("ignores stale press and stops serving when the match ends, then restarts on press", () => {
    start(0, "volleyball");
    cues.length = 0;

    // Stale `seen` phase is ignored.
    press(volley.get().arrives, "between");
    assert.equal(cues.length, 0);

    // Lose 7 points to reach match over.
    for (let i = 0; i < 7; i++) {
      press(volley.get().since + 10, "incoming");
      tick(volley.get().since + 1450);
    }
    assert.equal(volley.get().phase, "over");
    assert.equal(cues[cues.length - 1]?.kind, "miss");

    // Pressing again restarts the match with a serve.
    cues.length = 0;
    press(99999);
    assert.equal(volley.get().phase, "incoming");
    assert.deepEqual(cues, [{ kind: "serve", level: 0.95 }]);
  });
});
