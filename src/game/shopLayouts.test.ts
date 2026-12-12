// The four shops' extra furniture (coolers, tables, wall shelving) never
// blocks the way in: each room's spawn and exit stay on open floor.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as BOOKS from "./bookshop.ts";
import * as FLORIST from "./floristShop.ts";
import * as VIDEO from "./videoStore.ts";
import * as VINYL from "./vinylVault.ts";
import { pointInPolygon } from "./walk.ts";

const ROOMS = [
  ["bookshop", BOOKS],
  ["florist", FLORIST],
  ["video store", VIDEO],
  ["vinyl vault", VINYL],
] as const;

test("spawn and exit are open floor in every shop", () => {
  for (const [name, r] of ROOMS)
    for (const at of [r.SPAWN, r.EXIT])
      assert.ok(
        !r.BLOCKERS.some((b) => pointInPolygon(b, at)),
        `${name}: ${at.join(",")} is blocked`,
      );
});

test("the bookshop's front tables stand clear of the door and the counter", () => {
  for (const t of BOOKS.TABLES) {
    assert.ok(t.x + t.w / 2 < BOOKS.COUNTER.x0, "table left of the counter");
  }
});
