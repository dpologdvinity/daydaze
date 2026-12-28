// Fight session tests: cooldown rules, NPC fights (witnesses, combat sounds,
// injuries, interruptions, win/loss) and online peer challenges/relay moves.
// Online suite uses online.harness.test.ts so it does not flip ONLINE globally.
import assert from "node:assert/strict";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  test,
} from "node:test";
import { resetServerClock, syncServerClock } from "../../game/core/clock.ts";
import { holdForFight, knock } from "../../game/city/traffic/streetKnocks.ts";
import { PEDESTRIANS } from "../../game/city/crowd/pedestrians.ts";
import { setDevHour } from "../city/weather/daylight.ts";
import {
  resetStreetClock,
  streetHits,
  streetSeconds,
  walkerState,
} from "../city/traffic/streetHits.ts";
import { mountedWalkers } from "../world/cold.ts";
import { driving } from "../world/driving.ts";
import { injuryDesk } from "../world/injury.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { reaction } from "../world/reaction.ts";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "../net/online.harness.test.ts";

runOnlineChild(import.meta.url);

function installWindowStub(): () => void {
  const originalWarn = console.warn;
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  // start() triggers warmClips() -> loadPack(), whose catch schedules a retry
  // with window.setTimeout and logs the fetch error when assets aren't served.
  console.warn = () => {};
  Object.defineProperty(globalThis, "window", {
    value: { setTimeout: () => 0 },
    configurable: true,
    writable: true,
  });
  return () => {
    console.warn = originalWarn;
    if (originalWindow)
      Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  };
}

if (!IN_ONLINE_CHILD) {
  const {
    answerFight,
    askFight,
    fightMove,
    fightPeerName,
    listenForFights,
    opponentPosition,
    startNpc,
    stopFight,
    tickFight,
  } = await import("./session.ts");
  const { fightHud, fightPosition, fightWitness, fighting } =
    await import("./state.ts");

  describe("fight session stopFight cooldown and offline flows", () => {
    let fakeNow = 100_000;
    let originalDateNow: typeof Date.now;
    let restoreWindow: () => void;
    let originalEligible: boolean;
    let originalVenue: typeof fightPosition.venue;
    let originalPlayerX: number;
    let originalPlayerZ: number;
    let originalDriving: typeof driving.session;
    let originalInjury: typeof injuryDesk.onImpact;

    before(() => {
      restoreWindow = installWindowStub();
      setDevHour(12);
    });

    after(async () => {
      // Let any in-flight warmClips() import/catch settle before restoring globals.
      await import("../avatar/human/anims.ts");
      await new Promise<void>((resolve) => {
        setImmediate(resolve);
      });
      setDevHour(null);
      restoreWindow();
    });

    beforeEach(() => {
      originalDateNow = Date.now;
      originalEligible = fightPosition.eligible;
      originalVenue = fightPosition.venue;
      originalPlayerX = playerSpot.x;
      originalPlayerZ = playerSpot.z;
      originalDriving = driving.session;
      originalInjury = injuryDesk.onImpact;

      // Advance well past any previous cooldown recorded by an earlier test.
      fakeNow += 20_000;
      Date.now = () => fakeNow;
      resetServerClock();
      resetStreetClock();
      streetHits.walkers.clear();
      mountedWalkers.clear();

      fightPosition.eligible = true;
      fightPosition.venue = "city";
      playerSpot.x = 0;
      playerSpot.z = 0;
      driving.session = null;
      injuryDesk.onImpact = null;
      reaction.playing = null;
      reaction.fight = false;
      fightHud.set({ challenge: null, bout: null, note: "", near: null });
      fighting.set({ active: false, npc: null, sparring: false });
      fightWitness.set({ bubble: null });
    });

    afterEach(() => {
      fightHud.set({ challenge: null, bout: null, note: "", near: null });
      fighting.set({ active: false, npc: null, sparring: false });
      fightWitness.set({ bubble: null });
      streetHits.walkers.clear();
      mountedWalkers.clear();
      reaction.playing = null;
      reaction.fight = false;
      driving.session = originalDriving;
      injuryDesk.onImpact = originalInjury;
      fightPosition.eligible = originalEligible;
      fightPosition.venue = originalVenue;
      playerSpot.x = originalPlayerX;
      playerSpot.z = originalPlayerZ;
      Date.now = originalDateNow;
      resetServerClock();
      resetStreetClock();
    });

    test("stopFight() when idle does not start the 4 s NPC cooldown", () => {
      stopFight();
      fakeNow += 100;

      startNpc(0, 0.5, 0);

      assert.ok(fightHud.get().bout !== null, "expected NPC bout to start");
      assert.equal(fightHud.get().note, "");
    });

    test("stopFight() when idle still clears stale UI state", () => {
      fightHud.set({
        challenge: null,
        bout: null,
        note: "Stale note",
        near: 2,
      });
      fighting.set({ active: true, npc: 2, sparring: false });
      fightWitness.set({ bubble: { x: 1, z: 2, text: "Whoa" } });

      stopFight();

      assert.deepEqual(fightHud.get(), {
        challenge: null,
        bout: null,
        note: "",
        near: null,
      });
      assert.deepEqual(fighting.get(), {
        active: false,
        npc: null,
        sparring: false,
      });
      assert.deepEqual(fightWitness.get(), { bubble: null });
    });

    test("stopFight() ending an active bout sets the 4 s NPC cooldown", () => {
      startNpc(0, 0.5, 0);
      assert.ok(fightHud.get().bout !== null);

      fakeNow += 500;
      stopFight("You walked away.");

      fakeNow += 3_999;
      startNpc(0, 0.5, 0);
      assert.equal(fightHud.get().bout, null);
      assert.equal(fightHud.get().note, "They walk away.");

      // A rejection itself refreshes the cooldown; wait the full 4 s to retry.
      fakeNow += 4_000;
      startNpc(0, 0.5, 0);
      assert.ok(fightHud.get().bout !== null);
      assert.equal(fightHud.get().note, "");
    });

    test("stopFight() cancelling an active challenge sets the 4 s NPC cooldown", () => {
      fightHud.set({
        challenge: { peer: "peer-1", bout: "bout-1", phase: "invited" },
        bout: null,
        note: "",
        near: null,
      });

      stopFight("Challenge ended.", false);

      fakeNow += 3_999;
      startNpc(0, 0.5, 0);
      assert.equal(fightHud.get().bout, null);
      assert.equal(fightHud.get().note, "They walk away.");

      fakeNow += 4_000;
      startNpc(0, 0.5, 0);
      assert.ok(fightHud.get().bout !== null);
      assert.equal(fightHud.get().note, "");
    });

    test("offline peer helpers fail closed and return defaults", () => {
      assert.equal(fightPeerName("peer-1"), "Guest");
      const stopListening = listenForFights();
      stopListening();

      askFight("peer-1");
      assert.equal(fightHud.get().challenge, null);

      answerFight(true);
      assert.equal(fightHud.get().bout, null);

      fightHud.set({
        challenge: { peer: "peer-1", bout: "bout-2", phase: "invited" },
        bout: null,
        note: "",
        near: null,
      });
      answerFight(true);
      assert.equal(fightHud.get().challenge, null);

      fightHud.set({
        challenge: { peer: "peer-1", bout: "bout-3", phase: "invited" },
        bout: null,
        note: "",
        near: null,
      });
      tickFight();
      assert.equal(fightHud.get().note, "Challenge expired.");
    });

    test("startNpc enforces venue, eligibility, distance, refusal and hold checks", () => {
      fightPosition.eligible = false;
      startNpc(0, 0.5, 0);
      assert.equal(fightHud.get().bout, null);

      fightPosition.eligible = true;
      startNpc(0, 10, 0);
      assert.equal(fightHud.get().bout, null);

      fightPosition.venue = "plaza";
      startNpc(0, 0.5, 0);
      assert.equal(fightHud.get().bout, null);

      fightPosition.venue = "city";
      startNpc(1, 0.5, 0);
      assert.equal(fightHud.get().note, "They walk away.");

      fakeNow += 5_000;
      // A knocked-down pedestrian cannot be held for a fight.
      knock(walkerState(0), streetSeconds(), 10, 1, 0);
      startNpc(0, 0.5, 0);
      assert.equal(fightHud.get().bout, null);

      // Trainer sparring in the boxing gym is safe and bypasses cooldown.
      fightPosition.venue = "boxing-gym";
      startNpc(-1, 0.5, 0);
      const bout = fightHud.get().bout;
      assert.ok(bout !== null);
      assert.equal(bout.fight.kind, "sparring");
      assert.deepEqual(opponentPosition(bout), {
        kind: "npc",
        index: -1,
        x: 0.5,
        z: 0,
      });
    });

    test("street fight holds witnesses, triggers witness bubbles, sounds, moves, injury and end notes", () => {
      mountedWalkers.set(0, { x: 0.5, z: 0 });
      mountedWalkers.set(1, { x: 2, z: 0 });
      mountedWalkers.set(2, { x: -2, z: 0 });
      mountedWalkers.set(3, { x: 0, z: 2 });

      startNpc(0, 0.5, 0);
      let bout = fightHud.get().bout;
      assert.ok(bout !== null);
      assert.ok(opponentPosition(bout) !== undefined);

      // No-op fightMove checks when not ready or blocked.
      fightPosition.eligible = false;
      fightMove("jab");
      assert.equal(fightHud.get().bout?.queue.length, 0);
      fightPosition.eligible = true;

      // Queue player moves and step through AI choices + contact outcomes.
      fightMove("jab");
      fightMove("shove"); // duplicate self move ignored
      fakeNow += 20;
      tickFight();

      // Advance so jab lands, NPC swings, blocks, and witness bubble fires.
      for (let step = 0; step < 30; step++) {
        fakeNow += 250;
        const current = fightHud.get().bout;
        if (!current) break;
        if (current.fight.winner === null) {
          if (step % 3 === 0) fightMove("jab");
          else if (step % 3 === 1) fightMove("guard");
          else fightMove("dodge");
        }
        tickFight();
      }

      // Trigger witness bubble expiration when active.
      fakeNow += 5_000;
      tickFight();
      assert.equal(fightWitness.get().bubble, null);

      // Force a self knockdown with an injury to exercise injuryDesk.onImpact.
      stopFight();
      fakeNow += 5_000;
      mountedWalkers.set(0, { x: 0.5, z: 0 });
      let impacted = false;
      injuryDesk.onImpact = () => {
        impacted = true;
      };
      startNpc(0, 0.5, 0);
      bout = fightHud.get().bout;
      assert.ok(bout !== null);
      const fighter0 = bout.fight.fighters[0];
      const fighter1 = bout.fight.fighters[1];
      fighter0.stagger = 99;
      fighter1.action = {
        move: "jab",
        at: bout.fight.now,
        landed: false,
        inRange: true,
      };
      bout.nextNpc = fakeNow + 60_000;
      fakeNow += 300;
      tickFight();
      assert.ok(impacted);

      // Let winner countdown resolve to end note (loss).
      bout = fightHud.get().bout;
      assert.ok(bout !== null);
      bout.fight.winner = 1;
      bout.fight.fighters[0].downUntil = fakeNow;
      bout.fight.fighters[1].downUntil = fakeNow + 500;
      tickFight();
      assert.ok(fightHud.get().bout !== null);
      fakeNow += 600;
      tickFight();
      assert.equal(fightHud.get().note, "Your opponent won the bout.");
    });

    test("sparring bout rings bell on win and handles player guard/block and interruptions", () => {
      fightPosition.venue = "boxing-gym";
      startNpc(-1, 0.5, 0);
      let bout = fightHud.get().bout;
      assert.ok(bout !== null);

      // Force a block event on fighter 0 and a sparring win on fighter 1.
      bout.fight.fighters[0].action = {
        move: "guard",
        at: bout.fight.now,
        landed: false,
        inRange: true,
      };
      bout.fight.fighters[1].action = {
        move: "jab",
        at: bout.fight.now,
        landed: false,
        inRange: true,
      };
      bout.nextNpc = fakeNow + 60_000;
      fakeNow += 300;
      tickFight();

      bout = fightHud.get().bout;
      assert.ok(bout !== null);
      bout.fight.fighters[1].knockdowns = 1;
      bout.fight.fighters[1].stagger = 99;
      bout.fight.fighters[0].action = {
        move: "jab",
        at: bout.fight.now,
        landed: false,
        inRange: true,
      };
      fakeNow += 300;
      tickFight();
      bout = fightHud.get().bout;
      assert.ok(bout !== null);
      assert.equal(bout.fight.winner, 0);

      // Advance past downUntil to finish the bout as winner.
      fakeNow += 5_000;
      tickFight();
      assert.equal(fightHud.get().note, "You won the bout.");

      // Walking away when venue changes interrupts the bout.
      startNpc(-1, 0.5, 0);
      fightPosition.venue = "city";
      tickFight();
      assert.equal(fightHud.get().note, "You walked away.");

      // Releasing an NPC fight hold interrupts with a specific message.
      fakeNow += 5_000;
      startNpc(0, 0.5, 0);
      assert.ok(fightHud.get().bout !== null);
      holdForFight(
        walkerState(0),
        PEDESTRIANS[0],
        streetSeconds() + 10_000,
        [5, 0],
        [6, 0],
      );
      streetHits.walkers.delete(0);
      tickFight();
      assert.equal(fightHud.get().note, "The fight was interrupted.");

      // NPC bout still covers missing position on fightMove and idle tickFight.
      tickFight();
      fightMove("jab");
    });

    test("NPC AI picks guard, jab and shove branches", () => {
      fightPosition.venue = "boxing-gym";
      for (const delta of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        startNpc(-1, 0.5, 0);
        const bout = fightHud.get().bout;
        assert.ok(bout !== null);
        bout.fight.fighters[0].action = {
          move: "jab",
          at: bout.fight.now,
          landed: false,
          inRange: true,
        };
        fakeNow += 950 + delta;
        bout.nextNpc = fakeNow;
        tickFight();
        stopFight();
      }
      assert.equal(fightHud.get().bout, null);
    });
  });
}

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const restoreWindow = installWindowStub();
  const { onlineSession } = await import("../net/session.ts");
  const { peerCard } = await import("../net/peerCard.ts");
  const {
    answerFight,
    askFight,
    fightMove,
    fightPeerName,
    listenForFights,
    opponentPosition,
    stopFight,
    tickFight,
  } = await import("./session.ts");
  const { fightHud, fightPosition, fightWitness, fighting } =
    await import("./state.ts");

  const session = onlineSession();
  assert.ok(session);

  type Handler = (payload: unknown) => void;
  const handlers = new Map<string, Handler>();
  const sent: { to: string; data: string }[] = [];
  let sendOk = true;
  let statusValue = "open";
  let roomValue: { roomId: string } | null = { roomId: "boxing-gym" };
  const remotes = new Map<
    string,
    {
      name: string;
      next: { x: number; z: number; action: string };
    }
  >();

  Object.assign(session, {
    remotePlayers: remotes,
    status: () => statusValue,
    room: () => roomValue,
    sendGame: (to: string, data: string) => {
      if (!sendOk) return false;
      sent.push({ to, data });
      return true;
    },
    sendStreet: () => {},
    on: (event: string, fn: Handler) => {
      handlers.set(event, fn);
      return () => {
        handlers.delete(event);
      };
    },
  });

  const emitGame = (from: string, payload: unknown) => {
    handlers.get("game")?.({
      from,
      data: typeof payload === "string" ? payload : JSON.stringify(payload),
    });
  };

  let fakeNow = 200_000;
  Date.now = () => fakeNow;
  syncServerClock(fakeNow, fakeNow);
  fightPosition.eligible = true;
  fightPosition.venue = "boxing-gym";
  playerSpot.x = 0;
  playerSpot.z = 0;
  peerCard.set({ mutes: [] });
  remotes.set("peer-1", {
    name: "Alex",
    next: { x: 1, z: 0, action: "idle" },
  });

  const unlisten = listenForFights();

  assert.equal(fightPeerName("peer-1"), "Alex");
  assert.equal(fightPeerName("missing"), "Guest");

  // Invalid message is ignored.
  emitGame("peer-1", "not-json");
  assert.equal(fightHud.get().challenge, null);

  // askFight fails cleanly when sendGame returns false, succeeds when true.
  sendOk = false;
  askFight("peer-1");
  assert.equal(fightHud.get().challenge, null);
  sendOk = true;
  askFight("peer-1");
  const asked = fightHud.get().challenge;
  assert.ok(asked !== null && asked.phase === "asked");
  askFight("peer-1"); // already active

  // Receiving fight-invite while disallowed replies with fight-stop.
  statusValue = "closed";
  sent.length = 0;
  emitGame("peer-2", { k: "fight-invite", bout: "denied-bout" });
  assert.equal(sent.length, 1);
  assert.deepEqual(JSON.parse(sent[0].data), {
    k: "fight-stop",
    bout: "denied-bout",
  });
  statusValue = "open";

  // Remote peer ends our challenge.
  emitGame("peer-1", { k: "fight-stop", bout: asked.bout });
  assert.equal(fightHud.get().note, "Challenge ended.");

  // Incoming invite transitions to "invited" and warms clips.
  remotes.set("peer-1", { name: "Alex", next: { x: 1, z: 0, action: "idle" } });
  emitGame("peer-1", { k: "fight-invite", bout: "bout-a" });
  assert.equal(fightHud.get().challenge?.phase, "invited");

  // Decline ends the challenge cleanly.
  answerFight(false);
  assert.equal(fightHud.get().challenge, null);

  // Re-invite and accept starts a peer bout as fighter 1.
  emitGame("peer-1", { k: "fight-invite", bout: "bout-b" });
  answerFight(true);
  let bout = fightHud.get().bout;
  assert.ok(bout !== null && bout.opponent.kind === "peer" && bout.self === 1);
  assert.deepEqual(opponentPosition(bout), { x: 1, z: 0, action: "idle" });

  // Peer fight-move guards: bad sequence ignored.
  emitGame("peer-1", {
    k: "fight-move",
    bout: "bout-b",
    n: 99,
    at: fakeNow,
    move: "jab",
    inRange: true,
  });
  assert.equal(bout.receive, 0);

  // Peer fight-move with unrebaseable time interrupts the bout.
  emitGame("peer-1", {
    k: "fight-move",
    bout: "bout-b",
    n: 0,
    at: fakeNow - 20_000,
    move: "jab",
    inRange: true,
  });
  assert.equal(fightHud.get().note, "Connection interrupted the bout.");

  // Start another peer bout via askFight -> remote fight-accept (self = 0).
  askFight("peer-1");
  const boutC = fightHud.get().challenge?.bout;
  assert.ok(boutC);
  emitGame("peer-1", { k: "fight-accept", bout: boutC });
  bout = fightHud.get().bout;
  assert.ok(bout !== null && bout.self === 0);

  // Remote fight-move fails when sendGame fails.
  sendOk = false;
  emitGame("peer-1", {
    k: "fight-move",
    bout: boutC,
    n: 0,
    at: fakeNow,
    move: "jab",
    inRange: true,
  });
  assert.equal(fightHud.get().note, "Connection interrupted the bout.");
  sendOk = true;

  // Start another bout for valid move + commit + pending hold + timeout.
  askFight("peer-1");
  const boutD = fightHud.get().challenge?.bout;
  assert.ok(boutD);
  emitGame("peer-1", { k: "fight-accept", bout: boutD });
  bout = fightHud.get().bout;
  assert.ok(bout !== null);

  // Valid incoming fight-move commits and queues the opponent move.
  emitGame("peer-1", {
    k: "fight-move",
    bout: boutD,
    n: 0,
    at: fakeNow,
    move: "jab",
    inRange: true,
  });
  assert.equal(bout.receive, 1);
  assert.equal(bout.queue.length, 1);

  // Incoming fight-move from a peer whose join snapshot left their clock
  // ahead by more than 250 ms still commits without interrupting (#1627).
  emitGame("peer-1", {
    k: "fight-move",
    bout: boutD,
    n: 1,
    at: fakeNow + 600,
    move: "jab",
    inRange: true,
  });
  assert.equal(bout.receive, 2);
  assert.equal(bout.queue.length, 2);

  // Incoming fight-move when peer is out of range aborts with "Opponent moved away."
  remotes.set("peer-1", {
    name: "Alex",
    next: { x: 10, z: 0, action: "idle" },
  });
  emitGame("peer-1", {
    k: "fight-move",
    bout: boutD,
    n: 2,
    at: fakeNow,
    move: "jab",
    inRange: true,
  });
  assert.equal(fightHud.get().note, "Opponent moved away.");

  // Start bout E to test outgoing fightMove, fight-commit, pending timeout.
  remotes.set("peer-1", { name: "Alex", next: { x: 1, z: 0, action: "idle" } });
  askFight("peer-1");
  const boutE = fightHud.get().challenge?.bout;
  assert.ok(boutE);
  emitGame("peer-1", { k: "fight-accept", bout: boutE });
  bout = fightHud.get().bout;
  assert.ok(bout !== null);

  // fightMove returns early when sendGame fails.
  sendOk = false;
  fightMove("jab");
  assert.equal(bout.pending, null);
  sendOk = true;

  // fightMove succeeds and sets pending; bogus commit is ignored.
  fightMove("jab");
  assert.ok(bout.pending !== null && bout.send === 1);
  emitGame("peer-1", {
    k: "fight-commit",
    bout: boutE,
    n: 99,
    at: fakeNow,
    inRange: true,
  });
  assert.ok(bout.pending !== null);

  // tickFight holds simTime behind pending.at before timeout.
  fakeNow += 600;
  tickFight();
  bout = fightHud.get().bout;
  assert.ok(bout !== null && bout.pending !== null);

  // Valid fight-commit resolves pending into queue.
  emitGame("peer-1", {
    k: "fight-commit",
    bout: boutE,
    n: 0,
    at: bout.pending.at,
    inRange: true,
  });
  assert.equal(bout.pending, null);
  assert.equal(bout.queue.length, 1);

  // Invalid fight-commit timestamp interrupts the bout.
  fakeNow += 1_000;
  tickFight();
  fightMove("shove");
  bout = fightHud.get().bout;
  assert.ok(bout?.pending);
  const pendingAt = bout.pending.at;
  bout.fight.now = pendingAt + 10;
  emitGame("peer-1", {
    k: "fight-commit",
    bout: boutE,
    n: 1,
    at: pendingAt,
    inRange: true,
  });
  assert.equal(fightHud.get().note, "Connection interrupted the bout.");

  // Pending commit that times out aborts in tickFight.
  askFight("peer-1");
  const boutF = fightHud.get().challenge?.bout;
  assert.ok(boutF);
  emitGame("peer-1", { k: "fight-accept", bout: boutF });
  fightMove("jab");
  fakeNow += 3_000;
  tickFight();
  assert.equal(fightHud.get().note, "Connection interrupted the bout.");

  // Remote leave, status drop, and unlisten cleanup.
  askFight("peer-1");
  handlers.get("leave")?.("peer-1");
  assert.equal(fightHud.get().note, "Opponent left.");

  askFight("peer-1");
  handlers.get("status")?.("closed");
  assert.equal(fightHud.get().note, "Connection interrupted the bout.");

  // Challenge timeout expires unaccepted invite.
  askFight("peer-1");
  fakeNow += 31_000;
  tickFight();
  assert.equal(fightHud.get().note, "Challenge expired.");

  // Unlistening cancels any active challenge without sending stop.
  roomValue = { roomId: "boxing-gym" };
  askFight("peer-1");
  assert.ok(fightHud.get().challenge !== null);
  unlisten();
  assert.equal(fightHud.get().challenge, null);

  // Final cleanup and settle async warmClips().
  stopFight();
  fightHud.set({ challenge: null, bout: null, note: "", near: null });
  fighting.set({ active: false, npc: null, sparring: false });
  fightWitness.set({ bubble: null });
  await import("../avatar/human/anims.ts");
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
  restoreWindow();
}
