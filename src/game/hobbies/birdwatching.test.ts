// Birdwatching uses the same spatial framing as safari, plus recurring conditions
// and a bounded private journal whose first discovery pays guests once.
import assert from "node:assert/strict";
import { rewardBirdDiscoveries } from "./birdRewards.ts";
import { test } from "node:test";
import {
  BIRDS,
  birdAvailable,
  birdFrame,
  captureBird,
  cleanBirdJournal,
  mergeBirdJournals,
  type BirdContext,
} from "./birdwatching.ts";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  adoptStoredSave,
} from "../save.ts";
import { mergePlayerCloudSave } from "../../net/client/saveSync.ts";
import { freshProgression } from "../progression/progression.ts";

const robin = BIRDS[0];
const context: BirdContext = {
  site: robin.site,
  from: [robin.at[0], robin.at[1] - 4],
  yaw: 0,
  hour: 9,
  rain: 0,
};

test("eight birds have recurring windows, distinctive forms and outdoor clues", () => {
  assert.equal(BIRDS.length, 8);
  assert.equal(new Set(BIRDS.map((b) => b.id)).size, 8);
  for (const bird of BIRDS) {
    const rain = bird.weather === "wet" ? 0.5 : 0;
    assert.ok(birdAvailable(bird, bird.hours[0], rain));
    assert.equal(birdAvailable(bird, bird.hours[1] % 24, rain), false);
    assert.ok(bird.clue.length > 10);
  }
  const owl = BIRDS.find((b) => b.id === "owl");
  assert.ok(owl);
  assert.ok(birdAvailable(owl, 1, 0));
  assert.equal(birdAvailable(owl, 12, 0), false);
  assert.equal(birdAvailable(robin, 9, 1), false);
  const heron = BIRDS.find((b) => b.id === "heron");
  assert.ok(heron);
  assert.equal(birdAvailable(heron, heron.hours[0], 0), false);
});

test("field framing checks site, weather, time, range, distance and angle", () => {
  assert.ok((birdFrame(robin, context) ?? 0) > 0);
  for (const bad of [
    { ...context, site: "forest" as const },
    { ...context, hour: 23 },
    { ...context, rain: 1 },
    { ...context, from: robin.at },
    { ...context, from: [0, 0] as const },
    { ...context, yaw: Math.PI },
    { ...context, yaw: NaN },
    { ...context, hour: 24 },
    { ...context, rain: -1 },
    { ...context, rain: NaN },
    { ...context, rain: 2 },
    { ...context, hour: NaN },
    { ...context, hour: -1 },
    { ...context, from: [NaN, 0] as const },
  ])
    assert.equal(birdFrame(robin, bad), null);
});

test("repeat photographs keep the best valid evidence and never create another species", () => {
  const first = captureBird([], context);
  assert.equal(first.bird?.id, robin.id);
  assert.equal(first.journal.length, 1);
  const repeated = captureBird(first.journal, context);
  assert.equal(repeated.journal, first.journal);
  const closer = captureBird(first.journal, {
    ...context,
    from: [robin.at[0], robin.at[1] - 2],
  });
  assert.notEqual(closer.journal, first.journal);
  assert.equal(closer.journal.length, 1);
  const missed = captureBird(closer.journal, { ...context, yaw: Math.PI });
  assert.equal(missed.journal, closer.journal);
  assert.equal(missed.bird, null);
  assert.equal(
    mergeBirdJournals(closer.journal, first.journal),
    closer.journal,
  );
  assert.deepEqual(
    mergeBirdJournals(first.journal, closer.journal),
    closer.journal,
  );
});

test("untrusted evidence must identify a real framed bird with finite fields", () => {
  const valid = captureBird([], context).journal[0];
  assert.ok(valid);
  assert.deepEqual(cleanBirdJournal([valid, valid]), [valid]);
  for (const bad of [
    null,
    { id: "unknown" },
    { ...valid, id: "unknown" },
    { ...valid, from: [0, 0] },
    { ...valid, yaw: Infinity },
    { ...valid, hour: 99 },
    { ...valid, rain: "0" },
    { ...valid, site: "zoo" },
    { ...valid, from: [1] },
    { ...valid, from: null },
    { ...valid, from: ["1", 2] },
    { ...valid, from: [1, "2"] },
    { ...valid, yaw: "0" },
    { ...valid, hour: "9" },
  ])
    assert.deepEqual(cleanBirdJournal([bad]), []);
  assert.deepEqual(cleanBirdJournal({}), []);
});

test("only new local guest discoveries pay Fame, no account or repeat payout", () => {
  const journal = captureBird([], context).journal;
  const save = {
    progression: freshProgression(),
    coins: 0,
    birdJournal: journal,
  };
  assert.equal(rewardBirdDiscoveries(save, [], false), save);
  const legacy = { progression: freshProgression(), coins: 0 };
  assert.equal(rewardBirdDiscoveries(legacy, [], true), legacy);
  assert.equal(rewardBirdDiscoveries(save, journal, true), save);
  assert.equal(rewardBirdDiscoveries(save, [], true).progression.xp.fame, 15);
  assert.equal(
    rewardBirdDiscoveries(rewardBirdDiscoveries(save, [], true), journal, true)
      .progression.xp.fame,
    15,
  );
});

test("legacy saves and separate tabs retain validated bird records without duplicate reward", () => {
  const base = createDefaultSave("Field observer");
  assert.equal(base.birdJournal, undefined);
  const first = captureBird([], context).journal;
  const mallard = BIRDS[1];
  const second = captureBird([], {
    site: mallard.site,
    from: [mallard.at[0], mallard.at[1] - 2],
    yaw: 0,
    hour: 10,
    rain: 0,
  }).journal;
  const local = rewardBirdDiscoveries(
    { ...base, birdJournal: first },
    [],
    true,
  );
  const remote = rewardBirdDiscoveries(
    { ...base, birdJournal: second },
    [],
    true,
  );
  assert.deepEqual(
    loadSave(serializeSave(local), base.name).birdJournal,
    first,
  );
  const merged = adoptStoredSave(local, serializeSave(remote), base.name, true);
  assert.ok(merged);
  assert.equal(merged.birdJournal?.length, 2);
  assert.equal(merged.progression.xp.fame, 30);
  assert.equal(
    adoptStoredSave(local, serializeSave(merged), base.name, true)?.progression
      .xp.fame,
    30,
  );
  const cloud = mergePlayerCloudSave(base, local, remote);
  assert.equal(cloud.save.birdJournal?.length, 2);
  assert.equal(cloud.dirty, true);
  assert.equal(
    mergePlayerCloudSave(base, local, createDefaultSave("Other observer")).save
      .birdJournal,
    undefined,
  );
});
