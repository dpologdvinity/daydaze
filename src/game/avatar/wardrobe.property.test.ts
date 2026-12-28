// src/game/avatar/wardrobe.property.test.ts: Property-based tests for
// wardrobe wear encoding/decoding, slot rules, and look validation using
// fast-check.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { setActiveTier } from "../core/age.ts";
import { FABRICS } from "./fabrics.ts";
import { DEFAULT_LOOK, validateLook } from "./look.ts";
import {
  GARMENTS,
  SLOTS,
  decodeWear,
  encodeWear,
  garmentsIn,
  isWearValid,
  putOn,
  recolor,
  takeOff,
  type Garment,
  type Slot,
  type Wear,
  type Worn,
} from "./wardrobe.ts";

const SEED = 0x1584_0004;
const RUNS = 100;

const hexColorArb = fc
  .integer({ min: 0, max: 0xffffff })
  .map((n) => `#${n.toString(16).padStart(6, "0")}`);

const fabricIdArb = fc.constantFrom(...FABRICS.map((f) => f.id));

function wornArb(slot: Slot): fc.Arbitrary<Worn> {
  const list = garmentsIn(slot);
  return fc
    .record({
      id: fc.constantFrom(...list.map((g) => g.id)),
      color: hexColorArb,
      fabric: fc.option(fabricIdArb, { nil: undefined }),
    })
    .map(({ id, color, fabric }) =>
      fabric !== undefined ? { id, color, fabric } : { id, color },
    );
}

const optionalSlots = [
  "legwear",
  "outer",
  "hat",
  "bag",
  "belt",
  "scarf",
  "glove",
] as const;

const validWearArb: fc.Arbitrary<Wear> = fc
  .tuple(
    fc.oneof(
      fc.record({ dress: wornArb("dress") }),
      fc.record({ top: wornArb("top"), bottom: wornArb("bottom") }),
    ),
    fc.record({
      legwear: fc.option(wornArb("legwear"), { nil: undefined }),
      outer: fc.option(wornArb("outer"), { nil: undefined }),
      hat: fc.option(wornArb("hat"), { nil: undefined }),
      bag: fc.option(wornArb("bag"), { nil: undefined }),
      belt: fc.option(wornArb("belt"), { nil: undefined }),
      scarf: fc.option(wornArb("scarf"), { nil: undefined }),
      glove: fc.option(wornArb("glove"), { nil: undefined }),
    }),
  )
  .map(([core, extras]) => {
    const wear: Wear = { ...core };
    for (const slot of optionalSlots) {
      const value = extras[slot];
      if (value !== undefined) wear[slot] = value;
    }
    return wear;
  });

const anyGarmentArb: fc.Arbitrary<Garment> = fc.constantFrom(...GARMENTS);

test("decodeWear never throws on arbitrary input and only returns valid wear", async () => {
  setActiveTier("teen");
  await fc.assert(
    fc.property(fc.oneof(fc.string(), fc.anything()), (junk) => {
      const decoded = decodeWear(junk);
      if (decoded !== null) {
        assert.equal(isWearValid(decoded), true);
      }
    }),
    { numRuns: RUNS, seed: SEED },
  );
});

test("encodeWear and decodeWear round-trip valid wear codes and validateLook accepts them", async () => {
  setActiveTier("teen");
  await fc.assert(
    fc.property(validWearArb, (wear) => {
      assert.equal(isWearValid(wear), true);
      const encoded = encodeWear(wear);
      if (encoded.length <= 400) {
        assert.deepEqual(decodeWear(encoded), wear);
        assert.equal(validateLook({ ...DEFAULT_LOOK, wear: encoded }), true);
      } else {
        assert.equal(decodeWear(encoded), null);
      }
    }),
    { numRuns: RUNS, seed: SEED + 1 },
  );
});

test("validateLook never throws on arbitrary unknown inputs and rejects invalid wear", async () => {
  setActiveTier("teen");
  await fc.assert(
    fc.property(fc.anything(), (value) => {
      assert.doesNotThrow(() => {
        validateLook(value);
      });
    }),
    { numRuns: RUNS, seed: SEED + 2 },
  );

  await fc.assert(
    fc.property(
      fc.string().filter((s) => decodeWear(s) === null),
      (badWear) => {
        assert.equal(validateLook({ ...DEFAULT_LOOK, wear: badWear }), false);
      },
    ),
    { numRuns: RUNS, seed: SEED + 3 },
  );
});

test("putOn, takeOff, and recolor preserve isWearValid", async () => {
  setActiveTier("teen");
  await fc.assert(
    fc.property(
      validWearArb,
      anyGarmentArb,
      hexColorArb,
      fc.option(fabricIdArb, { nil: undefined }),
      fc.constantFrom(...SLOTS),
      (wear, g, color, fabricId, slot) => {
        assert.equal(isWearValid(putOn(wear, g.id, color, fabricId)), true);
        assert.equal(isWearValid(takeOff(wear, slot)), true);
        assert.equal(isWearValid(recolor(wear, color)), true);
      },
    ),
    { numRuns: RUNS, seed: SEED + 4 },
  );
});
