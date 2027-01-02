// src/game/save.property.test.ts: Property-based tests for save loading,
// validation, persistence planning and display-name helpers using fast-check.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { INTENSITIES, isIntensity } from "./effects/buzz.ts";
import { ALBUM_PLACES, CLOSET_SETS } from "./economy/collections.ts";
import { RECORD_IDS } from "./economy/records.ts";
import { isCoins } from "./economy/wallet.ts";
import { unlockedLook } from "./economy/shop.ts";
import {
  DEFAULT_LOOK,
  HAIR_COLORS,
  HAIR_STYLES,
  LIPS,
  OUTFIT_COLORS,
  OUTFITS,
  SKINS,
  SWIMSUITS,
  BROWS,
  EYESHADOWS,
  validateLook,
  validateSwim,
  type Look,
  type SwimLook,
} from "./avatar/look.ts";
import {
  cleanProfileId,
  createDefaultSave,
  generateGuestName,
  isValidDisplayName,
  loadSave,
  planPersist,
  sameSaveIdentity,
  serializeSave,
  type SaveV1,
} from "./save.ts";

const SEED = 0x1584_0001;
const RUNS = 100;

const hexColorArb = fc
  .integer({ min: 0, max: 0xffffff })
  .map((n) => `#${n.toString(16).padStart(6, "0")}`);

const validNameArb = fc
  .stringMatching(/^[A-Za-z0-9 _-]{2,16}$/)
  .filter((name) => name.trim() === name);

const validProfileIdArb = fc.stringMatching(/^[A-Za-z0-9_-]{1,64}$/);

const validLookArb: fc.Arbitrary<Look> = fc.record(
  {
    skin: fc.constantFrom(...SKINS.map((s) => s.id)),
    hairStyle: fc.constantFrom(...HAIR_STYLES.map((s) => s.id)),
    hairColor: fc.oneof(
      fc.constantFrom(...HAIR_COLORS.map((c) => c.id)),
      hexColorArb,
    ),
    lips: fc.oneof(fc.constantFrom(...LIPS.map((l) => l.id)), hexColorArb),
    brows: fc.constantFrom(...BROWS.map((b) => b.id)),
    outfit: fc.constantFrom(...OUTFITS.map((o) => o.id)),
    outfitColor: fc.oneof(
      fc.constantFrom(...OUTFIT_COLORS.map((c) => c.id)),
      hexColorArb,
    ),
    shadow: fc.oneof(
      fc.constantFrom(...EYESHADOWS.map((e) => e.id)),
      hexColorArb,
    ),
  },
  { noNullPrototype: true },
);

const validSwimArb: fc.Arbitrary<SwimLook> = fc.record(
  {
    style: fc.constantFrom(...SWIMSUITS.map((s) => s.id)),
    color: hexColorArb,
  },
  { noNullPrototype: true },
);

const validSaveArb: fc.Arbitrary<SaveV1> = fc
  .record(
    {
      name: validNameArb,
      look: validLookArb,
      swim: validSwimArb,
      coins: fc.integer({ min: 0, max: 1_000_000 }),
      muted: fc.boolean(),
      effects: fc.constantFrom(...INTENSITIES),
      panelOpen: fc.boolean(),
      strictChat: fc.boolean(),
      highAudio: fc.boolean(),
      softParanoia: fc.boolean(),
      onboarded: fc.boolean(),
      giftDay: fc.integer({ min: 0, max: 100_000 }),
      profileId: fc.option(validProfileIdArb, { nil: undefined }),
      xp: fc.record(
        {
          street: fc.integer({ min: 0, max: 100_000 }),
          fame: fc.integer({ min: 0, max: 100_000 }),
          hustle: fc.integer({ min: 0, max: 100_000 }),
        },
        { noNullPrototype: true },
      ),
      visited: fc.uniqueArray(fc.constantFrom(...ALBUM_PLACES), {
        maxLength: 6,
      }),
      sets: fc.uniqueArray(fc.constantFrom(...CLOSET_SETS.map((s) => s.id)), {
        maxLength: 3,
      }),
      records: fc.uniqueArray(fc.constantFrom(...RECORD_IDS), { maxLength: 5 }),
    },
    { noNullPrototype: true },
  )
  .map((fields) => {
    const base = createDefaultSave(fields.name);
    return {
      ...base,
      look: fields.look,
      swim: fields.swim,
      coins: fields.coins,
      progression: { ...base.progression, xp: fields.xp },
      visited: fields.visited,
      sets: fields.sets,
      records: fields.records,
      settings: {
        ...base.settings,
        muted: fields.muted,
        effects: fields.effects,
        panelOpen: fields.panelOpen,
        strictChat: fields.strictChat,
        highAudio: fields.highAudio,
        softParanoia: fields.softParanoia,
      },
      onboarded: fields.onboarded,
      giftDay: fields.giftDay,
      ...(fields.profileId !== undefined
        ? { profileId: fields.profileId }
        : {}),
    };
  });

test("loadSave never throws on arbitrary strings or null and returns valid core invariants", async () => {
  await fc.assert(
    fc.property(fc.option(fc.string(), { nil: null }), (raw) => {
      const save = loadSave(raw, "Guest1234");
      assert.equal(save.version, 1);
      assert.equal(isValidDisplayName(save.name), true);
      assert.equal(validateLook(save.look), true);
      assert.equal(validateSwim(save.swim), true);
      assert.equal(isCoins(save.coins), true);
      assert.equal(isIntensity(save.settings.effects), true);
      assert.ok(Array.isArray(save.wardrobe));
      assert.ok(Array.isArray(save.garage) && save.garage.length >= 1);
      if (save.profileId !== undefined) {
        assert.notEqual(cleanProfileId(save.profileId), undefined);
      }
    }),
    { numRuns: RUNS, seed: SEED },
  );
});

test("loadSave never throws on arbitrary JSON values", async () => {
  await fc.assert(
    fc.property(fc.jsonValue(), (value) => {
      const raw = JSON.stringify(value);
      const save = loadSave(raw, "Guest1234");
      assert.equal(save.version, 1);
      assert.equal(isValidDisplayName(save.name), true);
      assert.equal(validateLook(save.look), true);
      assert.equal(validateSwim(save.swim), true);
      assert.equal(isCoins(save.coins), true);
    }),
    { numRuns: RUNS, seed: SEED + 1 },
  );
});

test("valid saves round-trip through serializeSave and loadSave", async () => {
  await fc.assert(
    fc.property(validSaveArb, (save) => {
      const expected = {
        ...save,
        look: unlockedLook(save.look, save.wardrobe),
      };
      const loaded = loadSave(serializeSave(save), "Fallback");
      assert.deepEqual(loaded.progression.xp, save.progression.xp);
      assert.deepEqual(loaded.visited, save.visited);
      assert.deepEqual(loaded.sets, save.sets);
      assert.deepEqual(loaded.records, save.records);
      assert.deepEqual(loaded, expected);
      assert.deepEqual(loadSave(serializeSave(loaded), "Fallback"), loaded);
    }),
    { numRuns: RUNS, seed: SEED + 2 },
  );
});

test("validators never throw on arbitrary unknown inputs", async () => {
  await fc.assert(
    fc.property(fc.anything(), (value) => {
      if (isValidDisplayName(value)) {
        assert.equal(typeof value, "string");
        assert.ok(value.length >= 2 && value.length <= 16);
        assert.equal(value.trim(), value);
      }
      const profileId = cleanProfileId(value);
      if (profileId !== undefined) {
        assert.equal(typeof profileId, "string");
        assert.match(profileId, /^[A-Za-z0-9_-]{1,64}$/);
      }
    }),
    { numRuns: RUNS, seed: SEED + 3 },
  );
});

test("generateGuestName always yields a valid display name even for bad random values", async () => {
  await fc.assert(
    fc.property(
      fc.double({ noDefaultInfinity: false, noNaN: false }),
      (value) => {
        const name = generateGuestName(() => value);
        assert.equal(isValidDisplayName(name), true);
      },
    ),
    { numRuns: RUNS, seed: SEED + 4 },
  );
});

test("planPersist and sameSaveIdentity never throw on arbitrary stored strings", async () => {
  const base = createDefaultSave("Guest1234");
  const baseWithLook: SaveV1 = { ...base, look: { ...DEFAULT_LOOK } };
  await fc.assert(
    fc.property(
      fc.option(fc.string(), { nil: null }),
      fc.option(fc.string(), { nil: null }),
      (stored, lastKnown) => {
        const plan = planPersist(baseWithLook, stored, lastKnown, "Fallback");
        if ("write" in plan) {
          assert.equal(typeof plan.write, "string");
        } else {
          assert.equal(plan.adopt.version, 1);
          assert.equal(
            typeof sameSaveIdentity(baseWithLook, plan.adopt),
            "boolean",
          );
        }
      },
    ),
    { numRuns: RUNS, seed: SEED + 5 },
  );
});
