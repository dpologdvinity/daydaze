// src/net/networkProtocol.property.test.ts: Property-based tests for network
// protocol codecs and validators using fast-check.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import {
  MAX_CHAT_LENGTH,
  MAX_COORDINATE,
  MAX_GAME_DATA,
  MAX_HOME_ITEMS,
  MAX_PIECE_KEY,
  MAX_ROOM_ENTITIES,
  decodeClientMessage,
  decodeEntityDelta,
  decodeServerMessage,
  encodeClientMessage,
  encodeEntityDelta,
  encodeServerMessage,
  isLookShape,
  isNetworkId,
  normalizeYaw,
  type ClientMessage,
  type EntityDelta,
  type HomeShape,
  type LookShape,
  type ServerMessage,
} from "./networkProtocol.ts";

const SEED = 0x1584_0003;
const RUNS = 100;

const nonBlankString = (max: number) =>
  fc
    .string({ minLength: 1, maxLength: max })
    .filter((s) => s.trim().length > 0 && s.length <= max);

const networkIdArb = nonBlankString(32);
const roomIdArb = nonBlankString(64);
const coordArb = fc
  .integer({ min: -MAX_COORDINATE * 100, max: MAX_COORDINATE * 100 })
  .map((n) => n / 100);
const yawArb = fc.integer({ min: -3141, max: 3141 }).map((n) => n / 1000);
const timestampArb = fc.integer({ min: 0, max: 1_800_000_000_000 });

const lookShapeArb: fc.Arbitrary<LookShape> = fc.dictionary(
  fc
    .string({ minLength: 1, maxLength: 16 })
    .filter(
      (k) => k !== "__proto__" && k !== "constructor" && k !== "prototype",
    ),
  fc.string({ minLength: 0, maxLength: 32 }),
  { maxKeys: 12, noNullPrototype: true },
);

const homeShapeArb: fc.Arbitrary<HomeShape> = fc.record(
  {
    locked: fc.boolean(),
    guests: fc.constantFrom("look" as const, "use" as const),
    furniture: fc.array(
      fc.record(
        {
          id: nonBlankString(16),
          x: fc.integer({ min: -50, max: 50 }),
        },
        { noNullPrototype: true },
      ),
      { maxLength: 5 },
    ),
  },
  { noNullPrototype: true },
);

const entityDeltaArb: fc.Arbitrary<EntityDelta> = fc.record(
  {
    id: networkIdArb,
    x: coordArb,
    z: coordArb,
    yaw: yawArb,
    action: nonBlankString(24),
    timestamp: timestampArb,
  },
  { noNullPrototype: true },
);

const clientMessageArb: fc.Arbitrary<ClientMessage> = fc.oneof(
  fc.record(
    {
      type: fc.constant("join" as const),
      roomId: roomIdArb,
      name: nonBlankString(32),
      look: lookShapeArb,
      entity: entityDeltaArb,
    },
    { noNullPrototype: true },
  ),
  fc.constant({ type: "leave" as const }),
  fc.record(
    {
      type: fc.constant("update" as const),
      entity: entityDeltaArb,
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("chat" as const),
      text: nonBlankString(MAX_CHAT_LENGTH),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("emote" as const),
      emote: nonBlankString(24),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("game" as const),
      to: networkIdArb,
      data: nonBlankString(MAX_GAME_DATA),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("street" as const),
      data: nonBlankString(MAX_GAME_DATA),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("home" as const),
      home: homeShapeArb,
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("use" as const),
      key: nonBlankString(MAX_PIECE_KEY),
    },
    { noNullPrototype: true },
  ),
);

const serverMessageArb: fc.Arbitrary<ServerMessage> = fc.oneof(
  fc.record(
    {
      type: fc.constant("snapshot" as const),
      roomId: roomIdArb,
      entities: fc.uniqueArray(entityDeltaArb, {
        maxLength: 5,
        selector: (e) => e.id,
      }),
      time: timestampArb,
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("delta" as const),
      roomId: roomIdArb,
      entity: entityDeltaArb,
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("entity-leave" as const),
      roomId: roomIdArb,
      id: networkIdArb,
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("chat" as const),
      roomId: roomIdArb,
      id: networkIdArb,
      text: nonBlankString(MAX_CHAT_LENGTH),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("emote" as const),
      roomId: roomIdArb,
      id: networkIdArb,
      emote: nonBlankString(24),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("game" as const),
      roomId: roomIdArb,
      from: networkIdArb,
      data: nonBlankString(MAX_GAME_DATA),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("street" as const),
      roomId: roomIdArb,
      id: networkIdArb,
      data: nonBlankString(MAX_GAME_DATA),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("home" as const),
      roomId: roomIdArb,
      home: homeShapeArb,
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("pieces" as const),
      roomId: roomIdArb,
      off: fc.array(nonBlankString(MAX_PIECE_KEY), {
        maxLength: Math.min(10, MAX_HOME_ITEMS),
      }),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("occupancy" as const),
      roomId: roomIdArb,
      count: fc.integer({ min: 0, max: MAX_ROOM_ENTITIES }),
    },
    { noNullPrototype: true },
  ),
  fc.record(
    {
      type: fc.constant("profile" as const),
      roomId: roomIdArb,
      id: networkIdArb,
      name: nonBlankString(32),
      look: lookShapeArb,
    },
    { noNullPrototype: true },
  ),
);

test("decoders never throw on arbitrary strings or unknown objects", async () => {
  await fc.assert(
    fc.property(fc.oneof(fc.string(), fc.anything()), (raw) => {
      assert.doesNotThrow(() => {
        const delta = decodeEntityDelta(raw);
        if (delta) {
          assert.equal(isNetworkId(delta.id), true);
          assert.ok(
            Number.isFinite(delta.x) && Math.abs(delta.x) <= MAX_COORDINATE,
          );
          assert.ok(
            Number.isFinite(delta.z) && Math.abs(delta.z) <= MAX_COORDINATE,
          );
          assert.ok(delta.yaw > -Math.PI && delta.yaw <= Math.PI);
          assert.ok(Number.isFinite(delta.timestamp) && delta.timestamp >= 0);
        }
        decodeClientMessage(raw);
        decodeServerMessage(raw);
        isLookShape(raw);
      });
    }),
    { numRuns: RUNS, seed: SEED },
  );
});

test("isLookShape enforces entry count, key length, and string value bounds", async () => {
  await fc.assert(
    fc.property(fc.anything(), (value) => {
      if (isLookShape(value)) {
        const entries = Object.entries(value);
        assert.ok(entries.length <= 24);
        for (const [k, v] of entries) {
          assert.ok(k.length <= 32);
          assert.equal(typeof v, "string");
          const limit =
            k === "jewelry"
              ? 352
              : k === "makeup"
                ? 112
                : k === "wear"
                  ? 400
                  : 48;
          assert.ok(v.length <= limit);
        }
      }
    }),
    { numRuns: RUNS, seed: SEED + 1 },
  );
});

test("normalizeYaw maps moderate finite angles into (-pi, pi]", async () => {
  await fc.assert(
    fc.property(
      fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true }),
      (yaw) => {
        const normalized = normalizeYaw(yaw);
        assert.ok(
          normalized > -Math.PI && normalized <= Math.PI,
          `${yaw} -> ${normalized}`,
        );
      },
    ),
    { numRuns: RUNS, seed: SEED + 2 },
  );
});

test("valid entity deltas round-trip through encodeEntityDelta and decodeEntityDelta", async () => {
  await fc.assert(
    fc.property(entityDeltaArb, (delta) => {
      const encoded = encodeEntityDelta(delta);
      const decoded = decodeEntityDelta(encoded);
      assert.deepEqual(decoded, delta);
    }),
    { numRuns: RUNS, seed: SEED + 3 },
  );
});

test("valid client messages round-trip through encodeClientMessage and decodeClientMessage", async () => {
  await fc.assert(
    fc.property(clientMessageArb, (message) => {
      const encoded = encodeClientMessage(message);
      const decoded = decodeClientMessage(encoded);
      assert.deepEqual(decoded, message);
    }),
    { numRuns: RUNS, seed: SEED + 4 },
  );
});

test("valid server messages round-trip through encodeServerMessage and decodeServerMessage", async () => {
  await fc.assert(
    fc.property(serverMessageArb, (message) => {
      const encoded = encodeServerMessage(message);
      const decoded = decodeServerMessage(encoded);
      assert.deepEqual(decoded, message);
    }),
    { numRuns: RUNS, seed: SEED + 5 },
  );
});

test("isLookShape accepts a wear code exactly as long as decodeWear does", () => {
  const code = "a".repeat(400); // only the length matters to isLookShape
  assert.equal(code.length, 400);
  assert.equal(isLookShape({ wear: code }), true);
  assert.equal(isLookShape({ wear: `${code}x` }), false);
});
