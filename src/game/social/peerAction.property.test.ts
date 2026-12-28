// src/game/social/peerAction.property.test.ts: Property-based tests for peer
// action encoding/decoding and 13+ content tier filtering using fast-check.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { setActiveTier } from "../core/age.ts";
import { MOODS, type Mood } from "../avatar/look.ts";
import {
  RIMS,
  TINTS,
  UNDERGLOWS,
  WRAPS,
  type CarMods,
} from "../city/traffic/drive.ts";
import { DANCE_MOVE_IDS, type DanceMoveId } from "../dance/moves.ts";
import { isAdultMove, TOGETHER, type Pair } from "../dance/together.ts";
import { CARS } from "../driving/roster.ts";
import { SUBSTANCES, type Substance } from "../effects/substances.ts";
import {
  buzzTier,
  decodeAction,
  encodeAction,
  isOffFootAction,
  isSeatedAction,
  shownBuzz,
  shownUnder,
  type Driven,
  type Held,
  type Tier,
} from "./peerAction.ts";
import { REACTIONS, type ReactionId } from "./reactions.ts";

const SEED = 0x1584_0002;
const RUNS = 100;

const moodIds: readonly Mood[] = MOODS.map((m) => m.id);
const moodArb = fc.constantFrom(...moodIds);
const nonDanceMoodArb = fc.constantFrom(
  ...moodIds.filter((m) => m !== "dance"),
);
const danceArb = fc.constantFrom<DanceMoveId>(...DANCE_MOVE_IDS);
const safeDanceArb = fc.constantFrom<DanceMoveId>(
  ...DANCE_MOVE_IDS.filter((id) => !isAdultMove(id)),
);
const tierArb = fc.constantFrom<0 | Tier>(0, 1, 2, 3);
const substanceArb = fc.constantFrom<Substance>(...SUBSTANCES);
const reactionIds = Object.keys(REACTIONS).filter((k): k is ReactionId =>
  Object.hasOwn(REACTIONS, k),
);
const reactionArb = fc.constantFrom<ReactionId>(...reactionIds);
const safePairArb: fc.Arbitrary<Pair> = fc.record(
  {
    emote: fc.constantFrom(
      ...TOGETHER.filter((t) => !("adult" in t)).map((t) => t.id),
    ),
    role: fc.constantFrom("lead" as const, "follow" as const),
  },
  { noNullPrototype: true },
);
const allPairArb: fc.Arbitrary<Pair> = fc.record(
  {
    emote: fc.constantFrom(...TOGETHER.map((t) => t.id)),
    role: fc.constantFrom("lead" as const, "follow" as const),
  },
  { noNullPrototype: true },
);

const hexColorArb = fc
  .integer({ min: 0, max: 0xffffff })
  .map((n) => `#${n.toString(16).padStart(6, "0")}`);

const carModsArb: fc.Arbitrary<CarMods> = fc.record(
  {
    rims: fc.constantFrom(...RIMS.slice(1).map((m) => m.id)),
    glow: fc.constantFrom(...UNDERGLOWS.slice(1).map((m) => m.id)),
    tint: fc.constantFrom(...TINTS.slice(1).map((m) => m.id)),
    wrap: fc.constantFrom(...WRAPS.slice(1).map((m) => m.id)),
  },
  { requiredKeys: [], noNullPrototype: true },
);

const carArb: fc.Arbitrary<Driven> = fc.record(
  {
    id: fc.constantFrom(...CARS.map((c) => c.id)),
    color: hexColorArb,
    mods: carModsArb,
  },
  { noNullPrototype: true },
);

const seatArb: fc.Arbitrary<Held> = fc.record(
  {
    pose: fc.constantFrom(
      "sit" as const,
      "lie" as const,
      "stand" as const,
      "rise" as const,
    ),
    y: fc.integer({ min: -200, max: 2000 }).map((cm) => cm / 100),
  },
  { noNullPrototype: true },
);

test("decodeAction, isSeatedAction, and isOffFootAction never throw on arbitrary strings", async () => {
  setActiveTier("teen");
  await fc.assert(
    fc.property(fc.string(), (raw) => {
      const doing = decodeAction(raw);
      assert.ok(moodIds.includes(doing.mood));
      assert.equal(typeof isSeatedAction(raw), "boolean");
      assert.equal(typeof isOffFootAction(raw), "boolean");
    }),
    { numRuns: RUNS, seed: SEED },
  );
});

test("buzzTier is bounded and monotonic on arbitrary numbers", async () => {
  await fc.assert(
    fc.property(
      fc.double({ noDefaultInfinity: false, noNaN: false }),
      fc.double({ noDefaultInfinity: false, noNaN: false }),
      (a, b) => {
        const ta = buzzTier(a);
        const tb = buzzTier(b);
        assert.ok(ta === 0 || ta === 1 || ta === 2 || ta === 3);
        assert.ok(tb === 0 || tb === 1 || tb === 2 || tb === 3);
        if (Number.isFinite(a) && Number.isFinite(b) && a <= b) {
          assert.ok(ta <= tb);
        }
      },
    ),
    { numRuns: RUNS, seed: SEED + 1 },
  );
});

test("13+ tier never shows buzz or substance tags and never decodes adult emotes or moves", async () => {
  setActiveTier("teen");
  const craftedArb = fc.oneof(
    fc.string(),
    fc
      .tuple(allPairArb, tierArb, fc.option(substanceArb, { nil: undefined }))
      .map(([pair, buzz, under]) =>
        encodeAction(
          "idle",
          "groove",
          undefined,
          undefined,
          buzz,
          pair,
          false,
          false,
          undefined,
          under,
        ),
      ),
    fc
      .tuple(danceArb, tierArb, fc.option(substanceArb, { nil: undefined }))
      .map(([dance, buzz, under]) =>
        encodeAction(
          "dance",
          dance,
          undefined,
          undefined,
          buzz,
          undefined,
          false,
          false,
          undefined,
          under,
        ),
      ),
  );
  await fc.assert(
    fc.property(craftedArb, (action) => {
      const doing = decodeAction(action);
      assert.equal(shownBuzz(doing.buzz, "teen"), undefined);
      assert.equal(shownUnder(doing.under, "teen"), undefined);
      if (doing.pair) {
        const entry = TOGETHER.find((t) => t.id === doing.pair?.emote);
        assert.equal(entry !== undefined && "adult" in entry, false);
      }
      if (doing.dance) {
        assert.equal(isAdultMove(doing.dance), false);
      }
    }),
    { numRuns: RUNS, seed: SEED + 2 },
  );
});

test("encodeAction round-trips moods, dances, seats, rides, jumps, reactions, pairs, and cars", async () => {
  setActiveTier("teen");
  await fc.assert(
    fc.property(
      nonDanceMoodArb,
      safeDanceArb,
      tierArb,
      fc.option(substanceArb, { nil: undefined }),
      (mood, dance, buzz, under) => {
        const encoded = encodeAction(
          mood,
          dance,
          undefined,
          undefined,
          buzz,
          undefined,
          false,
          false,
          undefined,
          under,
        );
        assert.ok(encoded.length <= 24, `too long: ${encoded}`);
        const decoded = decodeAction(encoded);
        assert.equal(decoded.mood, mood);
        assert.equal(decoded.buzz ?? 0, buzz);
        assert.equal(decoded.under, under);
      },
    ),
    { numRuns: RUNS, seed: SEED + 3 },
  );

  await fc.assert(
    fc.property(
      safeDanceArb,
      tierArb,
      fc.option(substanceArb, { nil: undefined }),
      (dance, buzz, under) => {
        const encoded = encodeAction(
          "dance",
          dance,
          undefined,
          undefined,
          buzz,
          undefined,
          false,
          false,
          undefined,
          under,
        );
        assert.ok(encoded.length <= 24, `too long: ${encoded}`);
        const decoded = decodeAction(encoded);
        assert.equal(decoded.mood, "dance");
        assert.equal(decoded.buzz ?? 0, buzz);
        assert.equal(decoded.under, under);
        const tagLen = (buzz ? 2 : 0) + (under ? 2 : 0);
        if (`dance:${dance}`.length + tagLen <= 24) {
          assert.equal(decoded.dance, dance);
        } else {
          assert.equal(decoded.dance, undefined);
        }
      },
    ),
    { numRuns: RUNS, seed: SEED + 4 },
  );

  await fc.assert(
    fc.property(
      seatArb,
      tierArb,
      fc.option(substanceArb, { nil: undefined }),
      (seat, buzz, under) => {
        const encoded = encodeAction(
          "idle",
          "groove",
          seat,
          undefined,
          buzz,
          undefined,
          false,
          false,
          undefined,
          under,
        );
        assert.ok(encoded.length <= 24, `too long: ${encoded}`);
        const decoded = decodeAction(encoded);
        assert.deepEqual(decoded.seat, seat);
        assert.equal(decoded.buzz ?? 0, buzz);
        assert.equal(decoded.under, under);
      },
    ),
    { numRuns: RUNS, seed: SEED + 5 },
  );

  await fc.assert(
    fc.property(
      carArb,
      fc.boolean(),
      tierArb,
      fc.option(substanceArb, { nil: undefined }),
      (car, courier, buzz, under) => {
        const driven: Driven = courier ? { ...car, courier: true } : car;
        const encoded = encodeAction(
          "idle",
          "groove",
          undefined,
          driven,
          buzz,
          undefined,
          false,
          false,
          undefined,
          under,
        );
        assert.ok(encoded.length <= 24, `too long: ${encoded}`);
        const decoded = decodeAction(encoded);
        const baseLen = `c:00000000${car.id}`.length;
        const fullTagLen = (buzz ? 2 : 0) + (under ? 2 : 0);
        if (baseLen + fullTagLen <= 24) {
          assert.equal(decoded.car?.id, car.id);
          assert.equal(decoded.car?.color, car.color.toLowerCase());
          assert.deepEqual(decoded.car?.mods, car.mods);
          assert.equal(decoded.car?.courier, courier ? true : undefined);
          assert.equal(decoded.buzz ?? 0, buzz);
          assert.equal(decoded.under, under);
        }
      },
    ),
    { numRuns: RUNS, seed: SEED + 6 },
  );

  await fc.assert(
    fc.property(
      safePairArb,
      reactionArb,
      moodArb,
      tierArb,
      fc.option(substanceArb, { nil: undefined }),
      (pair, react, mood, buzz, under) => {
        const rideEncoded = encodeAction(
          mood,
          "groove",
          undefined,
          undefined,
          buzz,
          undefined,
          true,
          false,
          undefined,
          under,
        );
        assert.ok(rideEncoded.length <= 24);
        const rideDecoded = decodeAction(rideEncoded);
        assert.equal(rideDecoded.ride, true);
        assert.equal(rideDecoded.buzz ?? 0, buzz);
        assert.equal(rideDecoded.under, under);

        const jumpEncoded = encodeAction(
          mood,
          "groove",
          undefined,
          undefined,
          buzz,
          undefined,
          false,
          true,
          undefined,
          under,
        );
        assert.ok(jumpEncoded.length <= 24);
        const jumpDecoded = decodeAction(jumpEncoded);
        assert.equal(jumpDecoded.jump, true);
        assert.equal(jumpDecoded.buzz ?? 0, buzz);
        assert.equal(jumpDecoded.under, under);

        const reactEncoded = encodeAction(
          mood,
          "groove",
          undefined,
          undefined,
          buzz,
          undefined,
          false,
          false,
          react,
          under,
        );
        assert.ok(reactEncoded.length <= 24);
        const reactDecoded = decodeAction(reactEncoded);
        assert.equal(reactDecoded.react, react);
        assert.equal(reactDecoded.buzz ?? 0, buzz);
        assert.equal(reactDecoded.under, under);

        const pairEncoded = encodeAction(
          mood,
          "groove",
          undefined,
          undefined,
          buzz,
          pair,
          false,
          false,
          undefined,
          under,
        );
        assert.ok(pairEncoded.length <= 24);
        const pairDecoded = decodeAction(pairEncoded);
        assert.deepEqual(pairDecoded.pair, pair);
        assert.equal(pairDecoded.buzz ?? 0, buzz);
        assert.equal(pairDecoded.under, under);
      },
    ),
    { numRuns: RUNS, seed: SEED + 7 },
  );
});

test("shownBuzz and shownUnder pass values at adult tier and drop them at teen tier", async () => {
  await fc.assert(
    fc.property(
      fc.option(fc.constantFrom<Tier>(1, 2, 3), { nil: undefined }),
      fc.option(substanceArb, { nil: undefined }),
      (buzz, under) => {
        assert.equal(shownBuzz(buzz, "teen"), undefined);
        assert.equal(shownUnder(under, "teen"), undefined);
        assert.equal(shownBuzz(buzz, "adult"), buzz);
        assert.equal(shownUnder(under, "adult"), under);
      },
    ),
    { numRuns: RUNS, seed: SEED + 8 },
  );
});
