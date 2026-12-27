// Apartment visits over a stubbed session: your own place, a friend's, being
// bounced, and the layout and close-code listeners. Online suite: see
// online.harness.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import { DEFAULT_HOME } from "../../game/home/home.ts";
import { DEFAULT_LOOK } from "../../game/avatar/look.ts";
import { CLOSE_CODES } from "../../net/networkProtocol.ts";

runOnlineChild(import.meta.url);

if (!IN_ONLINE_CHILD) {
  test("offline, entering and listening do nothing", async () => {
    const { enterApartment, listenForHomes, homeVisit, visitFriend, endVisit } =
      await import("./home.ts");
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    listenForHomes()();
    endVisit();
    assert.equal(homeVisit.get().owner, null);
    visitFriend({ id: "f", name: "F" });
    assert.equal(homeVisit.get().owner?.id, "f");
    endVisit();
    assert.deepEqual(homeVisit.get(), {
      owner: null,
      home: null,
      bounced: false,
      note: "",
    });
  });
}

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { homeVisit, enterApartment, listenForHomes, visitFriend, endVisit } =
    await import("./home.ts");
  const session = onlineSession();
  assert.ok(session);

  type Outcome =
    { ok: true; copy: number } | { ok: false; reason: "locked" | "network" };
  let self: { id: string } | null = { id: "me" };
  let outcome: Outcome = { ok: true, copy: 1 };
  const entered: string[] = [];
  const sentHomes: unknown[] = [];
  const handlers = new Map<string, (p: unknown) => void>();
  Object.assign(session, {
    identity: () => self,
    enterHome: async (id: string) => {
      entered.push(id);
      return outcome;
    },
    sendHome: (h: unknown) => sentHomes.push(h),
    on: (ev: string, fn: (p: unknown) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
  });
  const reset = () => {
    homeVisit.set({ owner: null, home: null, bounced: false, note: "" });
    self = { id: "me" };
    outcome = { ok: true, copy: 1 };
    entered.length = 0;
    sentHomes.length = 0;
  };

  test("your own place is joined and your layout sent", async () => {
    reset();
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    assert.deepEqual(entered, ["me"]);
    assert.deepEqual(sentHomes, [DEFAULT_HOME]);
  });

  test("a failed join of your own place sends nothing", async () => {
    reset();
    outcome = { ok: false, reason: "network" };
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    assert.deepEqual(sentHomes, []);
    assert.equal(homeVisit.get().bounced, false);
  });

  test("without an identity nothing is joined", async () => {
    reset();
    self = null;
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    assert.deepEqual(entered, []);
  });

  test("visiting a friend joins theirs without sending your layout", async () => {
    reset();
    visitFriend({ id: "pal", name: "Pal" });
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    assert.deepEqual(entered, ["pal"]);
    assert.deepEqual(sentHomes, []);
    assert.equal(homeVisit.get().bounced, false);
  });

  test("a locked door bounces you with a reason; other failures too", async () => {
    reset();
    visitFriend({ id: "pal", name: "Pal" });
    outcome = { ok: false, reason: "locked" };
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    assert.equal(homeVisit.get().bounced, true);
    assert.equal(homeVisit.get().owner, null);
    assert.match(homeVisit.get().note, /Pal's door is locked/);

    visitFriend({ id: "pal", name: "Pal" });
    outcome = { ok: false, reason: "network" };
    await enterApartment(DEFAULT_HOME, DEFAULT_LOOK);
    assert.match(homeVisit.get().note, /Couldn't get to Pal's place/);
  });

  test("a visited home's layout is validated; your own is ignored", () => {
    reset();
    const off = listenForHomes();
    handlers.get("home")?.({ junk: true });
    assert.equal(homeVisit.get().home, null);
    visitFriend({ id: "pal", name: "Pal" });
    handlers.get("home")?.({ junk: true });
    assert.deepEqual(homeVisit.get().home, { ...DEFAULT_HOME, furniture: [] });
    off();
    assert.equal(handlers.size, 0);
  });

  test("the owner locking up sends visitors out", () => {
    reset();
    listenForHomes();
    handlers.get("closeCode")?.(CLOSE_CODES.closed);
    assert.equal(homeVisit.get().bounced, false);
    visitFriend({ id: "pal", name: "Pal" });
    handlers.get("closeCode")?.(CLOSE_CODES.left);
    assert.equal(homeVisit.get().bounced, false);
    handlers.get("closeCode")?.(CLOSE_CODES.closed);
    assert.equal(homeVisit.get().bounced, true);
    assert.match(homeVisit.get().note, /Pal locked up/);
  });

  test("ending a visit clears it, once", () => {
    reset();
    visitFriend({ id: "pal", name: "Pal" });
    endVisit();
    assert.equal(homeVisit.get().owner, null);
    endVisit();
    assert.equal(homeVisit.get().bounced, false);
  });
}
