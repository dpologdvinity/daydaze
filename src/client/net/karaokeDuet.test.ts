// Tests for karaoke duet relay handling: ensures a late duet-yes cannot
// replace a solo song started after asking (runs online in a child process).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import {
  encodeDuet,
  parseDuetMessage,
  type DuetMessage,
} from "../../game/karaoke/karaokeDuet.ts";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { karaoke } = await import("../rooms/nightlife/karaoke/session.ts");
  const { duetAsk, listenForDuets, askToDuet, answerDuet } =
    await import("./karaokeDuet.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { duetHooks, leave } =
    await import("../rooms/nightlife/karaoke/session.ts");

  const session = onlineSession();
  assert.ok(session);
  const handlers = new Map<string, (p: never) => void>();
  const sent: { to: string; m: DuetMessage }[] = [];
  Object.assign(session, {
    sendGame: (to: string, data: string) => {
      const m = parseDuetMessage(data);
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
  const msg = (from: string, m: DuetMessage) =>
    fire("game", { from, data: encodeDuet(m) });

  test("duet-yes declines when a solo song is already active", () => {
    duetAsk.set({ ask: null, asked: null, note: "" });
    karaoke.set({ phase: "off", duet: null });
    sent.length = 0;

    const off = listenForDuets();
    askToDuet("pal", "Pal");
    assert.equal(duetAsk.get().asked?.id, "pal");

    // Start a solo song before Pal answers.
    karaoke.set({ phase: "singing", duet: null });
    msg("pal", { k: "duet-yes" });

    assert.equal(duetAsk.get().asked, null);
    assert.equal(karaoke.get().phase, "singing");
    assert.equal(karaoke.get().duet, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });
    off();
  });

  test("duet-yes starts a duet when karaoke is idle", () => {
    duetAsk.set({ ask: null, asked: null, note: "" });
    karaoke.set({ phase: "off", duet: null });
    sent.length = 0;

    const off = listenForDuets();
    askToDuet("pal", "Pal");
    msg("pal", { k: "duet-yes" });

    assert.equal(duetAsk.get().asked, null);
    assert.equal(karaoke.get().duet?.partner.id, "pal");
    assert.equal(karaoke.get().duet?.role, "lead");
    off();
  });

  const reset = () => {
    duetAsk.set({ ask: null, asked: null, note: "" });
    karaoke.set({ phase: "off", duet: null });
    peerCard.set({ mutes: [] });
    sent.length = 0;
  };

  test("an ask shows, and yes starts the duet as the follow", () => {
    reset();
    const off = listenForDuets();
    msg("pal", { k: "duet-ask", song: "saints" });
    assert.deepEqual(duetAsk.get().ask, {
      id: "pal",
      name: "Pal",
      song: "saints",
    });
    answerDuet(true);
    assert.equal(karaoke.get().duet?.role, "follow");
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-yes" } });
    // no ask on screen: nothing happens
    answerDuet(true);
    // a partner's part arrives; your own part goes to them when the song ends
    msg("pal", { k: "duet-done", score: 12 });
    assert.equal(karaoke.get().duet?.theirs, 12);
    duetHooks.done?.(7);
    assert.deepEqual(sent.at(-1), {
      to: "pal",
      m: { k: "duet-done", score: 7 },
    });
    leave();
    // with no duet running, a stray done is ignored and the hook sends nothing
    sent.length = 0;
    duetHooks.done?.(1);
    assert.equal(sent.length, 0);
    off();
    assert.equal(duetHooks.done, null);
  });

  test("a muted or busy singer's ask is declined, and no declines", () => {
    reset();
    const off = listenForDuets();
    peerCard.set({ mutes: ["pal"] });
    msg("pal", { k: "duet-ask", song: "saints" });
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });
    assert.equal(duetAsk.get().ask, null);
    peerCard.set({ mutes: [] });
    karaoke.set({ phase: "singing", duet: null });
    msg("pal", { k: "duet-ask", song: "saints" });
    assert.equal(sent.length, 2);
    karaoke.set({ phase: "off", duet: null });
    msg("pal", { k: "duet-ask", song: "saints" });
    answerDuet(false);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });
    assert.equal(duetAsk.get().ask, null);
    off();
  });

  test("a yes while busy is declined; a no or a leave clears the ask", () => {
    reset();
    const off = listenForDuets();
    askToDuet("pal", "Pal");
    karaoke.set({ phase: "singing", duet: null });
    msg("pal", { k: "duet-yes" });
    assert.equal(duetAsk.get().asked, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });
    karaoke.set({ phase: "off", duet: null });

    askToDuet("pal", "Pal");
    msg("pal", { k: "duet-no" });
    assert.equal(duetAsk.get().note, "Pal said not now.");
    duetAsk.set({ ask: { id: "pal", name: "Pal", song: "saints" } });
    msg("pal", { k: "duet-no" });
    assert.equal(duetAsk.get().ask, null);

    duetAsk.set({ ask: { id: "pal", name: "Pal", song: "saints" } });
    fire("leave", "pal");
    assert.equal(duetAsk.get().ask, null);
    duetAsk.set({ asked: { id: "pal", name: "Pal", song: "saints" } });
    fire("leave", "pal");
    assert.equal(duetAsk.get().asked, null);
    // an unparseable message is ignored
    fire("game", { from: "pal", data: "nope" });
    off();
  });
}
