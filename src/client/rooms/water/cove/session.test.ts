// Tests for the Siren Song client session: verifies that completing a round
// keeps the final player note glowing until litUntil expires.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { current } from "../../../../game/minigames/sirenSong.ts";
import { leave, singShell, siren, start, tick } from "./session.ts";

describe("siren song session", () => {
  it("keeps the round-completing note lit until litUntil", () => {
    leave();
    start(0);
    // Advance past LEAD_MS and the first note so the session moves to "sing".
    tick(2000);
    const s1 = siren.get();
    assert.equal(s1.phase, "sing");
    const phrase = current(s1.song);
    assert.equal(phrase.length, 1);

    // Sing the round-completing note at t = 2500.
    singShell(2500, phrase[0]);
    const s2 = siren.get();
    assert.equal(s2.phase, "listen");
    assert.equal(s2.lit, phrase[0]);

    // Before litUntil (2800), tick must keep it lit.
    tick(2700);
    assert.equal(siren.get().lit, phrase[0]);

    // After litUntil, tick clears the glow before the next phrase starts.
    tick(2850);
    assert.equal(siren.get().lit, -1);

    leave();
  });
});
