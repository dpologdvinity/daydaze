// Ambience follows the active room, district, and the city's own daylight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { footstepsFor } from "./footstepIds.ts";
import { ambienceFor, filesCover, hasMusicBed, soundsFor } from "./ambience.ts";
import {
  APARTMENT_SOUND_IDS,
  ARCADE_SOUND_IDS,
  ROOM_DOOR_SOUND_IDS,
  soundFileFormats,
} from "./soundIds.ts";

test("city ambience follows daylight and beachside", () => {
  assert.deepEqual(ambienceFor("city", "downtown", 12), {
    "city-day": 0.3,
    "city-night": 0,
  });
  assert.deepEqual(ambienceFor("city", "downtown", 0), {
    "city-day": 0,
    "city-night": 0.3,
  });
  const dusk = ambienceFor("city", "downtown", 19.5);
  assert.equal(dusk["city-day"], 0.15);
  assert.equal(dusk["city-night"], 0.15);
  assert.deepEqual(ambienceFor("city", "beachside", 12), {
    surf: 0.3,
    "music-boardwalk": 0.2,
    boardwalk: 0.22,
  });
});

test("waterfront layers are distinct and fall away inland", () => {
  for (const id of ["surf", "marina-harbor", "marina-rigging"] as const)
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      id,
    );
  const beachside = ambienceFor("city", "beachside", 12);
  assert.equal(beachside.surf, 0.3);
  assert.equal(beachside["marina-harbor"], undefined);
  assert.equal(beachside["marina-rigging"], undefined);
  for (const inland of ["downtown", "uptown", "suburbia"] as const) {
    const levels = ambienceFor("city", inland, 12);
    assert.equal(levels.surf, undefined);
    assert.equal(levels["marina-harbor"], undefined);
    assert.equal(levels["marina-rigging"], undefined);
  }
  assert.deepEqual(ambienceFor("marina", "downtown", 12), {
    "marina-harbor": 0.28,
    "marina-rigging": 0.22,
  });
  assert.equal(ambienceFor("mermaid-cove", "downtown", 12).beach, 0.3);
  assert.equal(ambienceFor("mini-golf", "downtown", 12).beach, 0.3);
  assert.equal(
    filesCover({ "marina-harbor": 0.28, "marina-rigging": 0.22 }, new Set()),
    true,
  );
  assert.equal(
    filesCover(
      { "marina-harbor": 0.28, "marina-rigging": 0.22 },
      new Set(["marina-harbor"]),
    ),
    true,
  );
  assert.equal(
    filesCover(
      { "marina-harbor": 0.28, "marina-rigging": 0.22 },
      new Set(["marina-harbor", "marina-rigging"]),
    ),
    false,
  );
});
test("rooms select only their own ambience", () => {
  assert.deepEqual(ambienceFor("stadium", "downtown", 12), { stadium: 0.3 });
  assert.deepEqual(ambienceFor("plaza", "downtown", 12), { fountain: 0.3 });
  assert.deepEqual(ambienceFor("apartment", "downtown", 12), {
    "music-apartment": 0.2,
  });
});
test("music beds play only in their rooms", () => {
  assert.equal(ambienceFor("tiki-bar", "downtown", 12)["music-boardwalk"], 0.2);
  assert.equal(ambienceFor("city", "beachside", 12)["music-boardwalk"], 0.2);
  assert.equal(ambienceFor("violet-hour", "downtown", 12)["music-lounge"], 0.2);
  assert.equal(ambienceFor("city", "downtown", 12)["music-lounge"], undefined);
  assert.equal(
    ambienceFor("zoo", "downtown", 12)["music-boardwalk"],
    undefined,
  );
});

test("in Uptown's park the city hears birds, park atmosphere and the fountain, and less traffic", () => {
  const park = ambienceFor("city", "uptown", 12, true);
  assert.equal(park.park, 0.3);
  assert.equal(park["park-atmosphere"], 0.22);
  assert.equal(park.fountain, 0.2);
  assert.ok(
    (park["city-day"] ?? 0) <
      (ambienceFor("city", "uptown", 12)["city-day"] ?? 0),
  );
  assert.equal(ambienceFor("city", "uptown", 12).park, undefined);
  assert.equal(ambienceFor("city", "uptown", 12)["park-atmosphere"], undefined);
});

test("the synthesized bed stays on unless a sound file that plays covers the place", () => {
  const none = new Set<never>();
  // a room with no files keeps its synthesized bed
  assert.equal(filesCover({}, none), false);
  // the beach file covers the marina, until it fails to load or decode
  assert.equal(filesCover({ beach: 0.3 }, none), true);
  assert.equal(filesCover({ beach: 0.3 }, new Set(["beach"])), false);
  // a silent level covers nothing; a music bed alone is not ambience
  assert.equal(filesCover({ "city-night": 0 }, none), false);
  assert.equal(filesCover({ "music-lounge": 0.2 }, none), false);
  // the city at dusk: one of its two beds still plays
  assert.equal(
    filesCover({ "city-day": 0.1, "city-night": 0.2 }, new Set(["city-day"])),
    true,
  );
});

test("the boardwalk gets its crowd and gulls, a dive only the underwater loop", () => {
  assert.equal(ambienceFor("city", "beachside", 12).boardwalk, 0.22);
  assert.equal(ambienceFor("city", "downtown", 12).boardwalk, undefined);
  assert.deepEqual(ambienceFor("water-park", "downtown", 12, false, true), {
    underwater: 0.4,
  });
});

test("rooms preload only the one-shots they use", () => {
  assert.deepEqual(soundsFor("apartment"), [
    ...footstepsFor("apartment"),
    ...ROOM_DOOR_SOUND_IDS,
    ...APARTMENT_SOUND_IDS,
    "pet-dog",
    "pet-cat-meow",
    "pet-cat-purr",
  ]);
  const chores = ["farm-plant", "farm-water", "farm-harvest"] as const;
  for (const id of chores)
    assert.ok(soundsFor("apartment", "adult").includes(id));
  for (const id of chores) assert.ok(existsSync(`public/audio/${id}.ogg`), id);
  assert.ok(soundsFor("city").includes("footstep-wood"));
  assert.ok(soundsFor("zoo").includes("penguin"));
  assert.deepEqual(soundsFor("water-park"), [
    ...footstepsFor("water-park"),
    ...ROOM_DOOR_SOUND_IDS,
    "splash",
    "waterpark-dive",
    "waterpark-splash",
    "waterpark-jet",
  ]);
});

test("bowling preloads the roll and pin contact sounds", () => {
  const sounds = soundsFor("bowling");
  assert.ok(sounds.includes("bowling-roll"));
  assert.ok(sounds.includes("bowling-pins"));
});

test("boardwalk arcade preloads its retro minigame cues", () => {
  const sounds = soundsFor("boardwalk-arcade");
  for (const id of ARCADE_SOUND_IDS) {
    assert.ok(sounds.includes(id), id);
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      id,
    );
  }
  assert.ok(!soundsFor("city").includes("arcade-coin"));
});

test("skatepark preloads the rolling, wheels, and landing sounds", () => {
  const sounds = soundsFor("skatepark");
  for (const id of ["skate-roll", "skate-wheels", "skate-land"] as const) {
    assert.ok(sounds.includes(id), id);
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      id,
    );
  }
});

test("the forest trail hears recorded birdsong over the creek, day and night", () => {
  for (const hour of [12, 23]) {
    const levels = ambienceFor("forest", "downtown", hour);
    assert.equal(levels.forest, 0.35);
    assert.equal(levels.creek, 0.3);
    assert.equal(levels.park, undefined);
  }
  for (const id of ["forest", "park-atmosphere"] as const)
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      id,
    );
});

test("Kamayan preloads the cooking and serving recordings", () => {
  const sounds = soundsFor("kamayan-hall");
  for (const id of ["cooking-chop", "cooking-heat", "cooking-plate"] as const)
    assert.ok(sounds.includes(id));
});

test("the farm and garden preload their chore sounds", () => {
  const chores = ["crop-plant", "crop-water", "crop-harvest", "crop-rare"];
  const base = (room: "garden" | "farm") => [
    ...footstepsFor(room),
    ...ROOM_DOOR_SOUND_IDS,
  ];
  assert.deepEqual(soundsFor("garden"), [...base("garden"), ...chores]);
  assert.deepEqual(soundsFor("farm"), [...base("farm"), ...chores, "splash"]);
  for (const id of chores) assert.ok(existsSync(`public/audio/${id}.ogg`), id);
  assert.equal(soundsFor("apartment").includes("crop-water"), false);
});

test("only the adult tier preloads the Green Haze sound files, wherever the pouch can be used", () => {
  assert.deepEqual(soundsFor("apartment", "teen"), [
    ...footstepsFor("apartment"),
    ...ROOM_DOOR_SOUND_IDS,
    ...APARTMENT_SOUND_IDS,
    "pet-dog",
    "pet-cat-meow",
    "pet-cat-purr",
  ]);
  assert.deepEqual(soundsFor("apartment", "adult"), [
    ...footstepsFor("apartment"),
    ...ROOM_DOOR_SOUND_IDS,
    "strain-purchase",
    "strain-discovery",
    "strain-gift",
    "strain-light",
    "strain-puff",
    "strain-wrapper",
    ...APARTMENT_SOUND_IDS,
    "pet-dog",
    "pet-cat-meow",
    "pet-cat-purr",
    "farm-plant",
    "farm-water",
    "farm-harvest",
  ]);
  assert.ok(soundsFor("city", "adult").includes("footstep-wood"));
  for (const id of soundsFor("apartment", "adult"))
    assert.ok(
      existsSync(new URL(`../../public/audio/${id}.ogg`, import.meta.url)),
      id,
    );
});

test("new original sound downloads are preferred over their Ogg fallbacks", () => {
  assert.deepEqual(soundFileFormats("strain-purchase"), ["mp3", "ogg"]);
  assert.deepEqual(soundFileFormats("strain-discovery"), ["wav", "ogg"]);
  assert.deepEqual(soundFileFormats("strain-gift"), ["wav", "ogg"]);
  assert.deepEqual(soundFileFormats("strain-light"), ["wav", "ogg"]);
  assert.deepEqual(soundFileFormats("strain-puff"), ["wav", "ogg"]);
  assert.deepEqual(soundFileFormats("strain-wrapper"), ["wav", "ogg"]);
  assert.deepEqual(soundFileFormats("room-door-open"), ["ogg", "mp3"]);
  for (const id of soundsFor("apartment", "adult")) {
    const [preferred] = soundFileFormats(id);
    assert.ok(
      existsSync(
        new URL(`../../public/audio/${id}.${preferred}`, import.meta.url),
      ),
      id,
    );
  }
});

test("hospital treatment preloads only for hospital visits", () => {
  assert.ok(soundsFor("hospital").includes("hospital-treatment"));
  assert.ok(!soundsFor("city").includes("hospital-treatment"));
});

test("gym and boxing-gym use gym ambience and gym preloads its routine cues", () => {
  assert.deepEqual(ambienceFor("gym", "downtown", 12), { gym: 0.22 });
  assert.deepEqual(ambienceFor("boxing-gym", "downtown", 12), { gym: 0.22 });
  assert.ok(existsSync("public/audio/gym.ogg"), "gym.ogg");
  const sounds = soundsFor("gym");
  for (const id of ["gym-mat-land", "gym-stumble", "fight-cheer"] as const) {
    assert.ok(sounds.includes(id), id);
    assert.ok(existsSync(`public/audio/${id}.ogg`), id);
  }
});

test("open-water preloads shoreline entry, swim bubbles, and sand/puddle footsteps", () => {
  const sounds = soundsFor("open-water");
  for (const id of [
    "footstep-sand",
    "footstep-sand-alt",
    "footstep-puddle",
    "footstep-puddle-alt",
    "splash",
    "waterpark-splash",
    "shoreline-entry",
    "shoreline-bubbles",
  ] as const) {
    assert.ok(sounds.includes(id), id);
    assert.ok(existsSync(`public/audio/${id}.ogg`), `${id}.ogg`);
  }
});

test("city preloads fuel pump cues and checkout receipt sound", () => {
  const city = soundsFor("city");
  assert.ok(city.includes("fuel-pump-start"));
  assert.ok(city.includes("fuel-pump-stop"));
  assert.ok(city.includes("shop-checkout"));
});

test("recorded venue music is distinct and yields to an override", () => {
  const venues = [
    "apartment",
    "aquarium",
    "boba-matcha",
    "bookshop",
    "boardwalk-arcade",
    "espresso-lab",
    "galleria",
    "haunted-house",
    "hospital",
    "hotel-rooftop",
    "museum",
    "ramen-shop",
    "speedway",
    "thrift-temple",
  ] as const;
  for (const room of venues) {
    const track = `music-${room}` as const;
    const levels = ambienceFor(room, "downtown", 12);
    assert.deepEqual(
      Object.keys(levels).filter((id) => id.startsWith("music-")),
      [track],
    );
    assert.equal(hasMusicBed(levels, new Set()), true);
    assert.equal(hasMusicBed(levels, new Set([track])), false);
    const overridden = ambienceFor(room, "downtown", 12, false, false, true);
    assert.equal(hasMusicBed(overridden, new Set()), false);
    const { [track]: music, ...physicalSounds } = levels;
    assert.equal(music, 0.2);
    assert.deepEqual(overridden, physicalSounds);
    assert.ok(existsSync(`public/audio/music-${room}.ogg`));
    assert.ok(existsSync(`public/audio/music-${room}.mp3`));
  }
});

test("vending cues preload in rooms with vending machines", () => {
  for (const room of [
    "city",
    "market",
    "arcade-bar",
    "boardwalk-arcade",
  ] as const) {
    const sounds = soundsFor(room);
    for (const id of [
      "vending-button",
      "vending-payment",
      "vending-dispense",
      "vending-error",
    ] as const) {
      assert.ok(sounds.includes(id), `${room} missing ${id}`);
    }
  }
  assert.ok(!soundsFor("hospital").includes("vending-dispense"));
});
