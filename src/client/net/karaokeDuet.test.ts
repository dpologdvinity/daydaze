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
  const { duetAsk, listenForDuets, askToDuet } =
    await import("./karaokeDuet.ts");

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
}
