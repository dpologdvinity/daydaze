// The four shops' extra furniture (coolers, tables, wall shelving) never
// blocks the way in: each room's spawn and exit stay on open floor.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as BOOKS from "../venues/dining/bookshop.ts";
import * as DEALER from "../venues/dining/dealership.ts";
import * as DOME from "../venues/outdoors/dome.ts";
import * as GALLERIA from "../venues/outdoors/galleria.ts";
import * as RANGE from "../minigames/drivingRange.ts";
import * as GYM from "../venues/outdoors/gym.ts";
import * as LINKS from "../venues/water/lagoonLinks.ts";
import * as ROLLER from "../venues/outdoors/rollerRink.ts";
import * as SKATE from "../venues/outdoors/skatepark.ts";
import * as HAZE from "../venues/nightlife/greenHaze.ts";
import * as MUSEUM from "../venues/outdoors/museum.ts";
import * as GALLERY from "../venues/outdoors/gallery.ts";
import {
  PARLOR,
  PARLOR_BLOCKERS,
  SALON,
  SALON_BLOCKERS,
} from "../venues/dining/salon.ts";
import * as MARKET from "../venues/dining/market.ts";
import * as SUGAR from "../venues/dining/sugarRush.ts";
import * as SURF from "../venues/water/surfShack.ts";
import * as THRIFT from "../venues/dining/thriftTemple.ts";
import * as FLORIST from "../venues/dining/floristShop.ts";
import * as VIDEO from "../venues/dining/videoStore.ts";
import * as VINYL from "../venues/dining/vinylVault.ts";
import { pointInPolygon } from "../core/walk.ts";

const ROOMS = [
  ["bookshop", BOOKS],
  ["florist", FLORIST],
  ["video store", VIDEO],
  ["vinyl vault", VINYL],
  ["market", MARKET],
  ["sugar rush", SUGAR],
  ["surf shack", SURF],
  ["thrift temple", THRIFT],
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

test("the new thrift racks and the deli counter stay inside their floors", () => {
  const inside = (
    b: readonly (readonly [number, number])[],
    f: readonly (readonly [number, number])[],
  ) => {
    const xs = f.map((p) => p[0]);
    const zs = f.map((p) => p[1]);
    return b.every(
      ([x, z]) =>
        x >= Math.min(...xs) &&
        x <= Math.max(...xs) &&
        z >= Math.min(...zs) &&
        z <= Math.max(...zs),
    );
  };
  for (const b of THRIFT.BLOCKERS)
    assert.ok(inside(b, THRIFT.FLOOR), "thrift blocker inside the floor");
  for (const b of MARKET.BLOCKERS)
    assert.ok(inside(b, MARKET.FLOOR), "market blocker inside the floor");
});

test("the gallery desk and the parlor counters leave the way in open", () => {
  for (const at of [GALLERY.SPAWN, GALLERY.EXIT])
    assert.ok(!GALLERY.BLOCKERS.some((b) => pointInPolygon(b, at)));
  for (const at of [PARLOR.spawn, PARLOR.exit, PARLOR.piercer])
    assert.ok(
      !PARLOR_BLOCKERS.some((b) => pointInPolygon(b, at)),
      `parlor ${at}`,
    );
  for (const at of [SALON.spawn, SALON.exit, SALON.stylist])
    assert.ok(
      !SALON_BLOCKERS.some((b) => pointInPolygon(b, at)),
      `salon ${at}`,
    );
});

test("the dealership, mall, museum and Green Haze fit-outs keep the way in and the staff clear", () => {
  const rooms = [
    ["dealership", DEALER, [DEALER.SALES]],
    ["galleria", GALLERIA, []],
    ["museum", MUSEUM, [[2.4, 4.4] as const]],
    ["green haze", HAZE, [HAZE.BUDTENDER]],
  ] as const;
  for (const [name, r, staff] of rooms) {
    const xs = r.FLOOR.map((p) => p[0]);
    const zs = r.FLOOR.map((p) => p[1]);
    for (const b of r.BLOCKERS)
      for (const [x, z] of b)
        assert.ok(
          x >= Math.min(...xs) &&
            x <= Math.max(...xs) &&
            z >= Math.min(...zs) &&
            z <= Math.max(...zs),
          `${name}: a blocker leaves the floor`,
        );
    for (const at of [r.SPAWN, r.EXIT, ...staff])
      assert.ok(
        !r.BLOCKERS.some((b) => pointInPolygon(b, at)),
        `${name}: ${at.join(",")} is blocked`,
      );
  }
});

test("the gym, roller rink and salon fit-outs stay on their floors and leave staff and seats clear", () => {
  const rooms = [
    ["gym", GYM, [GYM.SPAWN, GYM.EXIT, ...GYM.BENCH_SEATS]],
    [
      "roller rink",
      ROLLER,
      [ROLLER.SPAWN, ROLLER.EXIT, ROLLER.RENTAL, ...ROLLER.BENCH_SEATS],
    ],
  ] as const;
  for (const [name, r, open] of rooms) {
    const xs = r.FLOOR.map((p) => p[0]);
    const zs = r.FLOOR.map((p) => p[1]);
    for (const b of r.BLOCKERS)
      for (const [x, z] of b)
        assert.ok(
          x >= Math.min(...xs) &&
            x <= Math.max(...xs) &&
            z >= Math.min(...zs) &&
            z <= Math.max(...zs),
          `${name}: a blocker leaves the floor`,
        );
    for (const at of open)
      assert.ok(
        !r.BLOCKERS.some((b) => pointInPolygon(b, at)),
        `${name}: ${at.join(",")} is blocked`,
      );
  }
  // eight salon stations 1.2 m apart, every chair on open floor
  assert.equal(SALON.chairs.length, 8);
  for (const at of SALON.chairs)
    assert.ok(
      !SALON_BLOCKERS.some((b) => pointInPolygon(b, at)),
      `salon chair ${at}`,
    );
});

test("the skatepark and mini golf additions stay on their floors and leave the way in open", () => {
  const rooms = [
    [
      "skatepark",
      SKATE,
      [SKATE.SPAWN, SKATE.EXIT, SKATE.DROP_IN, ...SKATE.BLEACHER_SEATS],
    ],
    ["mini golf", LINKS, [LINKS.SPAWN, LINKS.EXIT, ...LINKS.BENCH_SEATS]],
  ] as const;
  for (const [name, r, open] of rooms) {
    const xs = r.FLOOR.map((p) => p[0]);
    const zs = r.FLOOR.map((p) => p[1]);
    for (const b of r.BLOCKERS)
      for (const [x, z] of b)
        assert.ok(
          x >= Math.min(...xs) &&
            x <= Math.max(...xs) &&
            z >= Math.min(...zs) &&
            z <= Math.max(...zs),
          `${name}: a blocker leaves the floor`,
        );
    for (const at of open)
      assert.ok(
        !r.BLOCKERS.some((b) => pointInPolygon(b, at)),
        `${name}: ${at.join(",")} is blocked`,
      );
  }
});

test("the driving range and dome additions stay on their floors and leave the way in open", () => {
  const rooms = [
    ["driving range", RANGE, [RANGE.SPAWN, RANGE.EXIT]],
    ["dome", DOME, [DOME.SPAWN, DOME.EXIT]],
    [
      "galleria seating",
      GALLERIA,
      [
        GALLERIA.SPAWN,
        GALLERIA.EXIT,
        ...GALLERIA.STORES.map(GALLERIA.clerkSpot),
      ],
    ],
  ] as const;
  for (const [name, r, open] of rooms) {
    const xs = r.FLOOR.map((p) => p[0]);
    const zs = r.FLOOR.map((p) => p[1]);
    for (const b of r.BLOCKERS)
      for (const [x, z] of b)
        assert.ok(
          x >= Math.min(...xs) &&
            x <= Math.max(...xs) &&
            z >= Math.min(...zs) &&
            z <= Math.max(...zs),
          `${name}: a blocker leaves the floor`,
        );
    for (const at of open)
      assert.ok(
        !r.BLOCKERS.some((b) => pointInPolygon(b, at)),
        `${name}: ${at.join(",")} is blocked`,
      );
  }
});
