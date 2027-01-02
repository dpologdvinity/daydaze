// Tests for server/src/validation.ts: request body, attachment and parameter validation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_LOOK } from "../../src/game/avatar/look.ts";
import { presetGraphics } from "../../src/game/graphics.ts";
import { CITY_FINDS } from "../../src/game/city/events/finds.ts";
import { MUSEUM_ITEMS } from "../../src/game/hobbies/museumDonations.ts";
import { adopt } from "../../src/game/venues/outdoors/pet.ts";
import {
  beginPetShow,
  answerShowCue,
  recordPetShow,
} from "../../src/game/hobbies/petTraining.ts";
import {
  beginRecipe,
  answerRecipe,
  finishRecipe,
  RECIPES,
} from "../../src/game/hobbies/cooking.ts";
import { beginCraft, finishCraft } from "../../src/game/hobbies/crafting.ts";
import { confirmHobbyScores } from "../../src/game/progression/hobbyMilestones.ts";
import { HOBBY_HISTORY_LIMIT } from "../../src/game/progression/hobbyHistory.ts";
import { createDefaultSave, serializeSave } from "../../src/game/save.ts";
import {
  cleanPot,
  freshClay,
  GLAZES,
  scorePot,
  TARGETS,
} from "../../src/game/minigames/pottery.ts";
import {
  MAX_SAVE_BYTES,
  parseAttachment,
  parseBan,
  parseBlock,
  parseCredentials,
  parseLookParam,
  parseScoreSubmission,
  parseContractAction,
  parseTitleChoice,
  parseCityEvent,
  parseCourierSettle,
  parseCourierStart,
  parseLift,
  parseShift,
  parseVisit,
  parseReport,
  parseSave,
  parseTarget,
} from "./validation.ts";

const identity = {
  id: "g_abc",
  name: "MangoGuest1234",
  isGuest: true,
  isAdmin: false,
};

test("socket attachments carry identity, look, room and copy", () => {
  const attachment = { identity, look: DEFAULT_LOOK, roomId: "plaza", copy: 2 };
  assert.deepEqual(parseAttachment(attachment), attachment);
  for (const bad of [
    null,
    { ...attachment, identity: null },
    { ...attachment, look: { hair: "bob" } },
    { ...attachment, roomId: "nowhere" },
    { ...attachment, copy: 0 },
  ])
    assert.equal(parseAttachment(bad), null);
});

test("socket attachments preserve a valid matching entity and drop invalid or mismatched ones", () => {
  const entity = {
    id: identity.id,
    x: 2.5,
    z: -1.25,
    yaw: 0.75,
    action: "idle",
    timestamp: 1000,
  };
  const attachment = {
    identity,
    look: DEFAULT_LOOK,
    roomId: "plaza",
    copy: 1,
    entity,
  };
  assert.deepEqual(parseAttachment(attachment), attachment);
  // Corrupt or mismatched entity is dropped instead of disconnecting a valid socket.
  const withoutEntity = {
    identity,
    look: DEFAULT_LOOK,
    roomId: "plaza",
    copy: 1,
  };
  for (const badEntity of [
    null,
    { ...entity, id: "someone-else" },
    { ...entity, x: Number.NaN },
    { ...entity, timestamp: -1 },
    { ...entity, action: "" },
  ]) {
    assert.deepEqual(
      parseAttachment({ ...attachment, entity: badEntity }),
      withoutEntity,
    );
  }
});

test("credentials need a clean display name and an 8 to 128 character password", () => {
  assert.deepEqual(
    parseCredentials({ username: "Kai_99", password: "hunter22" }),
    { username: "Kai_99", password: "hunter22" },
  );
  for (const bad of [
    null,
    { username: "Kai" },
    { username: "Kai", password: "short" },
    { username: "K", password: "hunter22" },
    { username: "xXniggerXx", password: "hunter22" },
    { username: "Kai", password: 12345678 },
  ])
    assert.equal(parseCredentials(bad), null);
});

test("saves are stored only when loadSave keeps every field as sent", () => {
  const save = {
    ...createDefaultSave("Kai"),
    courier: {
      run: { drop: 0, endsAt: 100_000, health: 75 },
      result: null,
      reputation: 40,
    },
    settings: {
      graphics: presetGraphics("performance"),
      muted: true,
      effects: "low",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
  };
  const raw = JSON.stringify(save);
  assert.deepEqual(parseSave(raw, "Fallback"), save);
  // Key order does not matter.
  const reordered = JSON.stringify({
    settings: {
      muted: true,
      graphics: save.settings.graphics,
      effects: "low",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
    bests: save.bests,
    challenges: save.challenges,
    progression: save.progression,
    car: save.car,
    garage: save.garage,
    records: save.records,
    onboarded: save.onboarded,
    visited: save.visited,
    finds: save.finds,
    donations: save.donations,
    sets: save.sets,
    pet: save.pet,
    farm: save.farm,
    cooking: save.cooking,
    pottery: save.pottery,
    pots: save.pots,
    crafts: save.crafts,
    consigned: save.consigned,
    contests: save.contests,
    fishJournal: save.fishJournal,
    bouquet: save.bouquet,
    garden: save.garden,
    grow: save.grow,
    inventory: save.inventory,
    strainCollection: save.strainCollection,
    giftDay: save.giftDay,
    streak: save.streak,
    shifts: save.shifts,
    npcs: save.npcs,
    crime: save.crime,
    courier: save.courier,
    jail: save.jail,
    injury: save.injury,
    cold: save.cold,
    home: save.home,
    stash: save.stash,
    swim: { color: save.swim.color, style: save.swim.style },
    look: save.look,
    name: "Kai",
    version: 1,
    coins: save.coins,
    wardrobe: save.wardrobe,
    body: save.body,
    closet: save.closet,
  });
  assert.deepEqual(parseSave(reordered, "Fallback"), save);
  for (const bad of [
    "{",
    "null",
    "[]",
    JSON.stringify({ ...save, look: { hair: "bob" } }),
    JSON.stringify({ ...save, swim: { style: "thong", color: "#3fe0d0" } }),
    JSON.stringify({ ...save, name: "x" }),
    JSON.stringify({ ...save, version: 2 }),
    JSON.stringify({ ...save, coins: -5 }),
    JSON.stringify({
      ...save,
      courier: { run: { drop: 999 }, result: null, reputation: 0 },
    }),
    JSON.stringify({ ...save, injury: { endsAt: "later" } }),
    JSON.stringify({ ...save, settings: { quality: "ultra", muted: true } }),
    // Upload from a cached old client missing the new cozy-loop keys is rejected.
    JSON.stringify({ ...save, pots: undefined }),
    JSON.stringify({ ...save, consigned: undefined }),
    JSON.stringify({ ...save, contests: undefined }),
    // A stale upload must not silently discard a grow station from a new client.
    JSON.stringify({ ...save, grow: undefined }),
    JSON.stringify({ ...save, grow: [{ strain: "invalid" }, null] }),
    // A cached client cannot erase the saved fishing journal by omitting it.
    JSON.stringify({ ...save, fishJournal: undefined }),
    JSON.stringify({ ...save, fishJournal: { marina: { Sardine: 99 } } }),
    JSON.stringify({
      ...save,
      settings: { quality: "low", muted: true, effects: "loud" },
    }),
  ])
    assert.equal(parseSave(bad, "Fallback"), null, bad);
});

test("saves over 64 KB are rejected by UTF-8 size", () => {
  const save = serializeSave(createDefaultSave("Kai"));
  const padded = save.replace("{", `{${" ".repeat(MAX_SAVE_BYTES)}`);
  assert.equal(parseSave(padded, "Kai"), null);
  const multibyte = save.replace("{", `{${" ".repeat(MAX_SAVE_BYTES / 2)}`);
  assert.ok(multibyte.length < MAX_SAVE_BYTES);
  assert.equal(parseSave(multibyte, "Kai"), null);
});

test("reports need a target, a short reason and the room copy", () => {
  const report = { targetId: "u_x", reason: "spam", roomId: "plaza", copy: 1 };
  assert.deepEqual(parseReport(report), report);
  for (const bad of [
    { ...report, reason: "" },
    { ...report, reason: "x".repeat(201) },
    { ...report, targetId: "" },
    { ...report, roomId: "nowhere" },
    { ...report, copy: 100 },
  ])
    assert.equal(parseReport(bad), null);
});

test("blocks need a target and optionally the shared room copy", () => {
  assert.deepEqual(parseBlock({ targetId: "u_x" }), {
    targetId: "u_x",
    room: null,
  });
  assert.deepEqual(parseBlock({ targetId: "u_x", roomId: "plaza", copy: 3 }), {
    targetId: "u_x",
    room: { roomId: "plaza", copy: 3 },
  });
  for (const bad of [
    null,
    { targetId: "" },
    { targetId: "u_x", roomId: "plaza" },
    { targetId: "u_x", roomId: "nowhere", copy: 1 },
  ])
    assert.equal(parseBlock(bad), null);
});

test("the look query parameter falls back to the default look", () => {
  const look = { ...DEFAULT_LOOK, hairStyle: "buns" };
  assert.deepEqual(parseLookParam(JSON.stringify(look)), look);
  for (const bad of [null, "", "{", JSON.stringify({ hair: "bob" })])
    assert.deepEqual(parseLookParam(bad), DEFAULT_LOOK);
});

test("admin bans need a target and a short reason", () => {
  assert.deepEqual(parseBan({ targetId: "g_x", reason: "slurs", extra: 1 }), {
    targetId: "g_x",
    reason: "slurs",
  });
  for (const bad of [
    null,
    { targetId: "g_x" },
    { targetId: "", reason: "slurs" },
    { targetId: "g_x", reason: " " },
    { targetId: "g_x", reason: "x".repeat(201) },
  ])
    assert.equal(parseBan(bad), null);
});

test("friend requests name only a target", () => {
  assert.equal(parseTarget({ targetId: "u_x" }), "u_x");
  assert.equal(parseTarget({ targetId: "" }), null);
  assert.equal(parseTarget({}), null);
  assert.equal(parseTarget(null), null);
});

test("an apartment socket's attachment keeps its owner; a bad owner is refused", () => {
  const base = {
    identity: { id: "u_friend", name: "Kai", isGuest: false, isAdmin: false },
    look: DEFAULT_LOOK,
    roomId: "apartment",
    copy: 1,
  };
  assert.equal(
    parseAttachment({ ...base, owner: "u_owner" })?.owner,
    "u_owner",
  );
  assert.equal(parseAttachment(base)?.owner, undefined);
  assert.equal(parseAttachment({ ...base, owner: "bad id!" }), null);
  assert.equal(parseAttachment({ ...base, owner: 7 }), null);
});

test("a report or block from inside an apartment names its owner", () => {
  const room = { roomId: "apartment", copy: 1, owner: "u_owner" };
  assert.equal(
    parseReport({ targetId: "u_x", reason: "Spam", ...room })?.owner,
    "u_owner",
  );
  assert.equal(
    parseBlock({ targetId: "u_x", ...room })?.room?.owner,
    "u_owner",
  );
  assert.equal(
    parseBlock({ targetId: "u_x", ...room, owner: "no way!" }),
    null,
  );
  assert.equal(
    parseReport({ targetId: "u_x", reason: "Spam", roomId: "plaza", copy: 2 })
      ?.owner,
    undefined,
  );
});

test("a score submission names a real game and a finite score", () => {
  assert.deepEqual(parseScoreSubmission({ game: "bowling", score: 150 }), {
    game: "bowling",
    score: 150,
  });
  assert.deepEqual(parseScoreSubmission({ game: "mini-golf", score: -2 }), {
    game: "mini-golf",
    score: -2,
  });
  for (const bad of [
    null,
    {},
    { game: "bowling" },
    { game: "nope", score: 1 },
    { game: "toString", score: 1 },
    { game: "bowling", score: "150" },
    { game: "bowling", score: NaN },
    { game: "bowling", score: null },
    { game: 7, score: 1 },
  ])
    assert.equal(parseScoreSubmission(bad), null, JSON.stringify(bad));
});

test("a visit names a known room", () => {
  assert.deepEqual(parseVisit({ roomId: "plaza" }), { roomId: "plaza" });
  for (const bad of [null, {}, { roomId: "nowhere" }, { roomId: 3 }])
    assert.equal(parseVisit(bad), null);
});

test("a city event join names a kind and a whole slot", () => {
  assert.deepEqual(parseCityEvent({ kind: "heist", slot: 7 }), {
    kind: "heist",
    slot: 7,
  });
  assert.deepEqual(parseCityEvent({ kind: "flashmob", slot: 3 }), {
    kind: "flashmob",
    slot: 3,
  });
  assert.deepEqual(parseCityEvent({ kind: "celebrity", slot: 3 }), {
    kind: "celebrity",
    slot: 3,
  });
  for (const kind of [
    "storm",
    "blackout",
    "car-meet",
    "street-performer",
    "traveling-merchant",
    "popup-party",
  ])
    assert.deepEqual(parseCityEvent({ kind, slot: 3 }), { kind, slot: 3 });
  for (const bad of [
    null,
    {},
    { kind: "heist" },
    { kind: "parade", slot: 7 },
    { kind: "car-meet", slot: -1 },
    { kind: "car-meet", slot: 1.5 },
    { kind: "car-meet", slot: "3" },
    { kind: "heist", slot: -1 },
    { kind: "heist", slot: 1.5 },
    { kind: "heist", slot: "7" },
    { kind: "chase", slot: 2 ** 60 },
  ])
    assert.equal(parseCityEvent(bad), null, JSON.stringify(bad));
});

test("a shift report names a job, whole right and tip counts, and optional valid settlementId", () => {
  assert.deepEqual(parseShift({ job: "boba", right: 8, tips: 12 }), {
    job: "boba",
    result: { right: 8, tips: 12 },
  });
  assert.deepEqual(
    parseShift({
      job: "patrol",
      right: 6,
      tips: 4,
      settlementId: "s_0123456789abcdef",
    }),
    {
      job: "patrol",
      result: { right: 6, tips: 4 },
      settlementId: "s_0123456789abcdef",
    },
  );
  for (const bad of [
    null,
    {},
    { job: "boba", right: 8 },
    { job: "sushi", right: 8, tips: 0 },
    { job: "boba", right: 8.5, tips: 0 },
    { job: "boba", right: "8", tips: 0 },
    { job: "boba", right: 8, tips: Number.NaN },
    { job: "boba", right: 8, tips: 2 ** 60 },
    { job: "boba", right: 8, tips: 0, settlementId: "" },
    { job: "boba", right: 8, tips: 0, settlementId: "short" },
    { job: "boba", right: 8, tips: 0, settlementId: "x".repeat(65) },
    { job: "boba", right: 8, tips: 0, settlementId: "bad id!" },
    { job: "boba", right: 8, tips: 0, settlementId: null },
    { job: "boba", right: 8, tips: 0, settlementId: 12345678 },
    { job: "boba", right: 8, tips: 0, settlementId: undefined },
  ])
    assert.equal(parseShift(bad), null, JSON.stringify(bad));
});

test("a lift report names an item and a store by id", () => {
  assert.deepEqual(parseLift({ item: "boots", store: "mall" }), {
    item: "boots",
    store: "mall",
  });
  for (const bad of [
    null,
    {},
    { item: "boots" },
    { store: "mall" },
    { item: "", store: "mall" },
    { item: 7, store: "mall" },
    { item: "x".repeat(65), store: "mall" },
    { item: "boots", store: "x".repeat(65) },
  ])
    assert.equal(parseLift(bad), null, JSON.stringify(bad));
});

test("courier start and settle bodies are validated strictly", () => {
  assert.deepEqual(parseCourierStart({ pickup: 0, drop: 1 }), {
    pickup: 0,
    drop: 1,
  });
  for (const bad of [
    null,
    {},
    { pickup: 0 },
    { drop: 1 },
    { pickup: -1, drop: 1 },
    { pickup: 0.5, drop: 1 },
    { pickup: 0, drop: 999 },
    { pickup: 999, drop: 0 },
  ])
    assert.equal(parseCourierStart(bad), null, JSON.stringify(bad));

  const good = {
    claimId: "c_0123456789abcdef",
    outcome: "delivered",
    health: 80,
  };
  assert.deepEqual(parseCourierSettle(good), good);
  for (const bad of [
    null,
    {},
    { ...good, claimId: "bad" },
    { ...good, claimId: "bad id!" },
    { ...good, outcome: "stolen" },
    { ...good, health: -1 },
    { ...good, health: 101 },
    { ...good, health: 50.5 },
    { ...good, health: "80" },
  ])
    assert.equal(parseCourierSettle(bad), null, JSON.stringify(bad));
});

test("a title choice is a ladder rank or null to clear", () => {
  assert.deepEqual(parseTitleChoice({ title: "street:2" }), {
    title: "street:2",
  });
  assert.deepEqual(parseTitleChoice({ title: null }), { title: null });
  for (const bad of [
    null,
    {},
    { title: "street:10" },
    { title: "nope:1" },
    { title: "street:-1" },
    { title: 5 },
    { title: "street:1 " },
  ])
    assert.equal(parseTitleChoice(bad), null, JSON.stringify(bad));
});

test("parseSave accepts a slightly future consigned listedAt without clamping", () => {
  const clay = freshClay();
  const pot = {
    clay,
    target: "bowl" as const,
    glaze: GLAZES[0].color,
    score: scorePot(clay, "bowl").score,
  };
  const listedAt = Date.now() + 60_000;
  const save = {
    ...createDefaultSave("Kai"),
    pots: [],
    pottery: null,
    consigned: {
      pieces: [{ pot, listedAt, price: 40 }],
      day: 20_000,
      collected: 0,
    },
  };
  const parsed = parseSave(JSON.stringify(save), "Fallback");
  assert.ok(parsed);
  assert.equal(parsed.consigned.pieces[0]?.listedAt, listedAt);
});

test("a mature hobby save with full confirmed histories fits the upload limit and round-trips", () => {
  let save = createDefaultSave("Kai");
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  save.pet = pet;
  save.finds = CITY_FINDS.map((item) => item.id);
  save.donations = MUSEUM_ITEMS.map((item) => item.id);
  const vase = TARGETS.vase;
  const pot = cleanPot({
    target: "vase",
    glaze: GLAZES[0].color,
    clay: {
      height: vase.height,
      left: vase.radii.map((radius) => radius + 0.0000000000001),
      right: vase.radii.map((radius) => radius + 0.0000000000001),
    },
  });
  assert.ok(pot);
  for (let i = 0; i < HOBBY_HISTORY_LIMIT; i++) {
    const animal = save.pet;
    assert.ok(animal);
    let show = beginPetShow(
      animal.training,
      i,
      `show-00000000-0000-0000-0000-${i.toString().padStart(12, "0")}`,
    );
    for (const cue of show.cues) show = answerShowCue(show, cue);
    save.pet = { ...animal, training: recordPetShow(animal.training, show) };
    save.farm.groceries.tomato = 2;
    save.garden.produce.herb = 3;
    let recipe = beginRecipe(
      save.cooking,
      "tomato-salad",
      `cook-00000000-0000-0000-0000-${i.toString().padStart(12, "0")}`,
    );
    for (const step of RECIPES["tomato-salad"].steps)
      recipe = answerRecipe(recipe, step);
    save = finishRecipe(save, recipe);
    save.pots = [pot];
    save.pottery = pot;
    const craft = beginCraft(
      save,
      "clay-planter",
      0,
      100,
      `craft-00000000-0000-0000-0000-${i.toString().padStart(12, "0")}`,
    );
    assert.ok(craft);
    save = finishCraft(save, craft, 3100);
  }
  save = confirmHobbyScores({ ...save, hobbyCoins: 1234 });
  const raw = serializeSave(save);
  assert.ok(new TextEncoder().encode(raw).length < MAX_SAVE_BYTES);
  assert.deepEqual(parseSave(raw, save.name), save);
});

test("contract actions and score claims are validated", () => {
  assert.deepEqual(parseContractAction({ action: "open" }), { action: "open" });
  for (const action of ["accept", "decline"]) {
    assert.deepEqual(parseContractAction({ action, id: "bowling#1" }), {
      action,
      id: "bowling#1",
    });
  }
  for (const body of [
    null,
    { action: "buy" },
    { action: "accept" },
    { action: "decline", id: "bad" },
  ])
    assert.equal(parseContractAction(body), null);
  assert.deepEqual(
    parseScoreSubmission({
      game: "bowling",
      score: 150,
      contractId: "bowling#1",
    }),
    { game: "bowling", score: 150, contractId: "bowling#1" },
  );
  assert.equal(
    parseScoreSubmission({ game: "bowling", score: 150, contractId: 123 }),
    null,
  );
});
