// A tag round reads player coordinates updated in place by the room each frame.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  popOut,
  ROUND_SECONDS,
  roundScore,
} from "../../../../game/minigames/laserTag.ts";
import { prizeDesk } from "../../../ui/state/prizeDesk.ts";
import { createTagGame, laserTag, paintball } from "./session.ts";

test("the shot uses the latest position in the same frame-owned tuple", (t) => {
  const prizes = prizeDesk.get();
  t.after(() => prizeDesk.set(prizes));
  prizeDesk.set({ pending: null, queue: [] });

  const game = createTagGame(
    {
      cover: [{ x0: -1, x1: 1, z0: 2, z1: 3 }],
      rivals: [{ hide: [0, -1], peek: [0, 0] }],
    },
    "laser-tag",
    ["Cyan"],
    ["#4fe3ff"],
  );
  game.tick(1);
  game.fire(0);
  assert.equal(game.store.get().round.t, 0);
  assert.equal(game.store.get().shot, null);

  game.start();
  const at = game.you.at;
  const { seed } = game.store.get().round;
  let time = 0;
  while (!popOut(seed, 0, time).out) time += 0.1;
  game.tick(time);
  game.fire(0);
  assert.equal(game.store.get().shot?.result, "blocked");

  game.tick(0.5);
  at[0] = 2;
  at[1] = 0;
  game.fire(0);
  assert.equal(game.store.get().shot?.result, "tag");
  assert.equal(game.store.get().round.tags, 1);
  assert.equal(game.you.at, at);

  game.tick(ROUND_SECONDS);
  assert.equal(game.store.get().phase, "over");
  const pending = {
    game: "laser-tag",
    score: roundScore(game.store.get().round),
  };
  assert.deepEqual(prizeDesk.get().pending, pending);
  game.tick(ROUND_SECONDS);
  assert.deepEqual(prizeDesk.get().queue, []);
  game.leave();
  assert.equal(game.store.get().phase, "off");
  assert.equal(game.store.get().shot, null);
});

test("laser tag and paintball keep independent position tuples", () => {
  assert.notEqual(laserTag.you.at, paintball.you.at);
});
