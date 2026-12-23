// Opening hours use local city weekdays, including overnight windows.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  serviceOpen,
  nextOpening,
  isServiceId,
  type ServiceId,
} from "./schedules.ts";

test("weekly schedules carry a late shift into the next morning", () => {
  assert.equal(serviceOpen("skate-diner", 6, 23.9), true);
  assert.equal(serviceOpen("skate-diner", 0, 1.5), true);
  assert.equal(serviceOpen("skate-diner", 0, 2), false);
  assert.equal(serviceOpen("skate-diner", 1, 1), false);
  assert.equal(serviceOpen("salon", 1, 12), false);
  assert.deepEqual(nextOpening("salon", 1, 12), { weekday: 2, hour: 10 });
});
test("outdoor vendors have distinct hours and end-exclusive closure", () => {
  assert.equal(serviceOpen("ice-cream", 2, 9.99), false);
  assert.equal(serviceOpen("ice-cream", 2, 10), true);
  assert.equal(serviceOpen("ice-cream", 2, 20), false);
  assert.equal(serviceOpen("hot-dog", 2, 23.9), true);
  assert.equal(serviceOpen("hot-dog", 3, 0), false);
  assert.equal(serviceOpen("night-market", 3, 0.5), true);
  assert.equal(serviceOpen("night-market", 3, 1), false);
  assert.deepEqual(nextOpening("night-market", 3, 4), { weekday: 3, hour: 17 });
});

test("everyday and weekly shop hours use their displayed reopening day", () => {
  assert.equal(isServiceId("salon"), true);
  assert.equal(isServiceId("city"), false);
  assert.equal(isServiceId(undefined), false);
  assert.equal(serviceOpen("florist", 0, 8), false);
  assert.equal(serviceOpen("florist", 0, 9), true);
  assert.equal(serviceOpen("espresso-lab", 0, 7.5), false);
  assert.equal(serviceOpen("espresso-lab", 1, 7.5), true);
  assert.deepEqual(nextOpening("patisserie", 0, 20), { weekday: 2, hour: 8 });
});

test("every staffed service honors its published opening and closing hours", () => {
  const hours: readonly (readonly [ServiceId, number, number, number])[] = [
    ["ice-cream", 3, 10, 20],
    ["pretzel", 3, 10, 21],
    ["churro", 3, 10, 21],
    ["hot-dog", 3, 11, 24],
    ["halal", 3, 11, 24],
    ["night-market", 3, 17, 25],
    ["patisserie", 3, 8, 18],
    ["boba-matcha", 3, 11, 21],
    ["boba-matcha", 5, 11, 23],
    ["espresso-lab", 3, 7, 18],
    ["espresso-lab", 6, 8, 17],
    ["market", 3, 6, 24],
    ["florist", 3, 8, 18],
    ["florist", 0, 9, 15],
    ["salon", 3, 10, 20],
    ["bookshop", 3, 10, 20],
    ["video-store", 3, 10, 20],
    ["skate-diner", 3, 11, 23],
    ["skate-diner", 5, 11, 26],
    ["kamayan-hall", 3, 11, 23],
    ["ramen-shop", 3, 11, 23],
    ["halo-halo-cafe", 3, 11, 21],
    ["galleria", 3, 10, 22],
    ["thrift-temple", 3, 10, 20],
    ["piercing", 3, 10, 20],
    ["vinyl-vault", 3, 10, 20],
    ["dealership", 3, 10, 20],
    ["green-haze", 3, 10, 22],
  ];
  for (const [id, weekday, start, end] of hours) {
    const at = (hour: number) =>
      serviceOpen(id, (weekday + Math.floor(hour / 24)) % 7, hour % 24);
    assert.equal(at(start - 0.01), false, `${id} opens early`);
    assert.equal(at(start), true, `${id} fails to open`);
    assert.equal(at(end - 0.01), true, `${id} closes early`);
    assert.equal(at(end), false, `${id} fails to close`);
  }
  assert.equal(serviceOpen("patisserie", 1, 12), false);
  assert.equal(serviceOpen("salon", 1, 12), false);
});
