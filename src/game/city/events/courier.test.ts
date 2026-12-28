// Courier escrow, delivery, damage, save validation and heat guarantees.
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { createDefaultSave, loadSave } from "../../save.ts";
import { ownsGarment, ownsOutfit, unlockedLook } from "../../economy/shop.ts";
import {
  COURIER_OUTFIT,
  encodeWear,
  garment,
  outfitWear,
} from "../../avatar/wardrobe.ts";
import { NOT_WANTED, starsOf } from "../../wanted/wanted.ts";
import { onRoad } from "../traffic/drive.ts";
import { CITY_AREA, COURIER_PHONES } from "../layout.ts";
import { pointInPolygon } from "../../core/walk.ts";
import {
  COURIER_DEPOSIT,
  COURIER_REWARD,
  COURIER_PICKUPS,
  COURIER_DROPS,
  acceptCourier,
  attachCourierClaim,
  nearCourierPickup,
  damageCourier,
  finishCourier,
  failCourier,
  cargoDamage,
  courierHeatFloor,
  courierPhoneDetail,
  courierDeliveryHeat,
  courierXpForHealth,
  isCourierClaimId,
  isCourierResult,
  pickCourierDrop,
  validCourierRoute,
  COURIER_DURATION,
} from "./courier.ts";

const now = 100_000;
const start = () =>
  acceptCourier(createDefaultSave("Runner"), COURIER_PICKUPS[0].at, now, 0);

test("pickup and drop points are drivable, distant and selected by the contract", () => {
  for (const pickup of COURIER_PICKUPS) {
    assert.ok(onRoad(pickup.at, 1.3));
    for (const drop of COURIER_DROPS) assert.ok(onRoad(drop.at, 1.3));
    const first = acceptCourier(createDefaultSave("Runner"), pickup.at, now, 0);
    const last = acceptCourier(
      createDefaultSave("Runner"),
      pickup.at,
      now,
      0.999,
    );
    assert.ok(first.courier.run);
    assert.ok(last.courier.run);
    assert.notEqual(first.courier.run.drop, last.courier.run.drop);
    for (const run of [first.courier.run, last.courier.run]) {
      const at = COURIER_DROPS[run.drop].at;
      assert.ok(Math.hypot(at[0] - pickup.at[0], at[1] - pickup.at[1]) >= 150);
    }
  }
});

test("the phone booths are solid sidewalk props beside their reachable road pickup", () => {
  for (const phone of COURIER_PHONES) {
    assert.ok(!onRoad(phone.at, 0.5));
    assert.ok(CITY_AREA.blockers.some((b) => pointInPolygon(b, phone.at)));
    assert.ok(nearCourierPickup(phone.road));
  }
});

test("acceptance escrows a deposit once and rejects distant or broke players", () => {
  const fresh = createDefaultSave("Runner");
  assert.equal(acceptCourier(fresh, [0, 100], now, 0), fresh);
  const broke = { ...fresh, coins: COURIER_DEPOSIT - 1 };
  assert.equal(acceptCourier(broke, COURIER_PICKUPS[0].at, now, 0), broke);
  const active = start();
  assert.equal(active.coins, fresh.coins - COURIER_DEPOSIT);
  assert.equal(active.courier.run?.endsAt, now + 150_000);
  assert.equal(active.courier.run?.health, 100);
  assert.equal(acceptCourier(active, COURIER_PICKUPS[0].at, now, 0), active);
});

test("only a severe impact damages cargo, clamped at zero", () => {
  assert.equal(cargoDamage(15), 0);
  assert.equal(cargoDamage(16), 15);
  assert.equal(cargoDamage(40), 25);
  const active = start();
  assert.equal(damageCourier(active, 0), active);
  assert.equal(damageCourier(active, 20).courier.run?.health, 80);
  const ruined = damageCourier(active, 125);
  assert.equal(ruined.courier.run?.health, 0);
});

test("timely delivery pays integrity-adjusted coins, street XP and an exclusive outfit once", () => {
  const active = damageCourier(start(), 20);
  const run = active.courier.run;
  assert.ok(run);
  const drop = COURIER_DROPS[run.drop].at;
  assert.equal(finishCourier(active, [0, 100], 0, now), active);
  assert.equal(finishCourier(active, drop, 10, now), active);
  const paid = finishCourier(active, drop, 0, now + 1000);
  assert.equal(paid.coins, 100 + COURIER_REWARD * 0.8);
  assert.ok(paid.progression.xp.street > 0);
  assert.equal(paid.courier.reputation, 40);
  assert.equal(paid.courier.run, null);
  assert.equal(paid.courier.result, "delivered");
  assert.equal(ownsOutfit(COURIER_OUTFIT, []), false);
  assert.equal(ownsOutfit(COURIER_OUTFIT, paid.wardrobe), true);
  const jacket = garment("courier-jacket");
  assert.ok(jacket);
  assert.equal(ownsGarment(jacket, []), false);
  assert.equal(ownsGarment(jacket, paid.wardrobe), true);
  const wear = outfitWear(COURIER_OUTFIT, "#eeeeee");
  assert.equal(wear.outer?.id, jacket.id);
  const look = { ...paid.look, wear: encodeWear(wear) };
  assert.equal(unlockedLook(look, []).wear, undefined);
  assert.equal(unlockedLook(look, paid.wardrobe).wear, look.wear);
  assert.equal(finishCourier(paid, drop, 0, now + 1000), paid);
  assert.ok(
    loadSave(JSON.stringify(paid), "Runner").wardrobe.includes(COURIER_OUTFIT),
  );
});

test("expiry, arrest and travel forfeit cargo and the deposit", () => {
  const active = start();
  const run = active.courier.run;
  assert.ok(run);
  const late = finishCourier(active, COURIER_DROPS[run.drop].at, 0, run.endsAt);
  assert.equal(late.courier.result, "expired");
  assert.equal(late.coins, active.coins);
  for (const reason of ["seized", "abandoned"] as const) {
    const failed = failCourier(active, reason);
    assert.equal(failed.courier.run, null);
    assert.equal(failed.courier.result, reason);
    assert.equal(failed.coins, active.coins);
    assert.equal(failCourier(failed, reason), failed);
  }
});

test("reload retains valid cargo and rejects malformed contracts", () => {
  const active = damageCourier(start(), 25);
  assert.deepEqual(
    loadSave(JSON.stringify(active), "Runner").courier,
    active.courier,
  );
  const corrupt = {
    ...active,
    courier: { run: { drop: 999, endsAt: -1, health: 100 }, result: "random" },
  };
  assert.deepEqual(loadSave(JSON.stringify(corrupt), "Runner").courier, {
    run: null,
    result: null,
    reputation: 0,
  });
});

test("transit holds two stars and delivery drops one star", () => {
  const wanted = courierHeatFloor(NOT_WANTED);
  assert.equal(starsOf(wanted), 2);
  assert.equal(courierHeatFloor(wanted), wanted);
  assert.equal(starsOf(courierDeliveryHeat(wanted)), 1);
  assert.equal(starsOf(courierDeliveryHeat(NOT_WANTED)), 0);
});

test("phone booths use detailed material textures near the camera on every tier", () => {
  assert.equal(courierPhoneDetail(5, "low"), "near");
  assert.equal(courierPhoneDetail(25, "low"), "far");
  assert.equal(courierPhoneDetail(25, "high"), "near");
  assert.equal(courierPhoneDetail(5, "ultra"), "ultra");
  assert.equal(courierPhoneDetail(50, "ultra"), "near");
  assert.equal(courierPhoneDetail(100, "ultra"), "far");
  assert.equal(courierPhoneDetail(250, "ultra"), null);
});

test("each phone booth ships distant, near, and ultra models", () => {
  for (const phone of COURIER_PHONES) {
    for (const suffix of ["-lo", "", "-ultra"]) {
      const file = new URL(
        `../../../../public/models/courier/${phone.model}${suffix}.glb`,
        import.meta.url,
      );
      assert.ok(existsSync(file), file.pathname);
    }
  }
});

test("server-issued courier claim ids validate, attach to the active run, and survive reload", () => {
  assert.equal(COURIER_DURATION, 150_000);
  assert.equal(isCourierClaimId("c_abc12345"), true);
  assert.equal(isCourierClaimId("short"), false);
  assert.equal(isCourierClaimId("bad spaces here"), false);
  assert.equal(isCourierClaimId(123), false);

  for (const outcome of ["delivered", "expired", "seized", "abandoned"])
    assert.equal(isCourierResult(outcome), true);
  assert.equal(isCourierResult("lost"), false);

  assert.equal(courierXpForHealth(100), 50);
  assert.equal(courierXpForHealth(81), 40);
  assert.equal(courierXpForHealth(0), 0);
  assert.equal(courierXpForHealth(-1), 0);
  assert.equal(courierXpForHealth(101), 0);
  assert.equal(courierXpForHealth(50.5), 0);

  const chosen = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(chosen !== null);
  assert.equal(validCourierRoute(0, chosen), true);
  assert.equal(validCourierRoute(-1, chosen), false);
  assert.equal(validCourierRoute(COURIER_PICKUPS.length, chosen), false);
  assert.equal(validCourierRoute(0, COURIER_DROPS.length), false);

  const active = start();
  const run = active.courier.run;
  assert.ok(run);
  const claimId = "c_0123456789abcdef";
  assert.equal(attachCourierClaim(active, run.endsAt + 1, claimId), active);
  assert.equal(attachCourierClaim(active, run.endsAt, "bad"), active);
  const attached = attachCourierClaim(active, run.endsAt, claimId);
  assert.equal(attached.courier.run?.claimId, claimId);
  assert.equal(attachCourierClaim(attached, run.endsAt, claimId), attached);
  assert.equal(
    loadSave(JSON.stringify(attached), "Runner").courier.run?.claimId,
    claimId,
  );
  // Corrupt claimId is stripped on reload while keeping the valid run.
  const corruptClaim = {
    ...attached,
    courier: {
      ...attached.courier,
      run: { ...run, claimId: "bad claim id!" },
    },
  };
  assert.equal(
    loadSave(JSON.stringify(corruptClaim), "Runner").courier.run?.claimId,
    undefined,
  );
  // Finishing a run keeps offline/guest Street XP and drops claimId with run.
  const paid = finishCourier(
    attached,
    COURIER_DROPS[run.drop].at,
    0,
    now + 1000,
  );
  assert.equal(paid.courier.run, null);
  assert.equal(paid.progression.xp.street, 50);
});
