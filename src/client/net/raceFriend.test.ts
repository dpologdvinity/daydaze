// Tests for friend race relay handling, especially rival/asker disconnect
// cleanup (see online.harness.test.ts for why this runs in a child process).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import {
  encodeRace,
  parseRaceMessage,
  type RaceMessage,
} from "../../game/speedway/friendRace.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { driving } = await import("../world/driving.ts");
  const { raceFriend, listenForRaces, askToRace, answerRace } =
    await import("./raceFriend.ts");

  const session = onlineSession();
  assert.ok(session);
  const handlers = new Map<string, (p: never) => void>();
  const sent: { to: string; m: RaceMessage }[] = [];
  Object.assign(session, {
    sendGame: (to: string, data: string) => {
      const m = parseRaceMessage(data);
      assert.ok(m);
      sent.push({ to, m });
      return true;
    },
    on: (ev: string, fn: (p: never) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    remotePlayers: new Map([["pal", { name: "Pal" }]]),
  });
  const fire = (ev: string, p: unknown) => {
    const fn = handlers.get(ev);
    if (fn) Reflect.apply(fn, undefined, [p]);
  };
  const msg = (from: string, m: RaceMessage) =>
    fire("game", { from, data: encodeRace(m) });

  const reset = () => {
    driving.session = null;
    driving.friendRace = null;
    driving.request = null;
    raceFriend.set({
      ask: null,
      asked: null,
      rival: null,
      mine: null,
      theirs: null,
      note: "",
    });
    sent.length = 0;
  };

  test("leaving mid-race clears rival, scores, friendRace and sets a note", () => {
    reset();
    const off = listenForRaces();
    askToRace("pal", "Pal", "neon-oval");
    msg("pal", { k: "race-yes" });
    assert.equal(raceFriend.get().rival?.id, "pal");
    assert.ok(driving.friendRace);

    fire("leave", "pal");
    assert.equal(raceFriend.get().rival, null);
    assert.equal(raceFriend.get().mine, null);
    assert.equal(raceFriend.get().theirs, null);
    assert.equal(driving.friendRace, null);
    assert.match(raceFriend.get().note, /Pal left the race/);
    off();
  });

  test("asker leaving after you accepted clears accepted so later race-go is ignored", () => {
    reset();
    const off = listenForRaces();
    msg("pal", { k: "race-ask", track: "neon-oval" });
    answerRace(true);
    assert.match(raceFriend.get().note, /Waiting for Pal/);

    fire("leave", "pal");
    assert.equal(raceFriend.get().note, "");

    msg("pal", {
      k: "race-go",
      track: "neon-oval",
      startAt: Date.now() + 3000,
    });
    assert.equal(raceFriend.get().rival, null);
    assert.equal(driving.friendRace, null);
    off();
  });
}
