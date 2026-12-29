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

runOnlineChild(import.meta.url);

if (IN_ONLINE_CHILD) {
  pretendOnline();
  const { onlineSession } = await import("./session.ts");
  const { peerCard } = await import("./peerCard.ts");
  const { driving } = await import("../world/driving.ts");
  const { ride, listenForRides } = await import("./ride.ts");
  const session = onlineSession();
  assert.ok(session);

  const handlers = new Map<string, (p: never) => void>();
  const sent: { to: string; m: RideMessage }[] = [];
  /** Runs while the friends list is being fetched. */
  let duringFetch: (() => void) | null = null;
  Object.assign(session, {
    sendGame: (to: string, data: string) => {
      const m = parseRideMessage(data);
      assert.ok(m);
      sent.push({ to, m });
      return true;
    },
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
}
