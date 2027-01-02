// src/client/flags.property.test.ts: Property-based tests for URL flag parsing
// and numeric bounds using fast-check.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { ROOM_IDS } from "../game/core/roomTypes.ts";
import { isRoomId, SOLO_ROOMS } from "../game/rooms.ts";
import { VIEW_IDS } from "./world/view.ts";
import { bootTier, inviteLink, parseCamFlag, readFlags } from "./flags.ts";

const SEED = 0x1584_0005;
const RUNS = 100;

const publicRoomArb = fc.constantFrom(
  ...ROOM_IDS.filter((id) => !SOLO_ROOMS.has(id)),
);
const qualityArb = fc.constantFrom(
  "low" as const,
  "high" as const,
  "ultra" as const,
);
const heistEndArb = fc.constantFrom("caught" as const, "escape" as const);

function assertFiniteInRange(value: number | null, min: number, max: number) {
  if (value !== null) {
    assert.ok(Number.isFinite(value) && value >= min && value <= max);
  }
}

function assertValidCam(cam: ReturnType<typeof parseCamFlag>) {
  if (cam === null) return;
  if (cam.kind === "relative") {
    assert.equal(cam.off.length, 3);
    assert.ok(cam.off.every(Number.isFinite));
    return;
  }
  assert.equal(cam.eye.length, 3);
  assert.equal(cam.look.length, 3);
  assert.ok(cam.eye.every(Number.isFinite));
  assert.ok(cam.look.every(Number.isFinite));
}

function assertValidFlags(search: string) {
  const flags = readFlags(search);
  assert.ok(
    flags.quality === null ||
      flags.quality === "low" ||
      flags.quality === "high" ||
      flags.quality === "ultra",
  );
  assert.equal(typeof flags.still, "boolean");
  assert.equal(typeof flags.debug, "boolean");
  assert.equal(typeof flags.adult, "boolean");
  assert.ok(flags.room === null || isRoomId(flags.room));
  assert.ok(flags.view === null || VIEW_IDS.includes(flags.view));
  assertFiniteInRange(flags.slide, 0, 1);
  if (flags.at !== null) {
    assert.ok(
      Number.isFinite(flags.at.position[0]) &&
        Number.isFinite(flags.at.position[1]) &&
        Number.isFinite(flags.at.yaw),
    );
  }
  if (flags.join !== null) {
    assert.equal(isRoomId(flags.join.room), true);
    assert.equal(SOLO_ROOMS.has(flags.join.room), false);
    assert.ok(
      Number.isInteger(flags.join.copy) &&
        flags.join.copy >= 1 &&
        flags.join.copy <= 99,
    );
  }
  assertFiniteInRange(flags.fov, 15, 120);
  assertFiniteInRange(flags.dist, 0.5, 100);
  assertFiniteInRange(flags.pitch, -85, 85);
  assertFiniteInRange(flags.height, -20, 60);
  assertValidCam(flags.cam);
  assert.ok(
    flags.heistend === null ||
      flags.heistend === "caught" ||
      flags.heistend === "escape",
  );
  assert.ok(flags.contest === null || flags.contest === "marina-derby");
}

test("readFlags never throws on arbitrary query strings and enforces all bounds", async () => {
  await fc.assert(
    fc.property(fc.string(), (search) => {
      assertValidFlags(search);
      assertValidFlags(`?${search}`);
    }),
    { numRuns: RUNS, seed: SEED },
  );
});

test("parseCamFlag and bootTier never throw on arbitrary input", async () => {
  await fc.assert(
    fc.property(
      fc.option(fc.string(), { nil: null }),
      fc.string(),
      (raw, search) => {
        const cam = parseCamFlag(raw);
        if (cam !== null) {
          if (cam.kind === "relative") {
            assert.ok(cam.off.every(Number.isFinite));
          } else {
            assert.ok(cam.eye.every(Number.isFinite));
            assert.ok(cam.look.every(Number.isFinite));
          }
        }
        const tier = bootTier(search, raw);
        assert.ok(
          tier === null ||
            tier === "low" ||
            tier === "high" ||
            tier === "ultra",
        );
      },
    ),
    { numRuns: RUNS, seed: SEED + 1 },
  );
});

test("valid flags and invite links round-trip through readFlags", async () => {
  await fc.assert(
    fc.property(
      qualityArb,
      publicRoomArb,
      fc.integer({ min: 1, max: 99 }),
      fc.integer({ min: 15, max: 120 }),
      fc.integer({ min: 1, max: 100 }),
      fc.integer({ min: -85, max: 85 }),
      fc.integer({ min: -20, max: 60 }),
      fc.integer({ min: 0, max: 100 }).map((n) => n / 100),
      heistEndArb,
      (quality, room, copy, fov, dist, pitch, height, slide, heistend) => {
        const query = `?quality=${quality}&room=${room}&join=${room}.${copy}&fov=${fov}&dist=${dist}&pitch=${pitch}&height=${height}&slide=${slide}&heistend=${heistend}&still=1&debug=1&adult=1`;
        const flags = readFlags(query);
        assert.equal(flags.quality, quality);
        assert.equal(flags.room, room);
        assert.deepEqual(flags.join, { room, copy });
        assert.equal(flags.fov, fov);
        assert.equal(flags.dist, dist);
        assert.equal(flags.pitch, pitch);
        assert.equal(flags.height, height);
        assert.equal(flags.slide, slide);
        assert.equal(flags.heistend, heistend);
        assert.equal(flags.still, true);
        assert.equal(flags.debug, true);
        assert.equal(flags.adult, true);

        const url = new URL(inviteLink("https://daydaze.example", room, copy));
        assert.deepEqual(readFlags(url.search).join, { room, copy });
      },
    ),
    { numRuns: RUNS, seed: SEED + 2 },
  );
});

const RECOGNIZED_FLAG_KEYS = [
  "quality",
  "still",
  "debug",
  "adult",
  "room",
  "view",
  "slide",
  "at",
  "yaw",
  "join",
  "fov",
  "dist",
  "pitch",
  "height",
  "cam",
  "heistend",
  "contest",
] as const;

const flagValueArb = fc.oneof(
  fc.constantFrom(
    "-1000",
    "-0.01",
    "0",
    "1.01",
    "100",
    "121",
    "9999",
    "NaN",
    "Infinity",
    "-Infinity",
    "0.5",
    "1",
    "15",
    "120",
    "-85",
    "85",
    "-20",
    "60",
    "plaza.0",
    "plaza.1",
    "plaza.99",
    "plaza.100",
    "1,2",
    "1,2,3",
    "1,2,3,4,5,6",
    "1,NaN,3",
    "low",
    "invalid",
    "",
  ),
  fc.double({ noDefaultInfinity: false, noNaN: false }).map(String),
  fc.string({ maxLength: 16 }),
);

test("readFlags enforces numeric bounds and valid enums on structured flag queries", async () => {
  await fc.assert(
    fc.property(
      fc.array(
        fc.tuple(fc.constantFrom(...RECOGNIZED_FLAG_KEYS), flagValueArb),
        { minLength: 1, maxLength: 8 },
      ),
      (pairs) => {
        const params = new URLSearchParams(pairs);
        assertValidFlags(`?${params.toString()}`);
      },
    ),
    { numRuns: RUNS, seed: SEED + 3 },
  );

  assert.equal(readFlags("?fov=14").fov, null);
  assert.equal(readFlags("?fov=121").fov, null);
  assert.equal(readFlags("?fov=NaN").fov, null);
  assert.equal(readFlags("?slide=-0.01").slide, null);
  assert.equal(readFlags("?slide=1.5").slide, null);
  assert.equal(readFlags("?dist=0.49").dist, null);
  assert.equal(readFlags("?dist=100.01").dist, null);
  assert.equal(readFlags("?pitch=-85.1").pitch, null);
  assert.equal(readFlags("?pitch=85.1").pitch, null);
  assert.equal(readFlags("?height=-20.1").height, null);
  assert.equal(readFlags("?height=60.1").height, null);
  assert.equal(readFlags("?join=plaza.0").join, null);
  assert.equal(readFlags("?join=plaza.100").join, null);
  assert.equal(readFlags("?cam=1,NaN,3").cam, null);
});
