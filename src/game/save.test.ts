// Saves: the key is versioned, defaults are fresh and unshared, saves round-trip,
// and older saves missing newer fields still load.
import { beginCraft, finishCraft } from "./hobbies/crafting.ts";
import { EMPTY_CRAFTS } from "./hobbies/crafting.ts";
import { EMPTY_COOKING } from "./hobbies/cooking.ts";
import { STARTER_STASH } from "./home/stash.ts";
import { test } from "node:test";
import {
  EMPTY_TRAINING,
  beginPetShow,
  answerShowCue,
  recordPetShow,
} from "./hobbies/petTraining.ts";
import { adopt } from "./venues/outdoors/pet.ts";
import assert from "node:assert/strict";
import { DEFAULT_COLD } from "./health/cold.ts";
import { DEFAULT_LOOK, DEFAULT_SWIM, type Look } from "./avatar/look.ts";
import { DEFAULT_BODY } from "./avatar/body.ts";
import { encodeWear, outfitWear } from "./avatar/wardrobe.ts";
import { freshProgression } from "./progression/progression.ts";
import {
  payHobbyMilestones,
  scorePrize,
  applyPrize,
} from "./progression/activities.ts";
import { STARTING_COINS } from "./economy/wallet.ts";
import { createDefaultFarm } from "./venues/outdoors/farm.ts";
import { createDefaultGarden } from "./venues/outdoors/garden.ts";
import { emptyGrow } from "./home/grow.ts";
import { freshClay, GLAZES, scorePot } from "./minigames/pottery.ts";
import { cleanConsigned } from "./economy/consign.ts";
import { cleanContests } from "./events/contests.ts";
import { changeAdvanced, defaultGraphics, presetGraphics } from "./graphics.ts";
import {
  SAVE_KEY,
  createDefaultSave,
  generateGuestName,
  isValidDisplayName,
  adoptStoredSave,
  cleanProfileId,
  ensureProfileId,
  sameSaveIdentity,
  loadSave,
  planPersist,
  serializeSave,
  type SaveV1,
} from "./save.ts";

const customLook: Look = {
  ...DEFAULT_LOOK,
  hairStyle: "buns",
  outfit: "fur",
  outfitColor: "#3fe0d0",
};

test("the save key is versioned", () => {
  assert.equal(SAVE_KEY, "daydaze-save-v1");
});

test("createDefaultSave uses the default look and auto quality", () => {
  assert.deepEqual(createDefaultSave("Mango Fan"), {
    version: 1,
    name: "Mango Fan",
    look: DEFAULT_LOOK,
    swim: DEFAULT_SWIM,
    coins: STARTING_COINS,
    wardrobe: [],
    body: DEFAULT_BODY,
    closet: { favorites: [], outfits: [] },
    settings: {
      graphics: defaultGraphics(),
      muted: false,
      effects: "full",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
    home: { locked: true, guests: "use", furniture: [] },
    stash: { ...STARTER_STASH },
    jail: { endsAt: null },
    injury: { endsAt: null },
    cold: { ...DEFAULT_COLD },
    crime: { offences: 0, bans: {}, stolen: {} },
    courier: { run: null, result: null, reputation: 0 },
    bests: {},
    challenges: { day: 0, done: [] },
    progression: freshProgression(),
    car: null,
    garage: ["quill-lite"],
    records: [],
    onboarded: false,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: null,
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    grow: emptyGrow(),
    inventory: {},
    strainCollection: [],
    giftDay: 0,
    streak: {
      count: 0,
      best: 0,
      last: 0,
      days: [],
      frozen: [],
      freezeWeek: -1,
    },
    shifts: { day: 0, today: 0, worked: {} },
    npcs: {},
  });
});

test("createDefaultSave does not share the default look object", () => {
  const save = createDefaultSave("Mango Fan");
  assert.notEqual(save.look, DEFAULT_LOOK);
});

test("a save round-trips through serializeSave and loadSave", () => {
  const save: SaveV1 = {
    version: 1,
    name: "Velvet_Kat-99",
    look: customLook,
    swim: { style: "one-piece", color: "#ff2f9a" },
    coins: 320,
    wardrobe: [],
    body: DEFAULT_BODY,
    closet: { favorites: [], outfits: [] },
    settings: {
      graphics: presetGraphics("performance"),
      muted: true,
      effects: "off",
      panelOpen: true,
      strictChat: true,
      highAudio: true,
      softParanoia: false,
    },
    home: {
      locked: false,
      guests: "look",
      furniture: [{ id: "sofa", cell: [0, 0], rotation: 1 }],
    },
    stash: { sofa: 2, lamp: 3 },
    jail: { endsAt: 1_900_000_000_000 },
    injury: { endsAt: 1_900_000_001_000 },
    cold: { ...DEFAULT_COLD },
    crime: { offences: 3, bans: { bodega: 1_900_000_000_000 }, stolen: {} },
    courier: { run: null, result: null, reputation: 0 },
    bests: {},
    challenges: { day: 0, done: [] },
    progression: freshProgression(),
    car: {
      id: "quill-lite",
      color: "#ff4fb3",
      at: [30, 3],
      yaw: 1,
      fuel: 0.5,
    },
    garage: ["quill-lite"],
    records: [],
    onboarded: true,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: {
      kind: "cat",
      name: "Mochi",
      adoptedAt: 5,
      fedAt: 9,
      training: EMPTY_TRAINING,
    },
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    grow: emptyGrow(),
    inventory: {},
    strainCollection: [],
    giftDay: 0,
    streak: {
      count: 0,
      best: 0,
      last: 0,
      days: [],
      frozen: [],
      freezeWeek: -1,
    },
    shifts: { day: 0, today: 0, worked: {} },
    npcs: { "piercing:vix": { visits: 3, last: 40 } },
  };
  assert.deepEqual(loadSave(serializeSave(save), "Fallback"), save);
});

test("a save from before the apartment, jail and crime fields still loads", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Velvet_Kat-99",
    look: customLook,
    settings: { quality: "low", muted: true, effects: "off" },
  });
  const loaded = loadSave(old, "Fallback");
  // the strict chat filter starts off
  assert.equal(loaded.settings.strictChat, false);
  assert.deepEqual(loaded.home, {
    locked: true,
    guests: "use",
    furniture: [],
  });
  assert.deepEqual(loaded.jail, { endsAt: null });
  assert.deepEqual(loaded.crime, { offences: 0, bans: {}, stolen: {} });
});

test("a damaged home, jail or crime field falls back without losing the rest", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "Kept Name",
    home: { locked: "yes", furniture: "lots" },
    jail: { endsAt: "later" },
    crime: { offences: -1, bans: "none" },
  });
  const loaded = loadSave(raw, "Fallback");
  assert.equal(loaded.name, "Kept Name");
  assert.deepEqual(loaded.home, {
    locked: true,
    guests: "use",
    furniture: [],
  });
  assert.deepEqual(loaded.jail, { endsAt: null });
  assert.deepEqual(loaded.crime, { offences: 0, bans: {}, stolen: {} });
});

test("a save from before furniture stashes starts with the starter set and keeps its placed pieces", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "Kept Name",
    home: {
      locked: false,
      furniture: [{ id: "fridge", cell: [0, 1], rotation: 0 }],
    },
  });
  const loaded = loadSave(raw, "Fallback");
  assert.equal(loaded.stash.fridge, 1);
  assert.equal(loaded.stash.sofa, STARTER_STASH.sofa);
});

test("a save from before the swimsuit slot still loads", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Velvet_Kat-99",
    look: customLook,
    settings: { quality: "low", muted: true },
  });
  assert.deepEqual(loadSave(old, "Fallback"), {
    version: 1,
    name: "Velvet_Kat-99",
    look: customLook,
    swim: DEFAULT_SWIM,
    coins: STARTING_COINS,
    wardrobe: [],
    body: DEFAULT_BODY,
    closet: { favorites: [], outfits: [] },
    settings: {
      graphics: presetGraphics("performance"),
      muted: true,
      effects: "full",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
    home: { locked: true, guests: "use", furniture: [] },
    stash: { ...STARTER_STASH },
    jail: { endsAt: null },
    injury: { endsAt: null },
    cold: { ...DEFAULT_COLD },
    crime: { offences: 0, bans: {}, stolen: {} },
    courier: { run: null, result: null, reputation: 0 },
    bests: {},
    challenges: { day: 0, done: [] },
    progression: freshProgression(),
    car: null,
    garage: ["quill-lite"],
    records: [],
    onboarded: true,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: null,
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    grow: emptyGrow(),
    inventory: {},
    strainCollection: [],
    giftDay: 0,
    streak: {
      count: 0,
      best: 0,
      last: 0,
      days: [],
      frozen: [],
      freezeWeek: -1,
    },
    shifts: { day: 0, today: 0, worked: {} },
    npcs: {},
  });
});

test("a bad swimsuit falls back without touching the outfit", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    swim: { style: "bikini", color: "invalid" },
  });
  const save = loadSave(raw, "Fallback");
  assert.deepEqual(save.swim, DEFAULT_SWIM);
  assert.deepEqual(save.look, customLook);
});

test("loadSave falls back to a default save for missing or broken data", () => {
  const fallback = createDefaultSave("MangoGuest1234");
  for (const raw of [null, "", "{", "null", "42", '"save"', "[]"]) {
    assert.deepEqual(loadSave(raw, "MangoGuest1234"), fallback);
  }
});

test("loadSave keeps a valid name when the look is bad", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: { ...customLook, hairStyle: "mullet" },
    settings: {
      quality: "high",
      muted: true,
      effects: "full",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
  });
  assert.deepEqual(loadSave(raw, "Fallback"), {
    version: 1,
    name: "Kept Name",
    look: DEFAULT_LOOK,
    swim: DEFAULT_SWIM,
    coins: STARTING_COINS,
    wardrobe: [],
    body: DEFAULT_BODY,
    closet: { favorites: [], outfits: [] },
    settings: {
      graphics: presetGraphics("balanced"),
      muted: true,
      effects: "full",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
    home: { locked: true, guests: "use", furniture: [] },
    stash: { ...STARTER_STASH },
    jail: { endsAt: null },
    injury: { endsAt: null },
    cold: { ...DEFAULT_COLD },
    crime: { offences: 0, bans: {}, stolen: {} },
    courier: { run: null, result: null, reputation: 0 },
    bests: {},
    challenges: { day: 0, done: [] },
    progression: freshProgression(),
    car: null,
    garage: ["quill-lite"],
    records: [],
    onboarded: true,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: null,
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    grow: emptyGrow(),
    inventory: {},
    strainCollection: [],
    giftDay: 0,
    streak: {
      count: 0,
      best: 0,
      last: 0,
      days: [],
      frozen: [],
      freezeWeek: -1,
    },
    shifts: { day: 0, today: 0, worked: {} },
    npcs: {},
  });
});

test("loadSave keeps a valid look when the name is bad", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "<script>",
    look: customLook,
  });
  assert.deepEqual(loadSave(raw, "Fallback"), {
    version: 1,
    name: "Fallback",
    look: customLook,
    swim: DEFAULT_SWIM,
    coins: STARTING_COINS,
    wardrobe: [],
    body: DEFAULT_BODY,
    closet: { favorites: [], outfits: [] },
    settings: {
      graphics: defaultGraphics(),
      muted: false,
      effects: "full",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
    home: { locked: true, guests: "use", furniture: [] },
    stash: { ...STARTER_STASH },
    jail: { endsAt: null },
    injury: { endsAt: null },
    cold: { ...DEFAULT_COLD },
    crime: { offences: 0, bans: {}, stolen: {} },
    courier: { run: null, result: null, reputation: 0 },
    bests: {},
    challenges: { day: 0, done: [] },
    progression: freshProgression(),
    car: null,
    garage: ["quill-lite"],
    records: [],
    onboarded: true,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: null,
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    grow: emptyGrow(),
    inventory: {},
    strainCollection: [],
    giftDay: 0,
    streak: {
      count: 0,
      best: 0,
      last: 0,
      days: [],
      frozen: [],
      freezeWeek: -1,
    },
    shifts: { day: 0, today: 0, worked: {} },
    npcs: {},
  });
});

test("loadSave repairs settings field by field", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    settings: { quality: "ultra", muted: true },
  });
  assert.deepEqual(loadSave(raw, "Fallback").settings, {
    graphics: defaultGraphics(),
    muted: true,
    effects: "full",
    panelOpen: false,
    strictChat: false,
    highAudio: true,
    softParanoia: false,
  });
  const badMuted = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    settings: { quality: "low", muted: "yes" },
  });
  assert.deepEqual(loadSave(badMuted, "Fallback").settings, {
    graphics: presetGraphics("performance"),
    muted: false,
    effects: "full",
    panelOpen: false,
    strictChat: false,
    highAudio: true,
    softParanoia: false,
  });
});

test("a save from before the effects setting loads with full effects", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    settings: { quality: "low", muted: true },
  });
  assert.equal(loadSave(old, "Fallback").settings.effects, "full");
});

test("loadSave repairs the effects setting without touching the rest", () => {
  const raw = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    settings: {
      quality: "low",
      muted: true,
      effects: "loud",
      panelOpen: false,
      strictChat: false,
      highAudio: true,
      softParanoia: false,
    },
  });
  assert.deepEqual(loadSave(raw, "Fallback").settings, {
    graphics: presetGraphics("performance"),
    muted: true,
    effects: "full",
    panelOpen: false,
    strictChat: false,
    highAudio: true,
    softParanoia: false,
  });
  const low = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    settings: { quality: "low", muted: true, effects: "low", panelOpen: false },
  });
  assert.equal(loadSave(low, "Fallback").settings.effects, "low");
});

test("a save from before the economy starts with the starting coins", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    swim: DEFAULT_SWIM,
    settings: { quality: "low", muted: true, effects: "full" },
  });
  assert.equal(loadSave(old, "Fallback").coins, STARTING_COINS);
});

test("a bad coin balance falls back without touching the rest", () => {
  for (const coins of [-5, 2.5, "lots", 1_000_000_000]) {
    const raw = JSON.stringify({
      ...createDefaultSave("Kept Name"),
      look: customLook,
      coins,
    });
    const save = loadSave(raw, "Fallback");
    assert.equal(save.coins, STARTING_COINS, String(coins));
    assert.deepEqual(save.look, customLook);
  }
});

test("a save from before the wardrobe loads with nothing owned", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
    coins: 40,
  });
  assert.deepEqual(loadSave(old, "Fallback").wardrobe, []);
});

test("owned shop looks are kept and unowned ones are worn as the default", () => {
  const shopLook: Look = {
    ...customLook,
    outfit: "tracksuit-y2k",
    lips: "lips-chrome-berry",
  };
  const owned = JSON.stringify({
    ...createDefaultSave("Kept Name"),
    look: shopLook,
    wardrobe: ["tracksuit-y2k", "lips-chrome-berry", "mystery"],
  });
  const loaded = loadSave(owned, "Fallback");
  assert.deepEqual(loaded.look, shopLook);
  assert.deepEqual(loaded.wardrobe, ["tracksuit-y2k", "lips-chrome-berry"]);
  const unowned = JSON.stringify({
    ...createDefaultSave("Kept Name"),
    look: shopLook,
    wardrobe: ["lips-chrome-berry"],
  });
  assert.deepEqual(loadSave(unowned, "Fallback").look, {
    ...shopLook,
    outfit: DEFAULT_LOOK.outfit,
  });
});

test("body-shape sliders round-trip and a bad slider resets alone", () => {
  const shaped = {
    ...createDefaultSave("Kept Name"),
    body: {
      ...DEFAULT_BODY,
      bust: 70,
      hips: 30,
      waist: 55,
      height: 50,
      weight: 80,
      muscle: 65,
    },
  };
  assert.deepEqual(
    loadSave(serializeSave(shaped), "Fallback").body,
    shaped.body,
  );
  const bad = JSON.stringify({
    ...shaped,
    body: { bust: 999, hips: 30, waist: 55, height: 50 },
  });
  assert.deepEqual(loadSave(bad, "Fallback").body, {
    ...DEFAULT_BODY,
    bust: 50,
    hips: 30,
    waist: 55,
    height: 50,
  });
});

test("a save from before the body sliders loads at the default body", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Kept Name",
    look: customLook,
  });
  assert.deepEqual(loadSave(old, "Fallback").body, DEFAULT_BODY);
});

test("loadSave salvages valid fields from a wrong version", () => {
  const raw = JSON.stringify({ version: 7, name: "Kept Name", look: 3 });
  // a stored save of any version means a returning player: no walkthrough
  assert.deepEqual(loadSave(raw, "Fallback"), {
    ...createDefaultSave("Kept Name"),
    onboarded: true,
    visited: [],
    finds: [],
    donations: [],
    sets: [],
    pet: null,
    farm: createDefaultFarm(),
    cooking: EMPTY_COOKING,
    pottery: null,
    pots: [],
    crafts: EMPTY_CRAFTS,
    consigned: { pieces: [], day: 0, collected: 0 },
    contests: { windows: {}, trophy: false },
    fishJournal: {},
    bouquet: null,
    garden: createDefaultGarden(),
    grow: emptyGrow(),
    inventory: {},
    strainCollection: [],
    giftDay: 0,
    streak: {
      count: 0,
      best: 0,
      last: 0,
      days: [],
      frozen: [],
      freezeWeek: -1,
    },
    shifts: { day: 0, today: 0, worked: {} },
    npcs: {},
  });
});

test("loadSave drops unknown fields", () => {
  const raw = JSON.stringify({
    ...createDefaultSave("Kept Name"),
    cheats: 9999,
  });
  assert.deepEqual(loadSave(raw, "Fallback"), createDefaultSave("Kept Name"));
});

test("isValidDisplayName accepts 2 to 16 letters, digits, spaces, _ and -", () => {
  for (const name of [
    "Jo",
    "MangoGuest4821",
    "velvet kat",
    "a_b-c 1",
    "x".repeat(16),
  ]) {
    assert.equal(isValidDisplayName(name), true, name);
  }
});

test("isValidDisplayName rejects bad lengths, characters, padding and non-strings", () => {
  for (const name of [
    "",
    "J",
    "x".repeat(17),
    "  ",
    "    ",
    " Jo",
    "Jo ",
    "Jo!",
    "<b>hi</b>",
    "José",
    "tab\there",
    "new\nline",
    null,
    undefined,
    42,
    ["Jo"],
  ]) {
    assert.equal(isValidDisplayName(name), false, String(name));
  }
});

function sequence(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

test("generateGuestName is deterministic for a given random function", () => {
  assert.equal(
    generateGuestName(sequence(0.3, 0.6, 0.1)),
    generateGuestName(sequence(0.3, 0.6, 0.1)),
  );
  assert.equal(
    generateGuestName(() => 0),
    "MangoGuest1000",
  );
});

test("generateGuestName ends in four digits after a mango-themed name", () => {
  assert.match(
    generateGuestName(sequence(0.5, 0.5, 0.4821)),
    /^[A-Z][a-z]+[A-Z][a-z]+\d{4}$/,
  );
});

test("generateGuestName is always a valid display name, even for bad randoms", () => {
  const randoms = [0, 0.999999, 1, -1, 2, Number.NaN, Infinity, -Infinity];
  for (const a of randoms) {
    for (const b of randoms) {
      for (const c of randoms) {
        const name = generateGuestName(sequence(a, b, c));
        assert.equal(isValidDisplayName(name), true, name);
        assert.match(name, /\d{4}$/);
      }
    }
  }
});

test("the dressing-room drawer starts closed and keeps its saved state", () => {
  assert.equal(createDefaultSave("Kept Name").settings.panelOpen, false);
  const old = JSON.stringify({
    version: 1,
    name: "Kept Name",
    settings: { quality: "low", muted: true, effects: "low" },
  });
  assert.equal(loadSave(old, "Fallback").settings.panelOpen, false);
  const open = JSON.stringify({
    version: 1,
    name: "Kept Name",
    settings: { panelOpen: true },
  });
  assert.equal(loadSave(open, "Fallback").settings.panelOpen, true);
  const bad = JSON.stringify({
    version: 1,
    name: "Kept Name",
    settings: { panelOpen: "yes" },
  });
  assert.equal(loadSave(bad, "Fallback").settings.panelOpen, false);
});

test("a new player has not been through onboarding yet", () => {
  assert.equal(loadSave(null, "Mango Fan").onboarded, false);
  assert.equal(loadSave("{not json", "Mango Fan").onboarded, false);
});

test("a save from before onboarding counts as onboarded", () => {
  const old = JSON.stringify({ version: 1, name: "Old Timer", coins: 50 });
  assert.equal(loadSave(old, "Mango Fan").onboarded, true);
});

test("the onboarded flag round-trips; a bad one counts as an existing save", () => {
  const fresh = createDefaultSave("Mango Fan");
  assert.equal(loadSave(serializeSave(fresh), "x").onboarded, false);
  const done = { ...fresh, onboarded: true };
  assert.equal(loadSave(serializeSave(done), "x").onboarded, true);
  const bad = JSON.stringify({ ...fresh, onboarded: "yes" });
  assert.equal(loadSave(bad, "x").onboarded, true);
});

test("the album's places and claimed sets round-trip and are cleaned", () => {
  const save: SaveV1 = {
    ...createDefaultSave("Mango Fan"),
    visited: ["karaoke", "bowling"],
    sets: ["y2k"],
  };
  const back = loadSave(serializeSave(save), "x");
  assert.deepEqual(back.visited, ["karaoke", "bowling"]);
  assert.deepEqual(back.sets, ["y2k"]);
  const bad = JSON.stringify({ ...save, visited: ["moon"], sets: "y2k" });
  assert.deepEqual(loadSave(bad, "x").visited, []);
  assert.deepEqual(loadSave(bad, "x").sets, []);
});

test("a bad pet is dropped without losing the rest of the save", () => {
  const raw = JSON.stringify({
    name: "PeachyBloom4821",
    coins: 77,
    pet: { kind: "dragon", name: "Smaug", adoptedAt: 1, fedAt: 1 },
  });
  const save = loadSave(raw, "Fallback");
  assert.equal(save.pet, null);
  assert.equal(save.coins, 77);
  const ok = loadSave(
    JSON.stringify({ pet: { kind: "cat", name: "Mochi", adoptedAt: 1 } }),
    "Fallback",
  );
  assert.deepEqual(ok.pet, {
    kind: "cat",
    name: "Mochi",
    adoptedAt: 1,
    fedAt: 1,
    training: EMPTY_TRAINING,
  });
});

test("farm state round-trips through the save system", () => {
  const save = createDefaultSave("Farmer John");
  save.farm.plots[0] = { crop: "carrot", plantedAt: 5000, wateredAt: 6000 };
  save.farm.groceries.carrot = 12;
  save.farm.animalsFedAt.cow = 7000;

  const back = loadSave(serializeSave(save), "x");
  assert.deepEqual(back.farm, save.farm);
});

test("Clay Day saves the latest validated piece without losing other progress", () => {
  const piece = {
    clay: {
      left: Array<number>(8).fill(0.4),
      right: Array<number>(8).fill(0.4),
      height: 0.9,
    },
    target: "mug",
    glaze: "#68b5a4",
  };
  const saved = loadSave(
    JSON.stringify({ name: "Clay Fan", coins: 123, pottery: piece }),
    "Guest",
  );
  assert.equal(saved.pottery?.target, "mug");
  assert.equal(saved.pottery?.glaze, "#68b5a4");
  assert.equal(saved.coins, 123);
  assert.deepEqual(
    loadSave(serializeSave(saved), "Guest").pottery,
    saved.pottery,
  );
  assert.equal(
    loadSave(
      JSON.stringify({ pottery: { ...piece, glaze: "bad" }, coins: 123 }),
      "Guest",
    ).pottery,
    null,
  );
  assert.equal(createDefaultSave("Guest").pottery, null);
});

test("garden state round-trips through the save system", () => {
  const save = createDefaultSave("Gardener Green");
  save.garden.plots[0] = {
    claimed: true,
    crop: "tomato",
    plantedAt: 1000,
    wateredAt: 2000,
    growthMs: 500,
  };
  save.garden.plots[1].claimed = true;
  save.garden.produce.tomato = 8;
  save.garden.produce.strawberry = 14;

  const back = loadSave(serializeSave(save), "x");
  assert.deepEqual(back.garden, save.garden);
});

test("the pouch and gift day round-trip, and corrupt ones are salvaged", () => {
  const save = createDefaultSave("Stash Friend");
  save.inventory = { "joint-sativa": 2, "vape-hemp": 1 };
  save.giftDay = 20_000;
  const back = loadSave(serializeSave(save), "Fallback");
  assert.deepEqual(back.inventory, save.inventory);
  assert.equal(back.giftDay, 20_000);
  const bad = loadSave(
    JSON.stringify({
      inventory: { "joint-sativa": -3, nope: 1 },
      giftDay: "x",
    }),
    "Fallback",
  );
  assert.deepEqual(bad.inventory, {});
  assert.equal(bad.giftDay, 0);
  // saves from before the pouch load with an empty one
  const old = loadSave(JSON.stringify({ name: "Older Save" }), "Fallback");
  assert.deepEqual(old.inventory, {});
  assert.equal(old.giftDay, 0);
});

test("a teen save keeps its pouch: loading never strips it", () => {
  const save = createDefaultSave("Grown Up");
  save.inventory = { "edible-indica": 4 };
  assert.deepEqual(
    loadSave(serializeSave(save), "Fallback").inventory,
    save.inventory,
  );
});

test("a save from before highAudio loads with highAudio enabled", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Old Player",
    settings: { quality: "low", muted: true, effects: "low" },
  });
  assert.equal(loadSave(old, "Fallback").settings.highAudio, true);
});

test("loadSave preserves highAudio setting when boolean and defaults when invalid", () => {
  const off = JSON.stringify({
    version: 1,
    name: "Player",
    settings: { highAudio: false },
  });
  assert.equal(loadSave(off, "Fallback").settings.highAudio, false);

  const invalid = JSON.stringify({
    version: 1,
    name: "Player",
    settings: { highAudio: "yes" },
  });
  assert.equal(loadSave(invalid, "Fallback").settings.highAudio, true);
});

test("softParanoia defaults off, preserves booleans, and resets invalid values", () => {
  const old = JSON.stringify({
    version: 1,
    name: "Old Player",
    settings: { quality: "low", muted: false, effects: "full" },
  });
  assert.equal(loadSave(old, "Fallback").settings.softParanoia, false);

  const on = JSON.stringify({
    version: 1,
    name: "Player",
    settings: { softParanoia: true },
  });
  assert.equal(loadSave(on, "Fallback").settings.softParanoia, true);

  const invalid = JSON.stringify({
    version: 1,
    name: "Player",
    settings: { softParanoia: "loud" },
  });
  assert.equal(loadSave(invalid, "Fallback").settings.softParanoia, false);
});

test("a save from before the Graphics menu migrates its quality setting", () => {
  for (const [quality, preset] of [
    ["auto", "auto"],
    ["high", "balanced"],
    ["low", "performance"],
  ] as const) {
    const old = JSON.stringify({ version: 1, settings: { quality } });
    assert.equal(loadSave(old, "Fallback").settings.graphics.preset, preset);
  }
});

test("custom graphics settings survive a save and load", () => {
  const save = createDefaultSave("Kept Name");
  save.settings.graphics = changeAdvanced(presetGraphics("realistic"), {
    highDetail: false,
    ao: false,
    fpsCap: 30,
  });
  const loaded = loadSave(JSON.stringify(save), "Fallback");
  assert.deepEqual(loaded.settings.graphics, save.settings.graphics);
});

test("a saved shift record survives a reload and bad ones are cleaned", () => {
  const save = createDefaultSave("Kai");
  save.shifts = { day: 9, today: 2, worked: { barista: 4 } };
  assert.deepEqual(
    loadSave(serializeSave(save), "Fallback").shifts,
    save.shifts,
  );
  const bad = JSON.stringify({ ...save, shifts: { day: -4, worked: 7 } });
  assert.deepEqual(loadSave(bad, "Fallback").shifts, {
    day: 0,
    today: 0,
    worked: {},
  });
});

test("the closet's favorites and outfits round-trip; older or bad ones start empty", () => {
  const wear = encodeWear(outfitWear("jeans", "#3fe0d0"));
  const save = {
    ...createDefaultSave("Kat"),
    closet: {
      favorites: ["tee" as const],
      outfits: [{ name: "Brunch", wear }],
    },
  };
  assert.deepEqual(loadSave(serializeSave(save), "x").closet, save.closet);
  assert.deepEqual(loadSave(JSON.stringify({ name: "Kat" }), "x").closet, {
    favorites: [],
    outfits: [],
  });
  assert.deepEqual(loadSave(JSON.stringify({ closet: 7 }), "x").closet, {
    favorites: [],
    outfits: [],
  });
});

test("injury survives reload and invalid injury is discarded", () => {
  const save = { ...createDefaultSave("Guest"), injury: { endsAt: 12345 } };
  assert.deepEqual(loadSave(serializeSave(save), "Guest").injury, save.injury);
  assert.deepEqual(loadSave('{"injury":{"endsAt":"bad"}}', "Guest").injury, {
    endsAt: null,
  });
});

test("full character snapshots persist with the rest of the save", () => {
  const save = createDefaultSave("Kat");
  save.closet = {
    ...save.closet,
    looks: [
      { name: "Evening", look: save.look, body: save.body, swim: save.swim },
    ],
  };
  assert.deepEqual(loadSave(serializeSave(save), "x"), save);
});

test("a second tab's write is adopted, so the first tab never overwrites it", () => {
  const mine = createDefaultSave("Mine");
  const theirs = { ...mine, coins: mine.coins + 500 };
  const adopted = adoptStoredSave(mine, serializeSave(theirs), "Guest");
  assert.equal(adopted?.coins, theirs.coins);
});

test("adopting another tab's save keeps the furthest car meet journal", () => {
  const mine = createDefaultSave("Mine");
  const withMeets = (save: SaveV1, carMeets: SaveV1["carMeets"]): SaveV1 => ({
    ...save,
    ...(carMeets ? { carMeets } : {}),
  });
  const adopt = (
    stored: SaveV1["carMeets"],
    current: SaveV1["carMeets"],
  ): SaveV1["carMeets"] =>
    adoptStoredSave(
      withMeets(mine, current),
      serializeSave(withMeets({ ...mine, coins: mine.coins + 1 }, stored)),
      "Guest",
    )?.carMeets;
  // each journal field keeps its own maximum
  assert.deepEqual(adopt({ slot: 2, attended: 1 }, { slot: 1, attended: 3 }), {
    slot: 2,
    attended: 3,
  });
  // a journal only this tab has is kept; one only the stored save has stays
  assert.deepEqual(adopt(undefined, { slot: 4, attended: 2 }), {
    slot: 4,
    attended: 2,
  });
  assert.deepEqual(adopt({ slot: 5, attended: 2 }, undefined), {
    slot: 5,
    attended: 2,
  });
  assert.equal(adopt(undefined, undefined), undefined);
});

test("adoptStoredSave ignores our own echo, a cleared key and nothing new", () => {
  const mine = createDefaultSave("Mine");
  assert.equal(adoptStoredSave(mine, serializeSave(mine), "Guest"), null);
  assert.equal(adoptStoredSave(mine, null, "Guest"), null);
});

test("a tab that saves after another tab wrote adopts it instead of overwriting", () => {
  const a = createDefaultSave("Tab");
  const loaded = serializeSave(a);
  // tab B earns coins and stores them; tab A (unaware yet) goes to save
  const b = serializeSave({ ...a, coins: a.coins + 500 });
  const step = planPersist({ ...a, onboarded: true }, b, loaded, "Guest");
  assert.ok("adopt" in step);
  assert.equal(step.adopt.coins, a.coins + 500);
});

test("planPersist writes when storage is unchanged, empty or our own", () => {
  const a = createDefaultSave("Tab");
  const raw = serializeSave(a);
  for (const stored of [raw, null]) {
    const step = planPersist(a, stored, raw, "Guest");
    assert.deepEqual(step, { write: raw });
  }
});

function samplePot(glaze: string) {
  const clay = freshClay();
  const res = scorePot(clay, "bowl");
  return { clay, target: "bowl" as const, glaze, score: res.score };
}

test("pots and legacy pottery round-trip both ways", () => {
  const pot1 = samplePot(GLAZES[0].color);
  const pot2 = samplePot(GLAZES[1].color);

  // Legacy single pottery wraps into pots and keeps pottery mirroring newest.
  const legacyRaw = JSON.stringify({
    ...createDefaultSave("Kai"),
    pots: undefined,
    pottery: pot1,
  });
  const fromLegacy = loadSave(legacyRaw, "Fallback");
  assert.deepEqual(fromLegacy.pots, [pot1]);
  assert.deepEqual(fromLegacy.pottery, pot1);

  // Multiple pots emit both, with pottery mirroring the newest (last).
  const multiRaw = JSON.stringify({
    ...createDefaultSave("Kai"),
    pots: [pot1, pot2],
    pottery: pot1,
  });
  const fromMulti = loadSave(multiRaw, "Fallback");
  assert.deepEqual(fromMulti.pots, [pot1, pot2]);
  assert.deepEqual(fromMulti.pottery, pot2);

  // Truncates past SHELF_CAP (8), keeping newest last.
  const ten = Array.from({ length: 10 }, (_, i) =>
    samplePot(i === 9 ? pot2.glaze : pot1.glaze),
  );
  const capped = loadSave(
    JSON.stringify({ ...createDefaultSave("Kai"), pots: ten }),
    "Fallback",
  );
  assert.equal(capped.pots.length, 8);
  assert.deepEqual(capped.pottery, pot2);
});

test("cleanConsigned and cleanContests drop malformed inputs cleanly", () => {
  assert.deepEqual(cleanConsigned(null), { pieces: [], day: 0, collected: 0 });
  assert.deepEqual(cleanConsigned([]), { pieces: [], day: 0, collected: 0 });
  assert.deepEqual(
    cleanConsigned({ pieces: [null, {}], day: -1, collected: 1.5 }),
    {
      pieces: [],
      day: 0,
      collected: 0,
    },
  );
  const pot = samplePot(GLAZES[0].color);
  assert.equal(
    cleanConsigned({
      pieces: Array.from({ length: 5 }, (_, i) => ({
        pot,
        listedAt: 1000 + i,
        price: 20,
      })),
      day: 1,
      collected: 1,
    }).pieces.length,
    3,
  );

  assert.deepEqual(cleanContests(null), { windows: {}, trophy: false });
  assert.deepEqual(cleanContests([]), { windows: {}, trophy: false });
  assert.deepEqual(
    cleanContests({
      windows: {
        "": { entered: true, kg: 1 },
        bad1: null,
        bad2: { entered: "yes", kg: 1 },
        bad3: { entered: true, kg: -5 },
        ok: { entered: true, kg: null },
      },
      trophy: false,
    }),
    { windows: { ok: { entered: true, kg: null } }, trophy: false },
  );
});

test("consigned ledger survives JSON.stringify and contests prunes to 8 with trophy latched", () => {
  const pot = samplePot(GLAZES[0].color);
  const consigned = cleanConsigned({
    pieces: [{ pot, listedAt: Date.now() + 60_000, price: 42, sold: true }],
    day: 20_000,
    collected: 3,
  });
  const round: unknown = JSON.parse(JSON.stringify(consigned));
  assert.deepEqual(cleanConsigned(round), consigned);
  assert.equal("sold" in consigned.pieces[0], false);

  const windows: Record<string, { entered: boolean; kg: number | null }> = {};
  for (let i = 0; i < 12; i++) {
    windows[`marina-derby:2026-12-${String(i + 1).padStart(2, "0")}T16Z`] = {
      entered: true,
      kg: i,
    };
  }
  const contests = cleanContests({ windows, trophy: true });
  assert.equal(Object.keys(contests.windows).length, 8);
  assert.equal(contests.trophy, true);
  assert.ok("marina-derby:2026-12-12T16Z" in contests.windows);
  assert.equal("marina-derby:2026-12-01T16Z" in contests.windows, false);
});

test("full cozy-loop fields stay well under 6 KiB of MAX_SAVE_BYTES", () => {
  const pot = samplePot(GLAZES[0].color);
  const pots = Array.from({ length: 8 }, () => pot);
  const pieces = Array.from({ length: 3 }, (_, i) => ({
    pot,
    listedAt: 1_700_000_000_000 + i,
    price: 50,
  }));
  const windows: Record<string, { entered: boolean; kg: number }> = {};
  for (let i = 0; i < 8; i++) {
    windows[`marina-derby:2026-12-${String(i + 1).padStart(2, "0")}T16Z`] = {
      entered: true,
      kg: 12.5,
    };
  }
  const bytes = new TextEncoder().encode(
    JSON.stringify({
      pots,
      consigned: { pieces, day: 20_000, collected: 4 },
      contests: { windows, trophy: true },
      produce: { day: 20_000, sold: 10 },
    }),
  ).length;
  assert.ok(bytes < 6144, `cozy fields were ${bytes} bytes (>= 6144)`);
});

test("adopting another tab's save keeps each pet trick personal record", () => {
  const base = createDefaultSave("Guest");
  const older = {
    kind: "cat",
    name: "Mochi",
    adoptedAt: 1,
    fedAt: 1,
    training: {
      ...EMPTY_TRAINING,
      skills: { sit: 2, stay: 0, come: 0 },
    },
  } as const;
  const newer = {
    ...older,
    training: {
      ...EMPTY_TRAINING,
      skills: { sit: 0, stay: 3, come: 0 },
    },
  };
  const merged = adoptStoredSave(
    { ...base, pet: older },
    serializeSave({ ...base, pet: newer }),
    "Guest",
  );
  assert.deepEqual(merged?.pet?.training.skills, { sit: 2, stay: 3, come: 0 });
});

test("two tabs preserve independent crop mastery records when merging their saves", () => {
  const first = createDefaultSave("Mango Fan");
  first.farm.mastery.carrot = { harvests: 4, rare: 1 };
  const second = createDefaultSave("Mango Fan");
  second.farm.mastery.carrot = { harvests: 3, rare: 0 };
  second.garden.mastery.herb = { harvests: 1, rare: 1 };
  const merged = adoptStoredSave(first, serializeSave(second), first.name);
  assert.deepEqual(merged?.farm.mastery.carrot, { harvests: 4, rare: 1 });
  assert.deepEqual(merged?.garden.mastery.herb, { harvests: 1, rare: 1 });
});

test("named strain discoveries survive an empty pouch and older saves default to none", () => {
  const save = createDefaultSave("Collector");
  save.strainCollection = ["mango-mosaic", "velvet-orbit"];
  assert.deepEqual(
    loadSave(serializeSave(save), "Fallback").strainCollection,
    save.strainCollection,
  );
  assert.deepEqual(
    loadSave(
      JSON.stringify({
        strainCollection: ["velvet-orbit", "unknown", "velvet-orbit"],
      }),
      "Fallback",
    ).strainCollection,
    ["velvet-orbit"],
  );
  assert.deepEqual(
    loadSave(JSON.stringify({ name: "Older Save" }), "Fallback")
      .strainCollection,
    [],
  );
});

test("private grow plots survive a save round-trip and old saves default to empty", () => {
  const save = createDefaultSave("Mango Fan");
  save.grow = [
    { strain: "sativa", plantedAt: 100, firstWaterAt: 200, wateredAt: 200 },
    null,
  ];
  assert.deepEqual(loadSave(serializeSave(save), "Guest").grow, save.grow);
  assert.deepEqual(
    loadSave(JSON.stringify({ ...save, grow: undefined }), "Guest").grow,
    emptyGrow(),
  );
  assert.deepEqual(
    loadSave(JSON.stringify({ ...save, grow: [false, 3] }), "Guest").grow,
    emptyGrow(),
  );
});

test("the fish journal survives a save round trip and old saves start empty", () => {
  const save = createDefaultSave("Mango Fan");
  const withFish = {
    ...save,
    fishJournal: { marina: { Sardine: 0.2 }, farm: { "Golden koi": 3 } },
  };
  assert.deepEqual(
    loadSave(serializeSave(withFish), save.name).fishJournal,
    withFish.fishJournal,
  );
  assert.deepEqual(
    loadSave(JSON.stringify({ version: 1 }), save.name).fishJournal,
    {},
  );
});

test("invalid journal species and weights do not survive loading", () => {
  const loaded = loadSave(
    JSON.stringify({
      version: 1,
      fishJournal: {
        marina: { Sardine: 0.2, "Golden koi": 2, Mackerel: 99, "Sea bass": -1 },
        forest: { "Brook trout": "0.5" },
        nonexistent: { Sardine: 0.2 },
      },
    }),
    "Mango Fan",
  );
  assert.deepEqual(loaded.fishJournal, { marina: { Sardine: 0.2 } });
});

test("two tabs keep their best caught species when adopting each other's saves", () => {
  const current = {
    ...createDefaultSave("Mango Fan"),
    fishJournal: {
      marina: { Sardine: 0.3 },
      farm: { Minnow: 0.1 },
    },
  };
  const other = {
    ...createDefaultSave("Mango Fan"),
    fishJournal: {
      marina: { Sardine: 0.2, Mackerel: 1.5 },
      forest: { "Brook trout": 0.8 },
    },
  };
  const next = adoptStoredSave(current, serializeSave(other), current.name);
  assert.deepEqual(next?.fishJournal, {
    marina: { Sardine: 0.3, Mackerel: 1.5 },
    forest: { "Brook trout": 0.8 },
    farm: { Minnow: 0.1 },
  });
});

test("a different local player name does not inherit the previous fishing journal", () => {
  const current = {
    ...createDefaultSave("Ana"),
    fishJournal: { marina: { Sardine: 0.3 } },
  };
  const other = createDefaultSave("Mango");
  assert.deepEqual(
    adoptStoredSave(current, serializeSave(other), current.name)?.fishJournal,
    {},
  );
});

test("adopting concurrent harvest journals reconciles both permanent XP claims", () => {
  const base = createDefaultSave("Mango Fan");
  const farm = payHobbyMilestones({
    ...base,
    farm: { ...base.farm, mastery: { carrot: { harvests: 1, rare: 0 } } },
  });
  const garden = payHobbyMilestones({
    ...base,
    garden: { ...base.garden, mastery: { herb: { harvests: 1, rare: 0 } } },
  });
  const merged = adoptStoredSave(farm, serializeSave(garden), base.name);
  assert.equal(merged?.progression.xp.hustle, 40);
  assert.deepEqual(
    new Set(merged?.progression.hobbies),
    new Set(["farm:carrot:1", "garden:herb:1"]),
  );
  assert.equal(
    merged &&
      adoptStoredSave(merged, serializeSave(farm), base.name)?.progression.xp
        .hustle,
    40,
  );
});

test("two guest shows retain the two prizes when their journals merge", () => {
  const base = createDefaultSave("Mango Fan");
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  base.pet = pet;
  const completed = (id: string) => {
    let show = beginPetShow(pet.training, 42, id);
    for (const cue of show.cues) show = answerShowCue(show, cue);
    const next = {
      ...base,
      pet: { ...pet, training: recordPetShow(pet.training, show) },
    };
    const prize = scorePrize(next, "pet-show", show.score, Date.now());
    assert.ok(prize);
    return applyPrize(next, "pet-show", prize);
  };
  const a = completed("a");
  const b = completed("b");
  const merged = adoptStoredSave(a, serializeSave(b), base.name);
  assert.ok(merged);
  assert.equal(merged.pet?.training.shows, 2);
  assert.ok(merged.progression.xp.fame > a.progression.xp.fame);
  assert.ok(merged.coins > a.coins);
  assert.equal(
    adoptStoredSave(a, serializeSave(merged), base.name)?.progression.xp.fame,
    merged.progression.xp.fame,
  );
});

test("two guest tabs discovering different finds retain both paid XP claims", () => {
  const base = createDefaultSave("Mango Fan");
  const first = payHobbyMilestones({ ...base, finds: ["downtown-1"] });
  const second = payHobbyMilestones({ ...base, finds: ["uptown-1"] });
  const merged = adoptStoredSave(first, serializeSave(second), base.name);
  assert.equal(merged?.progression.xp.hustle, 20);
  assert.deepEqual(
    new Set(merged?.progression.hobbies),
    new Set(["find:downtown-1", "find:uptown-1"]),
  );
});

test("two tabs preserve strain discoveries for the same player only", () => {
  const current = createDefaultSave("Collector");
  current.strainCollection = ["mango-mosaic"];
  const other = createDefaultSave("Collector");
  other.strainCollection = ["velvet-orbit"];
  assert.deepEqual(
    adoptStoredSave(current, serializeSave(other), current.name)
      ?.strainCollection,
    ["mango-mosaic", "velvet-orbit"],
  );
  other.name = "Someone Else";
  assert.deepEqual(
    adoptStoredSave(current, serializeSave(other), current.name)
      ?.strainCollection,
    ["velvet-orbit"],
  );
});

test("stable profileId keeps hobby records merged across renames and isolated across distinct accounts", () => {
  assert.equal(cleanProfileId("local_abc-123"), "local_abc-123");
  assert.equal(cleanProfileId("bad id!"), undefined);
  assert.equal(cleanProfileId(""), undefined);
  assert.equal(cleanProfileId(42), undefined);

  const beforeRename: SaveV1 = {
    ...createDefaultSave("Guest123"),
    profileId: "prof_1",
    fishJournal: { marina: { Sardine: 0.3 } },
    strainCollection: ["mango-mosaic"],
  };
  const afterRename: SaveV1 = {
    ...createDefaultSave("Kai"),
    profileId: "prof_1",
    fishJournal: { forest: { "Brook trout": 0.9 } },
    strainCollection: ["velvet-orbit"],
  };
  assert.equal(sameSaveIdentity(beforeRename, afterRename), true);
  const merged = adoptStoredSave(
    beforeRename,
    serializeSave(afterRename),
    afterRename.name,
  );
  assert.deepEqual(merged?.fishJournal, {
    forest: { "Brook trout": 0.9 },
    marina: { Sardine: 0.3 },
  });
  assert.deepEqual(merged?.strainCollection, ["mango-mosaic", "velvet-orbit"]);

  // Distinct accounts sharing the exact same display name must NOT merge.
  const otherAccount: SaveV1 = {
    ...createDefaultSave("Kai"),
    profileId: "prof_2",
    fishJournal: { farm: { Minnow: 0.2 } },
    strainCollection: ["sunlit-prism"],
  };
  assert.equal(sameSaveIdentity(afterRename, otherAccount), false);
  const isolated = adoptStoredSave(
    afterRename,
    serializeSave(otherAccount),
    otherAccount.name,
  );
  assert.deepEqual(isolated?.fishJournal, { farm: { Minnow: 0.2 } });
  assert.deepEqual(isolated?.strainCollection, ["sunlit-prism"]);

  // Legacy saves without profileId drop invalid ids; one-sided profileId must
  // never fall back to display name (prevents merging unrelated accounts).
  const loadedLegacy = loadSave(
    JSON.stringify({ version: 1, name: "Kai", profileId: "bad space" }),
    "Fallback",
  );
  assert.equal("profileId" in loadedLegacy, false);
  assert.equal(sameSaveIdentity(loadedLegacy, afterRename), false);
  assert.equal(
    adoptStoredSave(afterRename, serializeSave(loadedLegacy), loadedLegacy.name)
      ?.profileId,
    undefined,
  );
  // Two legacy saves without profileId still fall back to display name.
  const otherLegacy = loadSave(
    JSON.stringify({ version: 1, name: "Kai" }),
    "Fallback",
  );
  assert.equal(sameSaveIdentity(loadedLegacy, otherLegacy), true);

  // Automatic provisioning keeps a rename flow linked without manual IDs.
  const provisioned = ensureProfileId(
    loadSave(JSON.stringify({ version: 1, name: "OldName" }), "Fallback"),
    () => "auto_prof_1",
  );
  assert.equal(provisioned.profileId, "auto_prof_1");
  const renamed = {
    ...provisioned,
    name: "NewName",
    fishJournal: { forest: { "Brook trout": 0.9 } },
  };
  const withFish = {
    ...provisioned,
    fishJournal: { marina: { Sardine: 0.3 } },
  };
  assert.equal(sameSaveIdentity(withFish, renamed), true);
  assert.deepEqual(
    adoptStoredSave(withFish, serializeSave(renamed), renamed.name)
      ?.fishJournal,
    { forest: { "Brook trout": 0.9 }, marina: { Sardine: 0.3 } },
  );
  // Already provisioned save keeps its existing profileId unchanged.
  assert.equal(
    ensureProfileId(provisioned, () => "other"),
    provisioned,
  );
  // Default generator produces a valid profileId without custom callback.
  const autoId = ensureProfileId(
    loadSave(JSON.stringify({ version: 1, name: "Fresh" }), "Fallback"),
  ).profileId;
  assert.equal(cleanProfileId(autoId), autoId);
});

test("adopting a stored save replays receipts that the stored pantry cannot afford", () => {
  const base = createDefaultSave("Guest");
  base.farm.groceries.wheat = 2;
  const craft = (id: string) => {
    const run = beginCraft(base, "straw-charm", null, 100, id);
    assert.ok(run);
    return finishCraft(base, run, 3100);
  };
  const a = craft("a");
  const b = craft("b");
  const merged = adoptStoredSave(a, serializeSave(b), base.name);
  assert.ok(merged);
  assert.ok((merged.crafts.records["straw-charm"]?.crafted ?? 0) >= 1);
  assert.ok(merged.farm.groceries.wheat >= 0);
});

test("photo assignments survive a reload and merge across tabs for the same profile", () => {
  const save = createDefaultSave("Guest");
  const photo = { ...save, photoAssignments: ["marina-sunrise"] as const };
  const stored = loadSave(JSON.stringify(photo), save.name);
  assert.deepEqual(stored.photoAssignments, ["marina-sunrise"]);
  assert.equal(save.photoAssignments, undefined);
  const local = loadSave(
    JSON.stringify({ ...save, photoAssignments: ["museum-archive", "fake"] }),
    save.name,
  );
  assert.deepEqual(
    adoptStoredSave(local, serializeSave(stored), save.name)?.photoAssignments,
    ["marina-sunrise", "museum-archive"],
  );
});

test("a guest photo set completed across tabs pays Fame exactly once", () => {
  const base = createDefaultSave("Mango");
  const local = loadSave(
    JSON.stringify({
      ...base,
      photoAssignments: ["marina-sunrise", "beachside-sunset"],
    }),
    base.name,
  );
  const stored = loadSave(
    JSON.stringify({
      ...base,
      photoAssignments: ["aquarium-blue", "fairground-over-water"],
    }),
    base.name,
  );
  const merged = adoptStoredSave(local, serializeSave(stored), base.name, true);
  assert.ok(merged);
  assert.equal(merged.progression.xp.fame, 40);
  assert.equal(
    adoptStoredSave(local, serializeSave(merged), base.name, true)?.progression
      .xp.fame,
    40,
  );
  assert.equal(
    adoptStoredSave(local, serializeSave(stored), base.name, false)?.progression
      .xp.fame,
    0,
  );
});

test("bow color survives save and old looks remain valid", () => {
  const save = createDefaultSave("Bow");
  save.look = { ...save.look, hairStyle: "bow-braids", tieColor: "#12ab34" };
  assert.deepEqual(loadSave(serializeSave(save), "Fallback").look, save.look);
  const old = createDefaultSave("Old");
  assert.deepEqual(loadSave(serializeSave(old), "Fallback").look, old.look);
  const invalid = { ...save, look: { ...save.look, tieColor: "invalid" } };
  assert.deepEqual(
    loadSave(JSON.stringify(invalid), "Fallback").look,
    DEFAULT_LOOK,
  );
});

test("the first-night record round-trips, is cleaned, and old saves have none", () => {
  const fresh = createDefaultSave("Mango Fan");
  assert.equal(fresh.firstNight, undefined);
  assert.equal(loadSave(serializeSave(fresh), "x").firstNight, undefined);
  const picked = {
    ...fresh,
    firstNight: { path: "fame", done: false },
  } as const;
  assert.deepEqual(loadSave(serializeSave(picked), "x").firstNight, {
    path: "fame",
    done: false,
  });
  const old = JSON.stringify({ version: 1, name: "Old Timer", coins: 50 });
  const legacy = loadSave(old, "x");
  assert.equal(legacy.onboarded, true);
  assert.equal(legacy.firstNight, undefined);
  const dismissed = { ...picked, firstNight: { path: null, done: false } };
  assert.deepEqual(
    loadSave(serializeSave(dismissed), "x").firstNight,
    dismissed.firstNight,
  );
  const bad = JSON.stringify({ ...fresh, firstNight: { path: "x", done: 1 } });
  assert.equal(loadSave(bad, "x").firstNight, undefined);
});

test("a night finished in the other tab stays finished after adopting its save", () => {
  const base = { ...createDefaultSave("Mango Fan"), onboarded: true };
  const finished = {
    ...base,
    firstNight: { path: "hustle", done: true },
  } as const;
  const open = {
    ...base,
    firstNight: { path: "hustle", done: false },
  } as const;
  const adopted = adoptStoredSave(
    open,
    serializeSave({ ...base, coins: 999 }),
    "x",
  );
  assert.ok(adopted);
  assert.equal(adopted.firstNight, undefined);
  const kept = adoptStoredSave(
    finished,
    serializeSave({ ...base, coins: 999 }),
    "x",
  );
  assert.ok(kept);
  assert.deepEqual(kept.firstNight, { path: "hustle", done: true });
  const completedElsewhere = adoptStoredSave(
    open,
    serializeSave(finished),
    "x",
  );
  assert.ok(completedElsewhere);
  assert.deepEqual(completedElsewhere.firstNight, finished.firstNight);
  const stalePick = adoptStoredSave(
    finished,
    serializeSave({ ...open, coins: 999 }),
    "x",
  );
  assert.ok(stalePick);
  assert.deepEqual(stalePick.firstNight, finished.firstNight);
});
