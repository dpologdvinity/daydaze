// Tests the curling session's frame result, phase transitions and prize handoff.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  endScore,
  STONES,
  type Slide,
} from "../../../../game/minigames/curling.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import { curling, leave, press, start, tick } from "./curling.ts";

test("a frame returns the moving stone and settles each throw once", (t) => {
  const prizes = prizeDesk.get();
  t.after(() => {
    leave();
    prizeDesk.set(prizes);
  });
  prizeDesk.set({ pending: null, queue: [] });
  const result: Slide = { x: 0, z: 0, speed: 0, stopped: false };
  assert.equal(tick(0, result), null);

  let now = 100;
  start(now);
  press(now, "weight");
  assert.equal(curling.get().phase, "aim");
  assert.equal(tick(now, result), null);

  for (let i = 0; i < STONES; i++) {
    press(now + 100, "aim");
    press(now + 450);
    assert.equal(curling.get().phase, "sliding");
    press(now + 700, "sliding");
    assert.deepEqual(curling.get().sweeps, [0.25]);
    assert.equal(tick(now + 900, result), result);
    assert.ok(result.speed > 0);
    assert.equal(curling.get().end.stones.length, i);

    now += 45_000;
    assert.equal(tick(now, result), null);
    assert.equal(tick(now, result), null);
    assert.equal(curling.get().end.stones.length, i + 1);
    assert.equal(curling.get().phase, i + 1 === STONES ? "over" : "aim");
    if (i + 1 < STONES) assert.equal(prizeDesk.get().pending, null);
  }

  assert.deepEqual(prizeDesk.get().pending, {
    game: "curling",
    score: endScore(curling.get().end),
  });
  assert.deepEqual(prizeDesk.get().queue, []);
  start(now + 1);
  assert.deepEqual(curling.get().end.stones, []);
});
