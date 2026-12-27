// Fight session cooldown rules: stopping when idle (e.g. StrictMode effect
// cleanup) must not trigger the 4 s NPC provocation cooldown, while ending an
// active bout or challenge must.
import assert from "node:assert/strict";
import {
  after,
  afterEach,
  before,
  beforeEach,
  describe,
  test,
} from "node:test";
import { resetServerClock } from "../../game/clock.ts";
import { resetStreetClock, streetHits } from "../city/streetHits.ts";
import { playerSpot } from "../world/playerSpot.ts";
import { reaction } from "../world/reaction.ts";
import { startNpc, stopFight } from "./session.ts";
import { fightHud, fightPosition, fightWitness, fighting } from "./state.ts";

describe("fight session stopFight cooldown", () => {
  let fakeNow = 100_000;
  let originalDateNow: typeof Date.now;
  let originalWarn: typeof console.warn;
  let originalWindow: PropertyDescriptor | undefined;
  let originalEligible: boolean;
  let originalVenue: typeof fightPosition.venue;
  let originalPlayerX: number;
  let originalPlayerZ: number;

  before(() => {
    originalWarn = console.warn;
    originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    // start() triggers warmClips() -> loadPack(), whose catch schedules a retry
    // with window.setTimeout and logs the fetch error when assets aren't served.
    console.warn = () => {};
    Object.defineProperty(globalThis, "window", {
      value: { setTimeout: () => 0 },
      configurable: true,
      writable: true,
    });
  });

  after(async () => {
    // Let any in-flight warmClips() import/catch settle before restoring globals.
    await import("../avatar/human/anims.ts");
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    console.warn = originalWarn;
    if (originalWindow)
      Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  });

  beforeEach(() => {
    originalDateNow = Date.now;
    originalEligible = fightPosition.eligible;
    originalVenue = fightPosition.venue;
    originalPlayerX = playerSpot.x;
    originalPlayerZ = playerSpot.z;

    // Advance well past any previous cooldown recorded by an earlier test.
    fakeNow += 10_000;
    Date.now = () => fakeNow;
    resetServerClock();
    resetStreetClock();
    streetHits.walkers.clear();

    fightPosition.eligible = true;
    fightPosition.venue = "city";
    playerSpot.x = 0;
    playerSpot.z = 0;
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
    reaction.playing = null;
    reaction.fight = false;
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
    fightHud.set({ challenge: null, bout: null, note: "Stale note", near: 2 });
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
});
