// Food delivery: an order needs a real menu item, a courier arrives after the
// timer, and progress stays in 0 to 1.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DELIVERY_SECONDS,
  deliveryProgress,
  isDelivered,
  orderWithWallet,
  placeOrder,
} from "./delivery.ts";
import { FOOD_VENUES } from "./venues.ts";

const dish = FOOD_VENUES[0].menu[0];
const item = dish.id;

test("an order needs a real menu item", () => {
  assert.equal(placeOrder("not-a-real-item", 0), undefined);
  const order = placeOrder(item, 1000);
  assert.ok(order);
  assert.equal(order.itemId, item);
  assert.equal(order.placedAt, 1000);
  assert.equal(order.dueAt, 1000 + DELIVERY_SECONDS * 1000);
});

test("two orders in the same millisecond get unique ids", () => {
  const first = placeOrder(item, 5000);
  const second = placeOrder(item, 5000);
  assert.ok(first && second);
  assert.notEqual(first.id, second.id);
  const customA = placeOrder(item, 5000, "instance-a");
  const customB = placeOrder(item, 5000, "instance-b");
  assert.ok(customA && customB);
  assert.notEqual(customA.id, customB.id);
});

test("orderWithWallet charges the menu price and refuses unknown or unaffordable dishes", () => {
  assert.deepEqual(orderWithWallet(100, "not-a-real-item", 0), {
    ok: false,
    reason: "unknown",
  });
  assert.deepEqual(orderWithWallet(dish.price - 1, dish.id, 0), {
    ok: false,
    reason: "funds",
  });
  const paid = orderWithWallet(dish.price + 10, dish.id, 1234);
  assert.equal(paid.ok, true);
  if (paid.ok) {
    assert.equal(paid.coins, 10);
    assert.equal(paid.order.itemId, dish.id);
    assert.equal(paid.order.placedAt, 1234);
  }
  const second = orderWithWallet(dish.price, dish.id, 1234);
  assert.equal(second.ok, true);
  if (paid.ok && second.ok) {
    assert.notEqual(paid.order.id, second.order.id);
  }
});

test("a courier arrives after the timer and not before", () => {
  const order = placeOrder(item, 0);
  assert.ok(order);
  assert.equal(isDelivered(order, DELIVERY_SECONDS * 1000 - 1), false);
  assert.equal(isDelivered(order, DELIVERY_SECONDS * 1000), true);
});

test("progress runs from 0 to 1 and stays inside that range", () => {
  const order = placeOrder(item, 0);
  assert.ok(order);
  assert.equal(deliveryProgress(order, -500), 0);
  assert.equal(deliveryProgress(order, DELIVERY_SECONDS * 500), 0.5);
  assert.equal(deliveryProgress(order, DELIVERY_SECONDS * 5000), 1);
});
