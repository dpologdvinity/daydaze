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
  const { setWalkInVenue } = await import("../city/here.ts");
  const { WALK_INS } = await import("../../game/city/buildings/walkIns.ts");
  const { duetHooks, leave } =
    await import("../rooms/nightlife/karaoke/session.ts");
  const karaokeWalkIn = WALK_INS.find((w) => w.venue === "karaoke");
  assert.ok(karaokeWalkIn);
  const [kx, kz] = karaokeWalkIn.aperture.center;
  const [knx, knz] = karaokeWalkIn.aperture.normal;
  const inside = { x: kx - knx * 2, z: kz - knz * 2 };
  const outside = { x: kx + knx * 2, z: kz + knz * 2 };

  const session = onlineSession();
  assert.ok(session);
  const handlers = new Map<string, (p: never) => void>();
  const sent: { to: string; m: DuetMessage }[] = [];
  let sends = true;
  let currentRoom: { roomId: string; copy: number } = {
    roomId: "karaoke",
    copy: 1,
  };
  const remotePlayers = new Map<
    string,
    { name: string; next?: { x: number; z: number } }
  >([["pal", { name: "Pal", next: inside }]]);
  Object.assign(session, {
    room: () => currentRoom,
    sendGame: (to: string, data: string) => {
      const m = parseDuetMessage(data);
      assert.ok(m);
      sent.push({ to, m });
      return sends;
    },
    on: (ev: string, fn: (p: never) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    remotePlayers,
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
    currentRoom = { roomId: "karaoke", copy: 1 };
    setWalkInVenue(null);
    remotePlayers.set("pal", { name: "Pal", next: inside });
    duetAsk.set({ ask: null, asked: null, note: "" });
    karaoke.set({ phase: "off", duet: null });
    peerCard.set({ mutes: [] });
    sent.length = 0;
    sends = true;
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

  test("walk-in karaoke allows duets when both are inside and declines outside/leaving/stale invites", () => {
    reset();
    currentRoom = { roomId: "city", copy: 1 };
    setWalkInVenue("karaoke");
    const off = listenForDuets();

    // both inside walk-in Karaoke Loft: full handshake succeeds
    askToDuet("pal", "Pal");
    assert.equal(duetAsk.get().asked?.id, "pal");
    msg("pal", { k: "duet-yes" });
    assert.equal(karaoke.get().duet?.partner.id, "pal");
    leave();

    // peer on sidewalk: cannot initiate, incoming ask/accept declined
    remotePlayers.set("pal", { name: "Pal", next: outside });
    sent.length = 0;
    askToDuet("pal", "Pal");
    assert.equal(duetAsk.get().asked, null);
    assert.equal(sent.length, 0);

    msg("pal", { k: "duet-ask", song: "saints" });
    assert.equal(duetAsk.get().ask, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });

    duetAsk.set({ asked: { id: "pal", name: "Pal", song: "saints" } });
    msg("pal", { k: "duet-yes" });
    assert.equal(duetAsk.get().asked, null);
    assert.equal(karaoke.get().duet, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });

    // peer walks out while an ask is open: stale invite cleared on delta
    remotePlayers.set("pal", { name: "Pal", next: inside });
    msg("pal", { k: "duet-ask", song: "saints" });
    assert.equal(duetAsk.get().ask?.id, "pal");
    remotePlayers.set("pal", { name: "Pal", next: outside });
    fire("delta", { id: "pal" });
    assert.equal(duetAsk.get().ask, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });

    // local player leaves walk-in (unmount): pending ask clears
    remotePlayers.set("pal", { name: "Pal", next: inside });
    msg("pal", { k: "duet-ask", song: "saints" });
    assert.equal(duetAsk.get().ask?.id, "pal");
    off();
    assert.equal(duetAsk.get().ask, null);
  });

  test("outgoing invitations survive unrelated updates but cancel on venue exit", () => {
    reset();
    currentRoom = { roomId: "city", copy: 1 };
    setWalkInVenue("karaoke");
    const off = listenForDuets();
    sends = false;
    askToDuet("pal", "Pal");
    assert.equal(duetAsk.get().asked, null);
    sends = true;
    askToDuet("pal", "Pal");
    fire("delta", { id: "pal" });
    assert.equal(duetAsk.get().asked?.id, "pal");
    remotePlayers.set("pal", { name: "Pal", next: outside });
    fire("delta", { id: "other" });
    assert.equal(duetAsk.get().asked?.id, "pal");
    fire("delta", { id: "pal" });
    assert.equal(duetAsk.get().asked, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });

    remotePlayers.set("pal", { name: "Pal", next: inside });
    askToDuet("pal", "Pal");
    off();
    assert.equal(duetAsk.get().asked, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });
    const count = sent.length;
    off();
    assert.equal(sent.length, count);
    reset();
  });

  test("local player outside walk-in cannot ask or accept even if peer is inside", () => {
    reset();
    currentRoom = { roomId: "city", copy: 1 };
    setWalkInVenue(null);
    remotePlayers.set("pal", { name: "Pal", next: inside });
    const off = listenForDuets();

    askToDuet("pal", "Pal");
    assert.equal(duetAsk.get().asked, null);
    assert.equal(sent.length, 0);

    duetAsk.set({ ask: { id: "pal", name: "Pal", song: "saints" } });
    answerDuet(true);
    assert.equal(karaoke.get().duet, null);
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "duet-no" } });
    off();
  });
}
