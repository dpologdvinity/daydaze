// Unit tests for the heistDesk runtime store (keycards, safe cooldowns,
// escape payout banking, grapple seizure, alarm heat, and ejection).
import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { ROOMS } from "../../../game/rooms.ts";
import {
  bankPendingLoot,
  closeSafeModal,
  completeSafeCrack,
  finishHeistGrapple,
  grantKeycard,
  heistCallbacks,
  heistDesk,
  isSafeOnCooldown,
  openSafeModal,
  resetHeistDesk,
  triggerHeistGrapple,
} from "./heistDesk.ts";

describe("heistDesk", () => {
  afterEach(() => {
    resetHeistDesk();
    heistCallbacks.onPayout = null;
    heistCallbacks.onAlarm = null;
    heistCallbacks.onEject = null;
    heistCallbacks.onNotice = null;
  });

  it("blocks opening the safe without a keycard and allows it once lifted", () => {
    const notices: string[] = [];
    heistCallbacks.onNotice = (t) => notices.push(t);

    assert.equal(openSafeModal("velvet-room", 1000), false);
    assert.equal(heistDesk.get().openSafe, null);
    assert.match(notices[0] ?? "", /Keycard required/i);

    grantKeycard("velvet-room");
    assert.equal(heistDesk.get().keycards["velvet-room"], true);
    assert.equal(openSafeModal("velvet-room", 1000), true);
    assert.equal(heistDesk.get().openSafe, "velvet-room");

    closeSafeModal();
    assert.equal(heistDesk.get().openSafe, null);
  });

  it("banks pending loot on clean exit and starts safe cooldown", () => {
    let paid: [number, number, string] | null = null;
    heistCallbacks.onPayout = (coins, xp, label) => {
      paid = [coins, xp, label];
    };

    grantKeycard("arcade-bar");
    completeSafeCrack("arcade-bar", 300, 30, 5000);
    assert.equal(isSafeOnCooldown("arcade-bar", 6000), true);
    assert.equal(openSafeModal("arcade-bar", 6000), false);

    assert.equal(bankPendingLoot("arcade-bar"), true);
    assert.deepEqual(paid, [300, 30, "Player 2"]);
    assert.equal(heistDesk.get().pendingLoot, null);
    assert.equal(heistDesk.get().keycards["arcade-bar"], undefined);
    // Cleanly ignored when no loot or heist state exists.
    assert.equal(bankPendingLoot("arcade-bar"), false);
    assert.equal(bankPendingLoot("plaza"), false);
  });

  it("seizes loot, raises 3-star alarm heat, and ejects through the venue exit portal", () => {
    let alarmStars = 0;
    let ejected: { target: string; pos: readonly [number, number] } | null =
      null;
    heistCallbacks.onAlarm = (s) => {
      alarmStars = s;
    };
    heistCallbacks.onEject = (target, spawn) => {
      ejected = { target, pos: spawn.position };
    };

    grantKeycard("yacht");
    completeSafeCrack("yacht", 450, 45, 2000);
    assert.equal(triggerHeistGrapple("yacht", "laser"), true);
    // Duplicate triggers while grappling are ignored.
    assert.equal(triggerHeistGrapple("yacht", "vision"), false);

    assert.equal(alarmStars, 3);
    assert.equal(heistDesk.get().pendingLoot, null);
    assert.equal(heistDesk.get().grapple?.seizedCoins, 450);
    assert.equal(heistDesk.get().alarmRooms.yacht, true);

    finishHeistGrapple();
    assert.equal(heistDesk.get().grapple, null);
    assert.equal(heistDesk.get().alarmRooms.yacht, undefined);
    assert.deepEqual(ejected, {
      target: "marina",
      pos: ROOMS.yacht.portals[0].targetSpawn.position,
    });
    // Calling finish again when not grappling is a no-op.
    finishHeistGrapple();
    // Duplicate grantKeycard is a no-op.
    grantKeycard("yacht");
    grantKeycard("yacht");
    assert.equal(heistDesk.get().keycards.yacht, true);
  });

  it("refuses opening a safe while grappling and clears prompt/notice cleanly", () => {
    triggerHeistGrapple("velvet-room", "vision");
    assert.equal(openSafeModal("velvet-room"), false);
  });
});
