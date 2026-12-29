// A ride offer is rechecked after the friends list refreshes: if the player
// started driving or riding, or muted the sender, meanwhile, it is refused.
// Online suite: see online.harness.test.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  IN_ONLINE_CHILD,
  pretendOnline,
  runOnlineChild,
} from "./online.harness.test.ts";
import {
  encodeRide,
  parseRideMessage,
  type RideMessage,
} from "../../game/travel/passenger.ts";

import type { Player } from "../world/PlayerController.tsx";

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { driving } = await import("../world/driving.ts");
  const THREE = await import("three");
  const { createWalker } = await import("../../game/walker.ts");
  const { ride, listenForRides, offerRide, answerRide, endRide, keepSeat } =
    await import("./ride.ts");
  const session = onlineSession();
  assert.ok(session);

  const handlers = new Map<string, (p: never) => void>();
  const fire = (ev: string, payload: unknown) => {
    const fn = handlers.get(ev);
    if (fn) Reflect.apply(fn, undefined, [payload]);
  };
  const sent: { to: string; m: RideMessage }[] = [];
  /** Runs while the friends list is being fetched. */
  let duringFetch: (() => void) | null = null;
  let sendOk = true;
  /** Which room the session says we are in (undefined: reconnecting). */
  let roomNow: { roomId: string } | null = { roomId: "city" };
  /** The driver's latest sampled move. */
  let sampled: { x: number; z: number; yaw: number; action: string } | null =
    null;
  Object.assign(session, {
    sendGame: (to: string, data: string) => {
      const m = parseRideMessage(data);
      assert.ok(m);
      sent.push({ to, m });
      return sendOk;
    },
    room: () => roomNow,
    sample: () => sampled,
    on: (ev: string, fn: (p: never) => void) => {
      handlers.set(ev, fn);
      return () => handlers.delete(ev);
    },
    friends: async () => {
      duringFetch?.();
      return {
        ok: true,
        value: {
          friends: [{ id: "pal", name: "Pal", room: null }],
          incoming: [],
          sent: [],
        },
      };
    },
    remotePlayers: new Map([["pal", { name: "Pal" }]]),
  });
  const offer = async (from: string) => {
    const fn = handlers.get("game");
    if (fn)
      Reflect.apply(fn, undefined, [
        { from, data: encodeRide({ k: "ride-offer" }) },
      ]);
    // let onOffer's await resolve
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const reset = () => {
    ride.set({
      offer: null,
      offered: null,
      passenger: null,
      driver: null,
      note: "",
    });
    peerCard.set({ mutes: [] });
    Reflect.set(driving, "session", null);
    duringFetch = null;
    sent.length = 0;
    sendOk = true;
    roomNow = { roomId: "city" };
    sampled = null;
    driving.passenger = null;
  };
  const hear = (from: string, m: RideMessage) =>
    fire("game", { from, data: encodeRide(m) });
  const city = () => Reflect.set(driving, "session", { kind: "city" });
  // a bare player: ride.ts only moves it, so the full controller stays unloaded
  const walk = createWalker({ position: [0, 0], yaw: 0 });
  const player: Player = {
    pos: new THREE.Vector3(0, 0, 0),
    yaw: 0,
    walk,
    before: { pos: walk.pos, yaw: 0, y: 0 },
    acc: 0,
    placeSeq: 0,
    seat: null,
    sitting: false,
    seatMove: null,
    ride: null,
  };
  listenForRides();

  test("a friend's offer shows when nothing changed while the list loaded", async () => {
    reset();
    await offer("pal");
    assert.deepEqual(ride.get().offer, { id: "pal", name: "Pal" });
    assert.equal(sent.length, 0);
  });

  test("a stranger's offer is turned down", async () => {
    reset();
    await offer("stranger");
    assert.equal(ride.get().offer, null);
    assert.deepEqual(sent, [{ to: "stranger", m: { k: "ride-stop" } }]);
  });

  test("an offer is refused if the sender was muted, or the player got in a car, while the list loaded", async () => {
    for (const change of [
      () => peerCard.set({ mutes: ["pal"] }),
      () => Reflect.set(driving, "session", { kind: "city" }),
      () => ride.set({ driver: { id: "x", name: "X" } }),
      () => ride.set({ passenger: { id: "x", name: "X" } }),
    ]) {
      reset();
      duringFetch = change;
      await offer("pal");
      assert.equal(ride.get().offer, null);
      assert.deepEqual(sent, [{ to: "pal", m: { k: "ride-stop" } }]);
    }
  });

  test("a muted sender, or a player already in a car, gets a ride-stop at once", async () => {
    for (const change of [
      () => peerCard.set({ mutes: ["pal"] }),
      city,
      () => ride.set({ driver: { id: "x", name: "X" } }),
      () => ride.set({ passenger: { id: "x", name: "X" } }),
    ]) {
      reset();
      change();
      await offer("pal");
      assert.deepEqual(sent, [{ to: "pal", m: { k: "ride-stop" } }]);
    }
  });

  test("offering a ride needs a car, a free seat and a sent message", () => {
    reset();
    offerRide("pal", "Pal");
    assert.match(ride.get().note, /Get in your car/);
    city();
    ride.set({ passenger: { id: "x", name: "X" }, note: "" });
    offerRide("pal", "Pal");
    assert.match(ride.get().note, /X is already riding/);
    ride.set({ passenger: null });
    sendOk = false;
    offerRide("pal", "Pal");
    assert.equal(ride.get().offered, null);
    sendOk = true;
    offerRide("pal", "Pal");
    assert.deepEqual(ride.get().offered, { id: "pal", name: "Pal" });
    assert.deepEqual(sent.at(-1), { to: "pal", m: { k: "ride-offer" } });
  });

  test("an accept seats the passenger only for the friend offered, in the driver's car", () => {
    reset();
    city();
    ride.set({ offered: { id: "pal", name: "Pal" } });
    hear("pal", { k: "ride-accept" });
    assert.deepEqual(ride.get().passenger, { id: "pal", name: "Pal" });
    assert.equal(ride.get().offered, null);
    assert.equal(sent.length, 0);
    // a stranger, or a second rider, is turned down
    hear("stranger", { k: "ride-accept" });
    assert.deepEqual(sent, [{ to: "stranger", m: { k: "ride-stop" } }]);
  });

  test("stops and leaving clear the offer, the ask, the passenger or the driver", () => {
    reset();
    keepSeat(player);
    ride.set({ offer: { id: "a", name: "A" } });
    hear("a", { k: "ride-stop" });
    assert.equal(ride.get().offer, null);
    ride.set({ offered: { id: "b", name: "B" } });
    hear("b", { k: "ride-stop" });
    assert.equal(ride.get().offered, null);
    assert.match(ride.get().note, /B said not now/);
    ride.set({ passenger: { id: "c", name: "C" } });
    fire("leave", "c");
    assert.equal(ride.get().passenger, null);
    assert.match(ride.get().note, /C got out/);
    ride.set({ driver: { id: "d", name: "D" } });
    sampled = { x: 10, z: 10, yaw: 0, action: "c:1" };
    driving.passenger = "d";
    hear("d", { k: "ride-stop" });
    assert.equal(ride.get().driver, null);
    assert.equal(driving.passenger, null);
    assert.match(ride.get().note, /D let you out/);
    // the player stepped out beside the car
    assert.ok(Math.hypot(player.pos.x - 10, player.pos.z - 10) > 0);
  });

  test("answering an offer: no, a failed accept, then yes", () => {
    reset();
    answerRide(true);
    assert.equal(sent.length, 0);
    ride.set({ offer: { id: "pal", name: "Pal" } });
    answerRide(false);
    assert.deepEqual(sent, [{ to: "pal", m: { k: "ride-stop" } }]);
    ride.set({ offer: { id: "pal", name: "Pal" } });
    sendOk = false;
    answerRide(true);
    assert.equal(ride.get().driver, null);
    ride.set({ offer: { id: "pal", name: "Pal" } });
    sendOk = true;
    answerRide(true);
    assert.deepEqual(ride.get().driver, { id: "pal", name: "Pal" });
    assert.equal(driving.passenger, "pal");
  });

  test("ending a ride tells the other side, whichever seat you hold", () => {
    reset();
    keepSeat(player);
    ride.set({ driver: { id: "d", name: "D" } });
    endRide();
    assert.deepEqual(sent.at(-1), { to: "d", m: { k: "ride-stop" } });
    assert.match(ride.get().note, /You got out/);
    ride.set({ passenger: { id: "p", name: "P" }, note: "x" });
    endRide();
    assert.deepEqual(sent.at(-1), { to: "p", m: { k: "ride-stop" } });
    assert.equal(ride.get().passenger, null);
  });

  test("each frame: a parked driver stops their passenger, a rider is seated or let out", () => {
    reset();
    // a passenger whose driver left the wheel is let out
    ride.set({ passenger: { id: "p", name: "P" } });
    keepSeat(player);
    assert.equal(ride.get().passenger, null);
    assert.deepEqual(sent.at(-1), { to: "p", m: { k: "ride-stop" } });
    // not in the city any more: the ride is over
    ride.set({ driver: { id: "d", name: "D" } });
    roomNow = { roomId: "plaza" };
    keepSeat(player);
    assert.equal(ride.get().driver, null);
    // reconnecting (no room for a moment) keeps the ride; a gone driver or a
    // parked one lets the rider out
    roomNow = null;
    ride.set({ driver: { id: "d", name: "D" }, note: "" });
    sampled = null;
    keepSeat(player);
    assert.match(ride.get().note, /D parked/);
    ride.set({ driver: { id: "d", name: "D" } });
    sampled = { x: 3, z: 4, yaw: 1, action: "walk" };
    keepSeat(player);
    assert.equal(ride.get().driver, null);
    // driving: the rider is put in the passenger seat facing the car's way
    ride.set({ driver: { id: "d", name: "D" } });
    sampled = { x: 20, z: 30, yaw: 1, action: "c:1" };
    keepSeat(player);
    assert.equal(ride.get().driver?.id, "d");
    assert.equal(player.yaw, 1);
    assert.equal(player.walk.target, null);
    assert.notEqual(player.pos.x, 0);
  });
}
