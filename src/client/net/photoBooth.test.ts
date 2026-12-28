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
    readyBooth,
    startSoloBooth,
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

  Object.assign(session, {
    room: () => ({ roomId: "amusement-park", copy: 1 }),
    remotePlayers,
    sendGame: (to: string, data: string) => {
      const m = parseBooth(data);
      assert.ok(m);
      sent.push({ to, m });
      return true;
    },
    on: (ev: string, fn: (payload: { from: string; data: string }) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
  });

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
}
