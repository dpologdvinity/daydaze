// Tests for friend race relay handling, especially rival/asker disconnect
// cleanup (see online.harness.test.ts for why this runs in a child process).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import { carById } from "../../game/driving/roster.ts";
import { startCity } from "../../game/speedway/session.ts";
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
  const {
    raceFriend,
    listenForRaces,
    askToRace,
    answerRace,
    finishedFriendRace,
    raceResult,
  } = await import("./raceFriend.ts");
  const { peerCard } = await import("./peerCard.ts");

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

  test("an ask shows; a muted or mid-race one is declined", () => {
    reset();
    const off = listenForRaces();
    peerCard.set({ mutes: ["pal"] });
    msg("pal", { k: "race-ask", track: "neon-oval" });
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "race-no" } });
    peerCard.set({ mutes: [] });
    msg("pal", { k: "race-ask", track: "neon-oval" });
    assert.equal(raceFriend.get().ask?.name, "Pal");
    answerRace(false);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "race-no" } });
    // no ask on screen: nothing happens
    const count = sent.length;
    answerRace(true);
    assert.equal(sent.length, count);
    // mid-drive: declined, and you can't ask either
    const kart = carById("zip-kart");
    assert.ok(kart);
    driving.session = startCity(kart, "#ffffff", [0, 0], 0);
    msg("pal", { k: "race-ask", track: "neon-oval" });
    assert.equal(raceFriend.get().ask, null);
    askToRace("pal", "Pal", "neon-oval");
    assert.equal(raceFriend.get().note, "Finish this drive first.");
    peerCard.set({ mutes: [] });
    off();
  });

  test("accepting then the asker's go starts the race; a no or leave clears asks", () => {
    reset();
    const off = listenForRaces();
    msg("pal", { k: "race-ask", track: "neon-oval" });
    answerRace(true);
    msg("pal", {
      k: "race-go",
      track: "neon-oval",
      startAt: Date.now() + 3000,
    });
    assert.equal(raceFriend.get().rival?.id, "pal");
    assert.equal(driving.request, "race-friend");

    reset();
    askToRace("pal", "Pal", "neon-oval");
    msg("pal", { k: "race-no" });
    assert.equal(raceFriend.get().note, "Pal said not now.");
    raceFriend.set({ ask: { id: "pal", name: "Pal", track: "neon-oval" } });
    msg("pal", { k: "race-no" });
    assert.equal(raceFriend.get().ask, null);

    // asked, then the asker leaves
    askToRace("pal", "Pal", "neon-oval");
    fire("leave", "pal");
    assert.equal(raceFriend.get().asked, null);
    raceFriend.set({ ask: { id: "pal", name: "Pal", track: "neon-oval" } });
    fire("leave", "pal");
    assert.equal(raceFriend.get().ask, null);
    // someone else leaving changes nothing
    fire("leave", "stranger");
    // an unparseable message is ignored
    fire("game", { from: "pal", data: "nope" });
    off();
  });

  test("finishing sends your time, and the result names the winner", () => {
    reset();
    const off = listenForRaces();
    askToRace("pal", "Pal", "neon-oval");
    msg("pal", { k: "race-yes" });
    finishedFriendRace(61_000);
    assert.deepEqual(sent.at(-1), {
      to: "pal",
      m: { k: "race-done", ms: 61_000 },
    });
    assert.equal(raceResult(raceFriend.get()), null);
    msg("stranger", { k: "race-done", ms: 1 });
    assert.equal(raceFriend.get().theirs, null);
    msg("pal", { k: "race-done", ms: 62_500 });
    assert.equal(raceResult(raceFriend.get()), "You beat Pal by 1.50 s!");
    raceFriend.set({ theirs: 60_000 });
    assert.equal(raceResult(raceFriend.get()), "Pal won by 1.00 s.");
    raceFriend.set({ theirs: 61_000 });
    assert.equal(raceResult(raceFriend.get()), "A dead heat with Pal!");
    off();
  });
}
