// Party store behavior over a stubbed room relay: invites, answers, leaving,
// following the leader and the leader's trips. Runs online in a child process
// (see online.harness.test.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import {
  encodeParty,
  parsePartyMessage,
  type PartyMessage,
} from "../../game/social/party.ts";
import type { RoomId } from "../../game/rooms.ts";

runOnlineChild(import.meta.url);

if (!IN_ONLINE_CHILD) {
  // offline (the shared test process): the party is inert and sends nothing
  test("offline, listening is a no-op and invites go nowhere", async () => {
    const { party, listenForParty, inviteToParty, beforeTravel } =
      await import("./party.ts");
    listenForParty(() => {})();
    inviteToParty("pal", "Pal");
    assert.deepEqual(party.get().asked, []);
    assert.equal(await beforeTravel("city"), undefined);
  });
}

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession, joinCopy } = await import("./session.ts");
  const { friends } = await import("./friends.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { party, listenForParty, inviteToParty, answerParty, leaveParty } =
    await import("./party.ts");
  const { beforeTravel } = await import("./party.ts");

  const session = onlineSession();
  assert.ok(session);
  const handlers = new Map<string, (p: never) => void>();
  const sent: { to: string; m: PartyMessage }[] = [];
  const switched: number[] = [];
  let me = "me";
  let sendOk = true;
  let roomNow: RoomId | null = null;
  let picked: number | null = 7;
  /** Runs while pickCopy is awaited, so a test can change the party mid-await. */
  let duringPick: (() => void) | null = null;
  const mate = { id: "pal", name: "Pal", room: null };
  Object.assign(session, {
    identity: () => ({ id: me, name: "Me" }),
    sendGame: (to: string, data: string) => {
      const m = parsePartyMessage(data);
      assert.ok(m);
      sent.push({ to, m });
      return sendOk;
    },
    on: (ev: string, fn: (p: never) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    room: () => (roomNow ? { roomId: roomNow, copy: 1 } : null),
    switchCopy: async (c: number) => {
      switched.push(c);
    },
    pickCopy: async () => {
      duringPick?.();
      return picked;
    },
    friends: async () => ({
      ok: true,
      value: {
        friends: [mate, { id: "ghost", name: "Ghost", room: null }],
        incoming: [],
        sent: [],
      },
    }),
    remotePlayers: new Map([["pal", { name: "Pal Name" }]]),
  });
  const fire = (ev: string, p: unknown) => {
    const fn = handlers.get(ev);
    if (fn) Reflect.apply(fn, undefined, [p]);
  };
  const msg = (from: string, m: PartyMessage) =>
    fire("game", { from, data: encodeParty(m) });
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
  const go: RoomId[] = [];

  const reset = () => {
    party.set({
      leader: null,
      members: [],
      invite: null,
      asked: [],
      going: null,
      note: "",
    });
    peerCard.set({ mutes: [] });
    friends.set({ list: null });
    sent.length = 0;
    switched.length = 0;
    go.length = 0;
    me = "me";
    sendOk = true;
    roomNow = null;
    picked = 7;
    joinCopy.room = null;
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  test("an invite from a friend shows with the name from the room", async () => {
    reset();
    const off = listenForParty((r) => go.push(r));
    msg("pal", { k: "party-invite" });
    await tick();
    assert.deepEqual(party.get().invite, { id: "pal", name: "Pal Name" });
    off();
    assert.equal(handlers.size, 0);
  });

  test("an invite from a friend who left the room is named Guest", async () => {
    reset();
    listenForParty(() => {});
    msg("ghost", { k: "party-invite" });
    await tick();
    assert.equal(party.get().invite?.name, "Guest");
  });

  test("invites from strangers, muted players and busy members are refused", async () => {
    reset();
    listenForParty(() => {});
    msg("stranger", { k: "party-invite" });
    await tick();
    assert.equal(party.get().invite, null);
    assert.equal(sent.at(-1)?.m.k, "party-leave");

    peerCard.set({ mutes: ["pal"] });
    msg("pal", { k: "party-invite" });
    await tick();
    assert.equal(party.get().invite, null);
    assert.equal(sent.length, 2);

    peerCard.set({ mutes: [] });
    party.set({ leader: "other" });
    msg("pal", { k: "party-invite" });
    await tick();
    assert.equal(party.get().invite, null);
    assert.equal(sent.length, 3);
  });

  test("malformed relay data is ignored", () => {
    reset();
    listenForParty(() => {});
    fire("game", { from: "pal", data: "nope" });
    assert.equal(sent.length, 0);
  });

  test("inviting asks once and a join makes you the leader", () => {
    reset();
    listenForParty(() => {});
    inviteToParty("pal", "Pal");
    inviteToParty("pal", "Pal");
    assert.equal(sent.length, 1);
    assert.deepEqual(ids(party.get().asked), ["pal"]);
    msg("pal", { k: "party-join" });
    const s = party.get();
    assert.equal(s.leader, "me");
    assert.deepEqual(ids(s.members), ["pal"]);
    assert.deepEqual(s.asked, []);
    assert.equal(s.note, "Pal joined your party.");
    // already a member: no second invite
    inviteToParty("pal", "Pal");
    assert.equal(sent.length, 1);
  });

  test("a failed send leaves nobody asked", () => {
    reset();
    sendOk = false;
    inviteToParty("pal", "Pal");
    assert.deepEqual(party.get().asked, []);
  });

  test("a join nobody asked for, or to another leader, is refused", () => {
    reset();
    listenForParty(() => {});
    msg("pal", { k: "party-join" });
    assert.equal(sent.at(-1)?.m.k, "party-leave");
    party.set({ asked: [{ id: "pal", name: "Pal" }], leader: "other" });
    msg("pal", { k: "party-join" });
    assert.equal(sent.length, 2);
    assert.equal(party.get().leader, "other");
  });

  test("a full party turns away a join and drops the ask", () => {
    reset();
    listenForParty(() => {});
    const members = Array.from({ length: 7 }, (_, i) => ({
      id: `m${i}`,
      name: `M${i}`,
    }));
    party.set({
      leader: "me",
      members,
      asked: [{ id: "pal", name: "Pal" }],
    });
    msg("pal", { k: "party-join" });
    assert.equal(sent.at(-1)?.m.k, "party-leave");
    assert.deepEqual(party.get().asked, []);
    assert.equal(party.get().members.length, 7);
    inviteToParty("late", "Late");
    assert.equal(party.get().note, "Your party is full.");
  });

  test("only the leader invites", () => {
    reset();
    party.set({ leader: "boss", members: [{ id: "boss", name: "Boss" }] });
    inviteToParty("pal", "Pal");
    assert.equal(party.get().note, "Only the party's leader can invite.");
    assert.equal(sent.length, 0);
  });

  test("answering yes joins the inviter's party; no declines", () => {
    reset();
    answerParty(true);
    assert.equal(sent.length, 0);
    party.set({ invite: { id: "pal", name: "Pal" } });
    sendOk = false;
    answerParty(true);
    assert.deepEqual(party.get().invite, { id: "pal", name: "Pal" });
    sendOk = true;
    answerParty(true);
    assert.equal(party.get().leader, "pal");
    assert.equal(party.get().note, "You're in Pal's party.");
    reset();
    party.set({ invite: { id: "pal", name: "Pal" } });
    answerParty(false);
    assert.equal(party.get().invite, null);
    assert.equal(sent.at(-1)?.m.k, "party-leave");
  });

  test("leave messages clear invites, asks and members", () => {
    reset();
    listenForParty(() => {});
    party.set({ invite: { id: "pal", name: "Pal" } });
    msg("pal", { k: "party-leave" });
    assert.equal(party.get().invite, null);

    party.set({ asked: [{ id: "pal", name: "Pal" }] });
    msg("pal", { k: "party-leave" });
    assert.equal(party.get().note, "Pal said not now.");

    party.set({
      leader: "me",
      members: [
        { id: "pal", name: "Pal" },
        { id: "kit", name: "Kit" },
      ],
    });
    msg("pal", { k: "party-leave" });
    assert.equal(party.get().leader, "me");
    assert.equal(party.get().note, "Pal left the party.");
    fire("leave", "kit");
    assert.equal(party.get().leader, null);
    assert.deepEqual(party.get().members, []);

    // a follower: the leader leaving breaks the party up
    party.set({ leader: "boss", members: [{ id: "boss", name: "Boss" }] });
    msg("boss", { k: "party-leave" });
    assert.equal(party.get().note, "The party broke up.");
    assert.equal(party.get().leader, null);
  });

  test("the leader going ahead is not a leave while you follow", () => {
    reset();
    listenForParty(() => {});
    party.set({
      leader: "boss",
      members: [{ id: "boss", name: "Boss" }],
      going: { room: "city", copy: 2 },
    });
    fire("leave", "boss");
    assert.equal(party.get().leader, "boss");
  });

  test("leaving tells every member", () => {
    reset();
    party.set({
      leader: "me",
      members: [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
    });
    leaveParty();
    assert.deepEqual(
      sent.map((s) => s.to),
      ["a", "b"],
    );
    assert.equal(party.get().note, "You left the party.");
  });

  test("a go from the leader travels, or switches copy in the same room", () => {
    reset();
    listenForParty((r) => go.push(r));
    // not following: ignored
    msg("boss", { k: "party-go", room: "city", copy: 3 });
    assert.deepEqual(go, []);
    party.set({ leader: "boss", members: [{ id: "boss", name: "Boss" }] });
    // someone other than the leader: ignored
    msg("imp", { k: "party-go", room: "city", copy: 3 });
    assert.deepEqual(go, []);
    msg("boss", { k: "party-go", room: "city", copy: 3 });
    assert.deepEqual(go, ["city"]);
    assert.equal(joinCopy.copy, 3);
    assert.deepEqual(party.get().going, { room: "city", copy: 3 });
    roomNow = "city";
    msg("boss", { k: "party-go", room: "city", copy: 4 });
    assert.deepEqual(switched, [4]);
    assert.equal(party.get().going, null);
  });

  test("a go into an 18+ room is declined while the age gate is closed", () => {
    reset();
    listenForParty(() => go.push("city"));
    party.set({ leader: "boss", members: [{ id: "boss", name: "Boss" }] });
    msg("boss", { k: "party-go", room: "green-haze", copy: 1 });
    assert.deepEqual(go, []);
    assert.equal(sent.at(-1)?.m.k, "party-leave");
    assert.equal(party.get().leader, null);
    assert.match(party.get().note, /couldn't follow/);
  });

  test("beforeTravel: followers take the leader's copy or leave", async () => {
    reset();
    assert.equal(await beforeTravel("city"), undefined);
    party.set({
      leader: "boss",
      members: [{ id: "boss", name: "Boss" }],
      going: { room: "city", copy: 5 },
    });
    assert.equal(await beforeTravel("city"), 5);
    assert.equal(party.get().going, null);
    // heading elsewhere alone leaves the party
    assert.equal(await beforeTravel("city"), undefined);
    assert.equal(party.get().leader, null);
    assert.equal(sent.at(-1)?.to, "boss");
  });

  test("beforeTravel: a leader picks a copy and tells members", async () => {
    reset();
    party.set({ leader: "me", members: [{ id: "pal", name: "Pal" }] });
    assert.equal(await beforeTravel("apartment"), undefined);
    assert.equal(party.get().note, "Your party waits outside.");
    picked = null;
    assert.equal(await beforeTravel("city"), undefined);
    assert.equal(sent.length, 0);
    picked = 9;
    assert.equal(await beforeTravel("city"), 9);
    assert.deepEqual(sent[0], {
      to: "pal",
      m: { k: "party-go", room: "city", copy: 9 },
    });
    party.set({ members: [] });
    assert.equal(await beforeTravel("city"), undefined);
  });

  test("beforeTravel: tells the members the party has now, not when it started waiting", async () => {
    reset();
    party.set({ leader: "me", members: [{ id: "pal", name: "Pal" }] });
    duringPick = () => party.set({ members: [{ id: "late", name: "Late" }] });
    picked = 4;
    assert.equal(await beforeTravel("city"), 4);
    duringPick = null;
    assert.deepEqual(
      sent.map((s) => s.to),
      ["late"],
    );
  });

  test("without an id nobody leads", () => {
    reset();
    me = "";
    Object.assign(session, { identity: () => null });
    listenForParty(() => {});
    party.set({ asked: [{ id: "pal", name: "Pal" }] });
    msg("pal", { k: "party-join" });
    assert.equal(party.get().leader, null);
  });

  test("an invite is declined if you join another party during refreshFriends", async () => {
    reset();
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const origFriends = session.friends;
    Object.assign(session, {
      friends: async () => {
        await gate;
        return origFriends.call(session);
      },
    });
    try {
      listenForParty(() => {});
      msg("pal", { k: "party-invite" });
      // Join another party while refreshFriends is still in flight.
      party.set({ leader: "boss" });
      release();
      await tick();
      assert.equal(party.get().invite, null);
      assert.equal(party.get().leader, "boss");
      assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "party-leave" } });
    } finally {
      Object.assign(session, { friends: origFriends });
    }
  });

  test("an invite is declined if another invite or mute lands during refreshFriends", async () => {
    reset();
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const origFriends = session.friends;
    Object.assign(session, {
      friends: async () => {
        await gate;
        return origFriends.call(session);
      },
    });
    try {
      listenForParty(() => {});
      msg("pal", { k: "party-invite" });
      party.set({ invite: { id: "ghost", name: "Ghost" } });
      release();
      await tick();
      assert.deepEqual(party.get().invite, { id: "ghost", name: "Ghost" });
      assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "party-leave" } });
    } finally {
      Object.assign(session, { friends: origFriends });
    }
  });

  test("a duplicate invite from your new leader does not send party-leave", async () => {
    reset();
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const origFriends = session.friends;
    Object.assign(session, {
      friends: async () => {
        await gate;
        return origFriends.call(session);
      },
    });
    try {
      listenForParty(() => {});
      msg("pal", { k: "party-invite" });
      // Accept an earlier invite from pal while the second refresh is in flight.
      party.set({ leader: "pal", members: [{ id: "pal", name: "Pal" }] });
      release();
      await tick();
      assert.equal(party.get().leader, "pal");
      assert.equal(party.get().invite, null);
      assert.equal(sent.length, 0);
    } finally {
      Object.assign(session, { friends: origFriends });
    }
  });
}
