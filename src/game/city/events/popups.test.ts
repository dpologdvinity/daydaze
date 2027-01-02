// Tests for public pop-ups, their predictable rotation and merchant purchases.
import assert from "node:assert/strict";
import test from "node:test";
import { isBlocked } from "../../area.ts";
import { CITY_AREA } from "../layout.ts";
import { cityEventAt, stillJoinable } from "./cityEvents.ts";
import {
  POPUP_KINDS,
  POPUP_LENGTH,
  POPUP_SLOT,
  popupKind,
  popupStart,
  popupSlotFrom,
  nextPopupIn,
  isPopupKind,
} from "./popups.ts";
import { popupStock, buyPopupItem } from "./popupMerchant.ts";

test("each kind recurs in its own slot, with one event at a time", () => {
  for (let slot = 1000; slot < 1030; slot++) {
    const kind = popupKind(slot);
    const start = popupStart(slot);
    assert.ok(start >= slot * POPUP_SLOT);
    assert.ok(start + POPUP_LENGTH <= (slot + 1) * POPUP_SLOT);
    assert.equal(cityEventAt(kind, start - 1), null);
    const live = cityEventAt(kind, start);
    assert.ok(live);
    assert.equal(live.slot, slot);
    assert.equal(live.left, POPUP_LENGTH);
    for (const dx of [-2, 0, 2])
      for (const dz of [-2, 0, 2])
        assert.equal(
          isBlocked(CITY_AREA, [live.where[0] + dx, live.where[1] + dz]),
          false,
        );
    assert.ok(stillJoinable(live, live.where, start + 1));
    assert.equal(cityEventAt(kind, start + POPUP_LENGTH), null);
    for (const other of POPUP_KINDS) {
      if (other !== kind) assert.equal(cityEventAt(other, start), null);
      assert.ok(
        popupSlotFrom(other, slot) >= slot &&
          popupSlotFrom(other, slot) < slot + 3,
      );
    }
    assert.equal(nextPopupIn(kind, start - 1), 1);
    assert.equal(nextPopupIn(kind, start), 0);
    assert.equal(
      nextPopupIn(kind, start + POPUP_LENGTH),
      popupStart(slot + 3) - start - POPUP_LENGTH,
    );
  }
  assert.equal(popupKind(-1), "popup-party");
  assert.equal(popupSlotFrom("traveling-merchant", -2), -2);
  assert.equal(isPopupKind("heist"), false);
  for (const kind of POPUP_KINDS) assert.ok(isPopupKind(kind));
});

test("merchant rotates known stock and validates purchases against that occurrence", () => {
  const slot = popupSlotFrom("traveling-merchant", 1000);
  const at = popupStart(slot);
  const event = cityEventAt("traveling-merchant", at);
  assert.ok(event);
  const item = popupStock(slot);
  assert.notEqual(popupStock(slot + 3).id, item.id);
  const wallet = { coins: 500, wardrobe: [] };
  assert.deepEqual(buyPopupItem(wallet, slot, item.id, event.where, at), {
    ok: true,
    state: { coins: 500 - item.price, wardrobe: [item.id] },
  });
  assert.deepEqual(buyPopupItem(wallet, slot, "invented", event.where, at), {
    ok: false,
    reason: "unknown",
  });
  assert.deepEqual(
    buyPopupItem({ coins: 0, wardrobe: [] }, slot, item.id, event.where, at),
    { ok: false, reason: "broke" },
  );
  assert.deepEqual(
    buyPopupItem(
      { coins: 500, wardrobe: [item.id] },
      slot,
      item.id,
      event.where,
      at,
    ),
    { ok: false, reason: "owned" },
  );
  assert.deepEqual(buyPopupItem(wallet, slot, item.id, [999, 999], at), {
    ok: false,
    reason: "unknown",
  });
  assert.deepEqual(
    buyPopupItem(wallet, slot, item.id, event.where, at + POPUP_LENGTH),
    { ok: false, reason: "unknown" },
  );
  assert.deepEqual(buyPopupItem(wallet, slot + 3, item.id, event.where, at), {
    ok: false,
    reason: "unknown",
  });
});
