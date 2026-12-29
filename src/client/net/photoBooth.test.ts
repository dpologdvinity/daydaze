// Photo booth online session tests: duplicate/replayed invitations stay closed
// and both portrait appearances freeze before dressing-room edits can diverge.
// Runs online in a child process (see online.harness.test.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_BODY } from "../../game/avatar/body.ts";
import { DEFAULT_LOOK, type Look } from "../../game/avatar/look.ts";
import {
  BOOTH_APPROACH,
  encodeBooth,
  parseBooth,
  type BoothMessage,
} from "../../game/avatar/photoBooth.ts";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";

runOnlineChild(import.meta.url);

if (!IN_ONLINE_CHILD) {
  test("offline, photo booth listening is a no-op", async () => {
    const { listenForBooth } = await import("./photoBooth.ts");
    const off = listenForBooth();
    off();
  });
}

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { booth } = await import("./photoBoothStore.ts");
  const {
    answerBooth,
    boothProximity,
    closeBooth,
    finishBooth,
    inviteBooth,
    listenForBooth,
    chooseBoothPose,
    leaveBoothRoom,
    readyBooth,
    startSoloBooth,
    tickBooth,
  } = await import("./photoBooth.ts");

  const session = onlineSession();
  assert.ok(session);

  const handlers = new Map<
    string,
    (payload: { from: string; data: string }) => void
  >();
  const sent: { to: string; m: BoothMessage }[] = [];
  const remotePlayers = new Map<
    string,
    {
      name?: string;
      look?: Look;
      next?: { x: number; z: number };
    }
  >();

  // flipped off by tests that need a relay send to fail
  let sendOk = true;
  Object.assign(session, {
    room: () => ({ roomId: "amusement-park", copy: 1 }),
    remotePlayers,
    sendGame: (to: string, data: string) => {
      const m = parseBooth(data);
      assert.ok(m);
      sent.push({ to, m });
      return sendOk;
    },
    on: (ev: string, fn: (payload: { from: string; data: string }) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
  });

  /** Fires a non-game session event (leave, status) at its handler. */
  const emit = (ev: string, payload: unknown) => {
    const fn = handlers.get(ev);
    assert.ok(fn);
    Reflect.apply(fn, undefined, [payload]);
  };
  const emitGame = (from: string, message: BoothMessage) => {
    const fn = handlers.get("game");
    assert.ok(fn);
    fn({ from, data: encodeBooth(message) });
  };

  const lookA: Look = { ...DEFAULT_LOOK, skin: "#f3d4c4" };
  const lookB: Look = { ...DEFAULT_LOOK, skin: "#8b5a3c" };
  const lookC: Look = { ...DEFAULT_LOOK, skin: "#c99b84" };
  const bodyA = { ...DEFAULT_BODY, height: 40 };
  const bodyB = { ...DEFAULT_BODY, height: 75 };

  function resetState() {
    sent.length = 0;
    remotePlayers.clear();
    remotePlayers.set("peer-1", {
      name: "Alex",
      look: structuredClone(lookB),
      next: { x: BOOTH_APPROACH[0], z: BOOTH_APPROACH[1] },
    });
    booth.set({ near: false, open: false, session: null, note: "" });
    boothProximity(true);
  }

  test("replayed invitation after declining does not reopen or re-send cancel", () => {
    resetState();
    const self = { look: structuredClone(lookA), body: { ...bodyA } };
    const off = listenForBooth(() => self);

    emitGame("peer-1", { k: "booth-invite", id: "declined-1", body: bodyB });
    assert.equal(booth.get().open, true);
    assert.equal(booth.get().session?.id, "declined-1");

    answerBooth(false, self.look, self.body);
    assert.equal(booth.get().session, null);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].m.k, "booth-cancel");

    // Delayed duplicate invite must stay closed without sending another cancel.
    emitGame("peer-1", { k: "booth-invite", id: "declined-1", body: bodyB });
    assert.equal(booth.get().session, null);
    assert.equal(booth.get().open, false);
    assert.equal(sent.length, 1);

    // A brand new session ID from the same peer still works.
    emitGame("peer-1", { k: "booth-invite", id: "fresh-2", body: bodyB });
    assert.equal(booth.get().session?.id, "fresh-2");
    off();
  });

  test("replayed invitation after completing a session does not reopen", () => {
    resetState();
    const self = { look: structuredClone(lookA), body: { ...bodyA } };
    const off = listenForBooth(() => self);

    emitGame("peer-1", { k: "booth-invite", id: "done-1", body: bodyB });
    answerBooth(true, self.look, self.body);
    readyBooth();
    const active = booth.get().session;
    assert.ok(active);
    emitGame("peer-1", {
      k: "booth-ready",
      id: "done-1",
      pose: active.otherPose,
      seen: active.pose,
    });
    emitGame("peer-1", { k: "booth-shutter", id: "done-1" });
    assert.equal(booth.get().session?.phase, "countdown");

    finishBooth("done-1");
    assert.equal(booth.get().session?.phase, "done");
    closeBooth();
    assert.equal(booth.get().session, null);

    // Delayed replay of the finished invite is ignored.
    emitGame("peer-1", { k: "booth-invite", id: "done-1", body: bodyB });
    assert.equal(booth.get().session, null);
    assert.equal(booth.get().open, false);
    off();
  });

  test("replayed invitation rejected while away does not reopen when walking near", () => {
    resetState();
    boothProximity(false);
    const off = listenForBooth(() => ({
      look: structuredClone(lookA),
      body: { ...bodyA },
    }));

    emitGame("peer-1", { k: "booth-invite", id: "away-1", body: bodyB });
    assert.equal(booth.get().session, null);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].m.k, "booth-cancel");

    boothProximity(true);
    emitGame("peer-1", { k: "booth-invite", id: "away-1", body: bodyB });
    assert.equal(booth.get().session, null);
    assert.equal(booth.get().open, false);
    off();
  });

  test("host freezes both appearances at invite time despite mid-invite changes", () => {
    resetState();
    const hostLook = structuredClone(lookA);
    const hostBody = { ...bodyA };
    const off = listenForBooth(() => ({ look: hostLook, body: hostBody }));

    inviteBooth("peer-1", hostLook, hostBody);
    const invited = booth.get().session;
    assert.ok(invited);
    assert.equal(invited.self?.look.skin, lookA.skin);
    assert.equal(invited.self?.body.height, bodyA.height);
    assert.equal(invited.partner?.look.skin, lookB.skin);

    // Simulate dressing-room changes on both sides during the invitation.
    hostLook.skin = lookC.skin;
    hostBody.height = 99;
    remotePlayers.set("peer-1", {
      name: "Alex",
      look: structuredClone(lookC),
      next: { x: BOOTH_APPROACH[0], z: BOOTH_APPROACH[1] },
    });

    emitGame("peer-1", {
      k: "booth-accept",
      id: invited.id,
      body: { ...DEFAULT_BODY, height: 65 },
    });
    const posing = booth.get().session;
    assert.ok(posing);
    assert.equal(posing.phase, "posing");
    assert.equal(posing.self?.look.skin, lookA.skin);
    assert.equal(posing.self?.body.height, bodyA.height);
    assert.equal(posing.partner?.look.skin, lookB.skin);
    assert.equal(posing.partner?.body?.height, 65);
    off();
  });

  test("guest freezes local appearance at invite arrival and sends frozen body", () => {
    resetState();
    const guestLook = structuredClone(lookA);
    const guestBody = { ...bodyA };
    const off = listenForBooth(() => ({ look: guestLook, body: guestBody }));

    emitGame("peer-1", { k: "booth-invite", id: "freeze-1", body: bodyB });
    const invite = booth.get().session;
    assert.ok(invite);
    assert.equal(invite.self?.look.skin, lookA.skin);
    assert.equal(invite.self?.body.height, bodyA.height);
    assert.equal(invite.partner?.look.skin, lookB.skin);
    assert.equal(invite.partner?.body?.height, bodyB.height);

    // Guest changes clothes and body before clicking Accept.
    guestLook.skin = lookC.skin;
    guestBody.height = 100;
    answerBooth(true, guestLook, guestBody);

    const accept = sent.find((entry) => entry.m.k === "booth-accept");
    assert.ok(accept && accept.m.k === "booth-accept");
    assert.equal(accept.m.body.height, bodyA.height);
    assert.equal(booth.get().session?.self?.look.skin, lookA.skin);
    assert.equal(booth.get().session?.self?.body.height, bodyA.height);
    off();
  });

  test("solo session freezes local appearance when started", () => {
    resetState();
    const soloLook = structuredClone(lookA);
    const soloBody = { ...bodyA };
    startSoloBooth(soloLook, soloBody);
    soloLook.skin = lookC.skin;
    soloBody.height = 100;
    assert.equal(booth.get().session?.self?.look.skin, lookA.skin);
    assert.equal(booth.get().session?.self?.body.height, bodyA.height);
  });

  /** Opens a hosted session with peer-1 that has accepted, now posing. */
  function hostPosing() {
    inviteBooth("peer-1", structuredClone(lookA), { ...bodyA });
    const invited = booth.get().session;
    assert.ok(invited);
    emitGame("peer-1", { k: "booth-accept", id: invited.id, body: bodyB });
    assert.equal(booth.get().session?.phase, "posing");
    return invited.id;
  }

  test("a full hosted session: poses, ready, shutter, and a partner who leaves late", () => {
    resetState();
    const off = listenForBooth(() => ({
      look: structuredClone(lookA),
      body: { ...bodyA },
    }));
    const id = hostPosing();

    // a pose change is relayed and clears readiness; the same pose is not
    assert.equal(chooseBoothPose("pose-thinking"), true);
    assert.equal(sent.at(-1)?.m.k, "booth-pose");
    assert.equal(chooseBoothPose("pose-thinking"), false);
    // the partner's pose is taken, and a repeat changes nothing
    emitGame("peer-1", { k: "booth-pose", id, pose: "pose-lean-back" });
    assert.equal(booth.get().session?.otherPose, "pose-lean-back");
    emitGame("peer-1", { k: "booth-pose", id, pose: "pose-lean-back" });

    // ready with a stale view of the poses is refused; with the right one, it counts
    readyBooth();
    assert.equal(booth.get().session?.ready, true);
    // posing is locked once ready
    assert.equal(chooseBoothPose("pose-relaxed"), false);
    emitGame("peer-1", {
      k: "booth-ready",
      id,
      pose: "pose-relaxed",
      seen: "pose-thinking",
    });
    assert.equal(booth.get().session?.otherReady, false);
    emitGame("peer-1", {
      k: "booth-ready",
      id,
      pose: "pose-lean-back",
      seen: "pose-thinking",
    });
    // the host starts the countdown and tells the guest
    assert.equal(booth.get().session?.phase, "countdown");
    assert.equal(sent.at(-1)?.m.k, "booth-shutter");

    // the shutter is not yet due, so a tick keeps the session; a leave closes it
    tickBooth(Date.now());
    assert.equal(booth.get().session?.phase, "countdown");
    off();
  });

  test("a guest starts the countdown only on the host's shutter", () => {
    resetState();
    const off = listenForBooth(() => ({
      look: structuredClone(lookA),
      body: { ...bodyA },
    }));
    emitGame("peer-1", { k: "booth-invite", id: "g-1", body: bodyB });
    answerBooth(true, lookA, bodyA);
    // a shutter before both are ready is ignored
    emitGame("peer-1", { k: "booth-shutter", id: "g-1" });
    assert.equal(booth.get().session?.phase, "posing");
    readyBooth();
    emitGame("peer-1", {
      k: "booth-ready",
      id: "g-1",
      pose: "pose-relaxed",
      seen: "pose-relaxed",
    });
    // the guest waits for the host
    assert.equal(booth.get().session?.phase, "posing");
    emitGame("peer-1", { k: "booth-shutter", id: "g-1" });
    assert.equal(booth.get().session?.phase, "countdown");
    off();
  });

  test("unreachable partners close the session with a note", () => {
    resetState();
    const off = listenForBooth(() => ({
      look: structuredClone(lookA),
      body: { ...bodyA },
    }));
    // inviting: the send fails, nothing opens
    sendOk = false;
    inviteBooth("peer-1", lookA, bodyA);
    assert.equal(booth.get().session, null);
    assert.match(booth.get().note, /could not be reached/);
    sendOk = true;

    // answering: the accept fails
    emitGame("peer-1", { k: "booth-invite", id: "u-1", body: bodyB });
    sendOk = false;
    answerBooth(true, lookA, bodyA);
    assert.match(booth.get().note, /could not be reached/);
    sendOk = true;

    // posing and readying fail the same way
    hostPosing();
    sendOk = false;
    assert.equal(chooseBoothPose("pose-thinking"), false);
    assert.match(booth.get().note, /could not be reached/);
    sendOk = true;
    hostPosing();
    sendOk = false;
    readyBooth();
    assert.match(booth.get().note, /could not be reached/);
    sendOk = true;

    // the host's shutter send fails when the guest's ready arrives
    const id = hostPosing();
    readyBooth();
    sendOk = false;
    emitGame("peer-1", {
      k: "booth-ready",
      id,
      pose: "pose-relaxed",
      seen: "pose-relaxed",
    });
    assert.match(booth.get().note, /could not be reached/);
    sendOk = true;
    off();
  });

  test("a partner who cancels, leaves or drops ends the session; ticks time it out", () => {
    resetState();
    const off = listenForBooth(() => ({
      look: structuredClone(lookA),
      body: { ...bodyA },
    }));
    // a cancel from the partner
    const cancelled = hostPosing();
    emitGame("peer-1", { k: "booth-cancel", id: cancelled });
    assert.equal(booth.get().session, null);
    assert.equal(booth.get().note, "Your friend left the booth.");

    // the partner leaves the room
    hostPosing();
    emit("leave", "peer-1");
    assert.equal(booth.get().session, null);

    // the connection drops
    hostPosing();
    emit("status", "open");
    assert.ok(booth.get().session);
    emit("status", "closed");
    assert.equal(booth.get().note, "Your friend was disconnected.");

    // the session times out
    hostPosing();
    tickBooth(Date.now() + 10 * 60_000);
    assert.equal(booth.get().note, "The booth session ended.");

    // the partner walks away from the booth
    hostPosing();
    remotePlayers.set("peer-1", { name: "Alex", look: lookB });
    tickBooth(Date.now());
    assert.equal(booth.get().session, null);

    // a message from a stranger or for another session is dropped
    resetState();
    const id = hostPosing();
    emitGame("stranger", { k: "booth-pose", id, pose: "pose-thinking" });
    emitGame("peer-1", { k: "booth-pose", id: "other", pose: "pose-thinking" });
    assert.equal(booth.get().session?.otherPose, "pose-relaxed");
    // leaving the room closes it
    leaveBoothRoom();
    assert.equal(booth.get().session, null);
    off();
  });
}
