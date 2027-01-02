// The wire protocol: compact position deltas that round, a decoder that validates
// every field and normalizes yaw, and bounded look shapes within the wire limit.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  JEWELRY_SLOTS,
  NO_JEWELRY,
  decodeJewelry,
  encodeJewelry,
  piecesFor,
  wearPiece,
} from "../game/avatar/jewelry.ts";
import {
  DEFAULT_FACE,
  DEFAULT_LOOK,
  DEFAULT_MAKEUP,
  NATURAL_LIMBS,
  NO_PIERCINGS,
  decodeFace,
  decodeMakeup,
  encodeFace,
  FACE_SLIDERS,
  encodeLimbs,
  encodeMakeup,
  encodePiercings,
  encodeSwim,
  validateLook,
} from "../game/avatar/look.ts";
import {
  CLOSE_CODES,
  encodeEntityDelta,
  decodeEntityDelta,
  encodeClientMessage,
  decodeClientMessage,
  encodeServerMessage,
  decodeServerMessage,
  isLookShape,
  type EntityDelta,
  type ClientMessage,
  type ServerMessage,
} from "./networkProtocol.ts";

const entity: EntityDelta = {
  id: "a1",
  x: 12.344,
  z: -8.067,
  yaw: 1.57079,
  action: "idle",
  timestamp: 1728000000000,
};
const rounded = { ...entity, x: 12.34, z: -8.07, yaw: 1.571 };
const look = { hair: "bob", top: "tee-pink" };

test("standard delta is under 48 UTF-8 bytes and rounds to centimeters and milliradians", () => {
  const raw = encodeEntityDelta(entity);
  assert.ok(new TextEncoder().encode(raw).length < 48);
  assert.deepEqual(decodeEntityDelta(raw), rounded);
});

test("delta decoder validates every field and never coerces corrupt values", () => {
  const valid: unknown[] = ["a1", 12, -8, 0, "idle", 1728000000000];
  const corrupt: [number, unknown[]][] = [
    [0, ["", "a".repeat(33), 12]],
    [1, [NaN, Infinity, -100001, 100001, "1"]],
    [2, [null, -Infinity, 100001]],
    [3, [NaN, Infinity, -Infinity, "0", null]],
    [4, ["", "a".repeat(25), {}]],
    [5, [NaN, Infinity, -1, "123"]],
  ];
  for (const [index, values] of corrupt) {
    for (const value of values) {
      const tuple = [...valid];
      tuple[index] = value;
      assert.equal(decodeEntityDelta(tuple), null);
    }
  }
  for (const raw of [null, undefined, {}, "{", "null", [], [...valid, 1]])
    assert.equal(decodeEntityDelta(raw), null);
  assert.deepEqual(decodeEntityDelta(["a", -100000, 100000, 1, "run", 0]), {
    id: "a",
    x: -100000,
    z: 100000,
    yaw: 1,
    action: "run",
    timestamp: 0,
  });
});

test("delta decoder normalizes yaw into (-π, π]", () => {
  const yawOf = (yaw: number) =>
    decodeEntityDelta({ ...rounded, yaw })?.yaw ?? NaN;
  assert.equal(yawOf(Math.PI), Math.PI);
  assert.equal(yawOf(-Math.PI), Math.PI);
  assert.equal(yawOf(0), 0);
  assert.ok(Math.abs(yawOf(3 * Math.PI) - Math.PI) < 1e-9);
  assert.ok(Math.abs(yawOf(-Math.PI / 2 + 4 * Math.PI) + Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(yawOf(4) - (4 - 2 * Math.PI)) < 1e-9);
  for (const yaw of [1e300, -1e300, 7, -7]) {
    const value = yawOf(yaw);
    assert.ok(value > -Math.PI && value <= Math.PI, `${yaw} -> ${value}`);
  }
});

test("look shapes are plain string records with bounded keys and values", () => {
  assert.equal(isLookShape(look), true);
  assert.equal(isLookShape({}), true);
  assert.equal(isLookShape(Object.create(null)), true);
  const full = Object.fromEntries(
    Array.from({ length: 24 }, (_, i) => [`k${i}`, "v"]),
  );
  assert.equal(isLookShape(full), true);
  for (const value of [
    null,
    "bob",
    [],
    ["bob"],
    new Date(),
    { hair: 1 },
    { hair: "x".repeat(49) },
    { ["k".repeat(33)]: "v" },
    { ...full, extra: "v" },
  ])
    assert.equal(isLookShape(value), false);
  // the longest makeup code (a wide code: "!", 52 digits, four RGB colors)
  // is 85 chars; anything longer is not a code
  assert.equal(isLookShape({ makeup: "m".repeat(85) }), true);
  // the longest face code (two iris colors) is 49 chars
  assert.equal(isLookShape({ face: "f".repeat(49) }), true);
  assert.equal(isLookShape({ face: "f".repeat(65) }), false);
  assert.equal(isLookShape({ makeup: "m".repeat(113) }), false);
});

test("a look with every optional field is valid and fits the wire limit (client and server share both checks)", () => {
  const full = {
    ...DEFAULT_LOOK,
    face: encodeFace({
      ...DEFAULT_FACE,
      noseLength: 1,
      chinDepth: -1,
      eyeColor: "#123abc",
    }),
    makeup: encodeMakeup({
      ...DEFAULT_MAKEUP,
      blush: "#123456",
      highlight: "#abcdef",
    }),
    piercings: encodePiercings(NO_PIERCINGS),
    gait: "wheelchair",
    shoes: "boots",
    swim: encodeSwim({ style: "bikini", color: "#ff2f9a" }),
    pronouns: "they/them",
    body: "masculine",
    beard: "full",
    limbs: encodeLimbs({ ...NATURAL_LIMBS, legL: "prosthetic" }),
    tieColor: "#12ab34",
  };
  assert.ok(Object.keys(full).length > 16, "more keys than the old limit");
  assert.equal(validateLook(full), true);
  assert.equal(isLookShape(full), true);
});

const clients: ClientMessage[] = [
  {
    type: "join",
    roomId: "downtown-plaza",
    name: "MangoGuest4821",
    look,
    entity: rounded,
  },
  { type: "leave" },
  { type: "update", entity: rounded },
  { type: "chat", text: "Hello 🦁" },
  { type: "emote", emote: "wave" },
  { type: "game", to: "b2", data: '{"k":"draw","n":3}' },
  { type: "street", data: '{"k":"walker","i":3,"t":1,"speed":9,"dir":0.4}' },
];
const servers: ServerMessage[] = [
  { type: "snapshot", roomId: "downtown-plaza", entities: [rounded] },
  { type: "delta", roomId: "downtown-plaza", entity: rounded },
  { type: "entity-leave", roomId: "downtown-plaza", id: "a1" },
  { type: "chat", roomId: "downtown-plaza", id: "a1", text: "Hello 🦁" },
  { type: "emote", roomId: "downtown-plaza", id: "a1", emote: "wave" },
  { type: "occupancy", roomId: "downtown-plaza", count: 1 },
  {
    type: "profile",
    roomId: "downtown-plaza",
    id: "a1",
    name: "MangoGuest4821",
    look,
  },
  { type: "game", roomId: "downtown-plaza", from: "a1", data: "{}" },
  { type: "street", roomId: "downtown-plaza", id: "a1", data: "{}" },
  {
    type: "snapshot",
    roomId: "downtown-plaza",
    entities: [rounded],
    time: 1_763_500_000_123,
  },
];

test("every directional message round trips through JSON framing", () => {
  for (const message of clients) {
    assert.deepEqual(
      decodeClientMessage(encodeClientMessage(message)),
      message,
    );
    assert.deepEqual(decodeClientMessage(message), message);
  }
  for (const message of servers) {
    assert.deepEqual(
      decodeServerMessage(encodeServerMessage(message)),
      message,
    );
    assert.deepEqual(decodeServerMessage(message), message);
  }
});

test("frames reject unknown types, invalid fields, oversized packets and duplicate snapshot IDs", () => {
  for (const raw of [
    null,
    1,
    [],
    "{",
    "x".repeat(65537),
    { type: "unknown" },
    { ...clients[0], roomId: "" },
    { ...clients[0], roomId: "r".repeat(65) },
    { ...clients[0], name: "" },
    { ...clients[0], name: "n".repeat(33) },
    { ...clients[0], look: { hair: 1 } },
    { type: "join", roomId: "r", entity: rounded },
    { type: "update", entity: { ...rounded, yaw: "up" } },
    {
      type: "update",
      entity: {
        id: "a1",
        x: 1,
        y: 2,
        heading: "left",
        action: "idle",
        timestamp: 0,
      },
    },
    { type: "chat", text: " " },
    { type: "chat", text: "x".repeat(121) },
    { type: "emote", emote: "x".repeat(25) },
    { type: "game", to: "b2", data: "x".repeat(201) },
    { type: "game", to: "", data: "{}" },
    { type: "street", data: "x".repeat(201) },
    { type: "street", data: "" },
    { type: "street" },
  ])
    assert.equal(decodeClientMessage(raw), null);
  for (const raw of [
    { type: "snapshot", roomId: "r", entities: [rounded, rounded] },
    { type: "snapshot", roomId: "r", entities: [null] },
    { type: "snapshot", roomId: "r", entities: Array(513).fill(rounded) },
    { type: "occupancy", roomId: "r", count: -1 },
    { type: "occupancy", roomId: "r", count: 1.5 },
    { type: "entity-leave", roomId: "r", id: "" },
    { type: "chat", roomId: "r", id: "a1", text: "" },
    { type: "emote", roomId: "r", id: "a1", emote: 1 },
    { type: "chat", roomId: "r", id: "a1", text: "x".repeat(121) },
    { type: "profile", roomId: "r", id: "", name: "n", look },
    { type: "profile", roomId: "r", id: "a1", name: " ", look },
    { type: "profile", roomId: "r", id: "a1", name: "n", look: "bob" },
  ])
    assert.equal(decodeServerMessage(raw), null);
  assert.equal(decodeClientMessage(servers[0]), null);
  assert.equal(decodeServerMessage(clients[0]), null);
});

test("hostile getters, proxies and cyclic packets cannot escape decoder", () => {
  const hostile = new Proxy(
    {},
    {
      get() {
        throw new Error("hostile");
      },
    },
  );
  const cyclic: Record<string, unknown> = { type: "update" };
  cyclic.entity = cyclic;
  for (const raw of [
    hostile,
    cyclic,
    {
      get type() {
        throw new Error("getter");
      },
    },
  ]) {
    assert.equal(decodeEntityDelta(raw), null);
    assert.equal(decodeClientMessage(raw), null);
    assert.equal(decodeServerMessage(raw), null);
  }
});

test("decoded object packets are detached from caller-owned entities and looks", () => {
  const raw = { type: "update", entity: { ...rounded } };
  const decoded = decodeClientMessage(raw);
  raw.entity.x = 999;
  assert.equal(decoded?.type === "update" && decoded.entity.x, 12.34);
  const profile = { ...servers[6], look: { ...look } };
  const decodedProfile = decodeServerMessage(profile);
  profile.look.hair = "mohawk";
  assert.equal(
    decodedProfile?.type === "profile" && decodedProfile.look.hair,
    "bob",
  );
});

test("chat accepts exactly 120 characters", () => {
  const text = "x".repeat(120);
  assert.deepEqual(decodeClientMessage({ type: "chat", text }), {
    type: "chat",
    text,
  });
});

test("packet size limits count UTF-8 bytes rather than JavaScript code units", () => {
  const raw = JSON.stringify({ type: "leave", padding: "€".repeat(22000) });
  assert.ok(raw.length < 65536);
  assert.ok(new TextEncoder().encode(raw).length > 65536);
  assert.equal(decodeClientMessage(raw), null);
  assert.equal(
    decodeServerMessage(
      JSON.stringify({
        type: "occupancy",
        roomId: "r",
        count: 1,
        padding: "€".repeat(22000),
      }),
    ),
    null,
  );
});

test("a home layout travels as a shape: a lock flag and a bounded furniture list", () => {
  const home = {
    locked: false,
    guests: "use",
    furniture: [{ id: "bed", cell: [1, 2], rotation: 0 }],
  };
  const sent = decodeClientMessage(JSON.stringify({ type: "home", home }));
  assert.deepEqual(sent, { type: "home", home });
  const back = decodeServerMessage(
    JSON.stringify({ type: "home", roomId: "apartment", home }),
  );
  assert.deepEqual(back, { type: "home", roomId: "apartment", home });
  for (const bad of [
    { locked: "no", guests: "use", furniture: [] },
    { locked: false, guests: "use", furniture: "bed" },
    { locked: false, guests: "use", furniture: [1] },
    {
      locked: false,
      guests: "use",
      furniture: Array.from({ length: 300 }, () => ({})),
    },
    // what guests may do is one of two words, and always present
    { locked: false, guests: "admin", furniture: [] },
    { locked: false, guests: true, furniture: [] },
    { locked: false, furniture: [] },
    null,
  ])
    assert.equal(
      decodeClientMessage(JSON.stringify({ type: "home", home: bad })),
      null,
    );
});

test("a use names one piece by its key; the server answers with which are switched off", () => {
  assert.deepEqual(
    decodeClientMessage(JSON.stringify({ type: "use", key: "lamp@5,3" })),
    { type: "use", key: "lamp@5,3" },
  );
  for (const bad of ["", "x".repeat(65), 7, null, ["lamp@5,3"], "   "])
    assert.equal(
      decodeClientMessage(JSON.stringify({ type: "use", key: bad })),
      null,
    );
  const pieces = { type: "pieces", roomId: "apartment", off: ["lamp@5,3"] };
  assert.deepEqual(decodeServerMessage(JSON.stringify(pieces)), pieces);
  assert.deepEqual(
    decodeServerMessage(JSON.stringify({ ...pieces, off: [] })),
    { ...pieces, off: [] },
  );
  for (const off of [
    "lamp@5,3",
    [7],
    [""],
    ["x".repeat(65)],
    Array.from({ length: 201 }, (_, i) => `lamp@${i},0`),
    null,
  ])
    assert.equal(decodeServerMessage(JSON.stringify({ ...pieces, off })), null);
});

test("a decoded switched-off list is detached from the object it came from", () => {
  const off = ["lamp@5,3"];
  const message = decodeServerMessage({
    type: "pieces",
    roomId: "apartment",
    off,
  });
  off.push("tv@1,1");
  off[0] = "x";
  assert.deepEqual(message, {
    type: "pieces",
    roomId: "apartment",
    off: ["lamp@5,3"],
  });
});

test("a closed home has its own final close code", () => {
  assert.equal(CLOSE_CODES.closed, 4006);
});

test("a snapshot's server time is kept only when it is a plausible date", () => {
  const base = { type: "snapshot", roomId: "r", entities: [] };
  for (const bad of [-1, 1.5, "now", null, Number.NaN, 8.7e15, {}])
    assert.deepEqual(decodeServerMessage({ ...base, time: bad }), {
      ...base,
    });
  assert.deepEqual(decodeServerMessage({ ...base, time: 5 }), {
    ...base,
    time: 5,
  });
});

test("a face with every slider set and a custom iris color is a valid look field", () => {
  const face = { ...DEFAULT_FACE, eyeColor: "#123abc" };
  for (const s of FACE_SLIDERS) face[s.id] = 0.9;
  const code = encodeFace(face);
  assert.ok(code.length > 32, "exceeds the former value limit");
  assert.deepEqual(decodeFace(code), face);
  assert.equal(isLookShape({ ...DEFAULT_LOOK, face: code }), true);
  assert.equal(isLookShape({ ...DEFAULT_LOOK, face: `${code}${code}` }), false);
});

test("the longest valid wide makeup code (every catalog, four custom colors) fits the wire limit", () => {
  const catalogs = encodeMakeup(DEFAULT_MAKEUP).length;
  const code = `!${"00".repeat(catalogs)}${"|#112233".repeat(4)}`;
  assert.ok(code.length > 96, "past the old 96-char limit");
  assert.ok(decodeMakeup(code) !== null, "decodes");
  assert.equal(isLookShape({ ...DEFAULT_LOOK, makeup: code }), true);
});

test("makeup with all four custom RGB colors is a valid look field", () => {
  const code = encodeMakeup({
    ...DEFAULT_MAKEUP,
    blush: "#112233",
    highlight: "#445566",
    linerColor: "#778899",
    lashColor: "#aabbcc",
  });
  assert.ok(code.length > 48, "exceeds ordinary field limit");
  assert.equal(isLookShape({ ...DEFAULT_LOOK, makeup: code }), true);
  assert.equal(
    isLookShape({ ...DEFAULT_LOOK, makeup: `${code}${code}` }),
    false,
  );
  assert.equal(
    isLookShape({ ...DEFAULT_LOOK, hairStyle: "x".repeat(49) }),
    false,
  );
});

test("full jewelry with custom RGB colors on every slot is a valid look field", () => {
  let all = NO_JEWELRY;
  for (const slot of JEWELRY_SLOTS) {
    const last = piecesFor(slot.kind).at(-1);
    assert.ok(last);
    all = wearPiece(all, slot.id, {
      piece: last.id,
      metal: "#123456",
      stone: "#abcdef",
    });
  }
  const code = encodeJewelry(all);
  assert.ok(code.length > 48, "exceeds ordinary field limit");
  assert.deepEqual(decodeJewelry(code), all);
  assert.equal(isLookShape({ ...DEFAULT_LOOK, jewelry: code }), true);
  assert.equal(
    isLookShape({ ...DEFAULT_LOOK, jewelry: `${code}${code}` }),
    false,
  );
  assert.equal(
    isLookShape({ ...DEFAULT_LOOK, hairStyle: "x".repeat(49) }),
    false,
  );
});

test("home aquarium options cross the client and server packet boundary", () => {
  const home = {
    locked: false,
    guests: "use",
    furniture: [{ id: "aquarium-tank", cell: [0, 1], rotation: 0 }],
    aquascape: {
      fish: "tetra",
      plants: false,
      lighting: "warm",
      hardscape: "stone",
    },
  };
  assert.deepEqual(
    decodeClientMessage(JSON.stringify({ type: "home", home })),
    { type: "home", home },
  );
  assert.deepEqual(
    decodeServerMessage(
      JSON.stringify({ type: "home", roomId: "apartment", home }),
    ),
    { type: "home", roomId: "apartment", home },
  );
  assert.equal(
    decodeClientMessage(
      JSON.stringify({
        type: "home",
        home: { ...home, aquascape: { fish: "shark" } },
      }),
    ),
    null,
  );
});

test("apartment visitors receive only the shared bouquet fields", () => {
  const sharedBouquet = {
    stems: ["rose", "daisy", "basil"],
    ribbon: "pink",
    wrap: "kraft",
    vaseStyle: "glass",
  };
  const home = { locked: false, guests: "look", furniture: [], sharedBouquet };
  assert.deepEqual(decodeClientMessage({ type: "home", home }), {
    type: "home",
    home,
  });
  const response = { type: "home", roomId: "apartment", home };
  assert.deepEqual(decodeServerMessage(response), response);
  assert.equal(
    decodeClientMessage({
      type: "home",
      home: {
        ...home,
        sharedBouquet: { ...sharedBouquet, stems: ["invalid"] },
      },
    }),
    null,
  );
});

test("walk, vote, tally and verdict messages round-trip and reject invalid fields", () => {
  const validClients: ClientMessage[] = [
    { type: "walk", on: true },
    { type: "walk", on: false },
    { type: "vote", id: "u_walker", walk: 0, mark: "slay" },
    { type: "vote", id: "u_walker", walk: 3, mark: "cute" },
  ];
  for (const msg of validClients) {
    assert.deepEqual(decodeClientMessage(encodeClientMessage(msg)), msg);
  }
  for (const bad of [
    { type: "walk", on: "yes" },
    { type: "walk", on: 1 },
    { type: "walk" },
    { type: "vote", id: "u_walker", walk: 1, mark: "meh" },
    { type: "vote", id: "u_walker", walk: 1, mark: "tally" },
    { type: "vote", id: "", walk: 1, mark: "slay" },
    { type: "vote", id: "   ", walk: 1, mark: "slay" },
    { type: "vote", id: "x".repeat(33), walk: 1, mark: "slay" },
    { type: "vote", id: 123, walk: 1, mark: "slay" },
    { type: "vote", id: "u_walker", walk: -1, mark: "slay" },
    { type: "vote", id: "u_walker", walk: 1.5, mark: "slay" },
    { type: "vote", id: "u_walker", walk: "1", mark: "slay" },
  ]) {
    assert.equal(decodeClientMessage(bad), null);
  }

  const validServers: ServerMessage[] = [
    { type: "walk", roomId: "catwalk", id: "u_walker", on: true, walk: 1 },
    { type: "walk", roomId: "catwalk", id: "u_walker", on: false, walk: 1 },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_walker",
      walk: 1,
      voters: 1,
    },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_walker",
      walk: 1,
      voters: 4,
      slay: 2,
      cute: 1,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_walker",
      walk: 1,
      slay: 2,
      cute: 1,
      voters: 4,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_walker",
      walk: 0,
      slay: 0,
      cute: 0,
      voters: 0,
    },
  ];
  for (const msg of validServers) {
    assert.deepEqual(decodeServerMessage(encodeServerMessage(msg)), msg);
  }
  for (const bad of [
    { type: "walk", roomId: "catwalk", id: "", on: true, walk: 1 },
    { type: "walk", roomId: "catwalk", id: "u_w", on: "true", walk: 1 },
    { type: "walk", roomId: "catwalk", id: "u_w", on: true, walk: -1 },
    { type: "tally", roomId: "catwalk", id: "", walk: 1, voters: 2 },
    { type: "tally", roomId: "catwalk", id: "u_w", walk: -1, voters: 2 },
    { type: "tally", roomId: "catwalk", id: "u_w", walk: 1, voters: -1 },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      voters: 1,
      slay: 1,
      cute: 0,
    },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      voters: 0,
      slay: 0,
      cute: 0,
    },
    { type: "tally", roomId: "catwalk", id: "u_w", walk: 1, voters: 2 },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      voters: 2,
      slay: 1,
    },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      voters: 2,
      cute: 1,
    },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      voters: 2,
      slay: -1,
      cute: 0,
    },
    {
      type: "tally",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      voters: 2,
      slay: 2,
      cute: 1,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "",
      walk: 1,
      slay: 0,
      cute: 0,
      voters: 0,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_w",
      walk: 1.2,
      slay: 0,
      cute: 0,
      voters: 0,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      slay: -1,
      cute: 0,
      voters: 1,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      slay: 0,
      cute: -1,
      voters: 1,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      slay: 0,
      cute: 0,
      voters: -1,
    },
    {
      type: "verdict",
      roomId: "catwalk",
      id: "u_w",
      walk: 1,
      slay: 2,
      cute: 1,
      voters: 2,
    },
  ]) {
    assert.equal(decodeServerMessage(bad), null);
  }
});

test("dance battle messages round-trip and reject invalid fields", () => {
  const validClients: ClientMessage[] = [
    { type: "battle-start", opponentId: "u_b", mode: "battle" },
    { type: "battle-start", opponentId: "u_b", mode: "duet" },
    { type: "battle-vote", battleId: 1, pick: "a" },
    { type: "battle-vote", battleId: 2, pick: "b" },
    { type: "battle-react", battleId: 1, kind: "fire" },
    { type: "battle-react", battleId: 1, kind: "slay" },
    { type: "battle-react", battleId: 1, kind: "encore" },
    { type: "battle-end", battleId: 1, perf: 0 },
    { type: "battle-end", battleId: 1, perf: 100 },
  ];
  for (const msg of validClients) {
    assert.deepEqual(decodeClientMessage(encodeClientMessage(msg)), msg);
  }
  for (const bad of [
    { type: "battle-start", opponentId: "", mode: "battle" },
    { type: "battle-start", opponentId: "u_b", mode: "solo" },
    { type: "battle-vote", battleId: -1, pick: "a" },
    { type: "battle-vote", battleId: 1, pick: "c" },
    { type: "battle-react", battleId: 1, kind: "boo" },
    { type: "battle-end", battleId: 1, perf: -1 },
    { type: "battle-end", battleId: 1, perf: 101 },
    { type: "battle-end", battleId: 1, perf: 50.5 },
  ]) {
    assert.equal(decodeClientMessage(bad), null);
  }

  const validServers: ServerMessage[] = [
    {
      type: "battle-state",
      roomId: "pulse",
      battleId: 1,
      a: "u_a",
      b: "u_b",
      mode: "battle",
      startedAt: 1000,
      eligibleCount: 2,
    },
    { type: "battle-react", roomId: "pulse", battleId: 1, kind: "fire" },
    {
      type: "battle-verdict",
      roomId: "pulse",
      battleId: 1,
      votesA: 1,
      votesB: 1,
      voters: 2,
      reactions: 3,
    },
  ];
  for (const msg of validServers) {
    assert.deepEqual(decodeServerMessage(encodeServerMessage(msg)), msg);
  }
  for (const bad of [
    {
      type: "battle-state",
      roomId: "pulse",
      battleId: -1,
      a: "u_a",
      b: "u_b",
      mode: "battle",
      startedAt: 1000,
      eligibleCount: 0,
    },
    { type: "battle-react", roomId: "pulse", battleId: 1, kind: "boo" },
    {
      type: "battle-verdict",
      roomId: "pulse",
      battleId: 1,
      votesA: 2,
      votesB: 1,
      voters: 2,
      reactions: 0,
    },
    {
      type: "battle-verdict",
      roomId: "pulse",
      battleId: 1,
      votesA: 0,
      votesB: 0,
      voters: 0,
      reactions: -1,
    },
  ]) {
    assert.equal(decodeServerMessage(bad), null);
  }
});
