// Secret chains: physical inspections, normal city routes, rewards and safe saves.
import test from "node:test";
import assert from "node:assert/strict";
import {
  SECRET_CHAINS,
  canInspectSecret,
  cleanSecretJournal,
  inspectSecret,
  inspectSecretSave,
  mergeSecretJournals,
  visibleSecretChains,
} from "./secretChains.ts";
import { ROOMS } from "../rooms.ts";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  adoptStoredSave,
} from "../save.ts";
import { areaOf, isBlocked } from "../area.ts";
import { pointInPolygon } from "../core/walk.ts";
import { VENUE_PLACES } from "../city/places.ts";
import { WALK_INS, cityPoint, walkInAt } from "../city/buildings/walkIns.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import {
  earnedHobbyMilestones,
  mergeHobbyRecords,
} from "../progression/hobbyMilestones.ts";

const stops = SECRET_CHAINS.lantern.stops;
const [first, second, , last] = stops;

test("every clue has a reachable point and a normal city route", () => {
  const cityArea = areaOf(ROOMS.city);
  for (const stop of stops) {
    const room = ROOMS[stop.venue];
    assert.ok(stop.clue.length > 20 && stop.evidence.length > 0);
    assert.ok(pointInPolygon(room.walkable, stop.at), stop.venue);
    assert.equal(isBlocked(areaOf(room), stop.at), false, stop.venue);
    const venue = VENUE_PLACES.find((p) => p.room === stop.venue);
    assert.ok(venue, stop.venue);
    assert.equal(isBlocked(cityArea, venue.spawn.position), false, stop.venue);
    const walkIn = WALK_INS.find((w) => w.venue === stop.venue);
    if (walkIn) {
      const point = cityPoint(walkIn.floor, stop.at);
      assert.equal(walkInAt(...point)?.venue, stop.venue);
      assert.equal(isBlocked(cityArea, point), false, stop.venue);
    } else {
      assert.ok(
        ROOMS.city.portals.some((p) => p.target === stop.venue),
        stop.venue,
      );
    }
  }
});

test("stops only count in order and within physical reach", () => {
  const start = { steps: { lantern: 0 }, keepsakes: [] };
  assert.equal(inspectSecret(start, "lantern", second.venue, second.at), start);
  assert.equal(inspectSecret(start, "lantern", first.venue, [0, 0]), start);
  assert.equal(
    canInspectSecret(start, "lantern", first.venue, [NaN, 0]),
    false,
  );
  assert.equal(
    canInspectSecret(start, "lantern", first.venue, [
      first.at[0] + 1.99,
      first.at[1],
    ]),
    true,
  );
  const next = inspectSecret(start, "lantern", first.venue, first.at);
  assert.equal(next.steps.lantern, 1);
  assert.equal(inspectSecret(next, "lantern", first.venue, first.at), next);
});

test("finishing earns one keepsake and one shared hobby milestone", () => {
  const fresh = createDefaultSave("Mango");
  let save = fresh;
  for (const stop of stops)
    save = inspectSecretSave(save, "lantern", stop.venue, stop.at);
  assert.deepEqual(save.secretChains?.keepsakes, [
    SECRET_CHAINS.lantern.reward,
  ]);
  assert.deepEqual(earnedHobbyMilestones(save), [
    { id: "secret:lantern", xp: 50, ladder: "fame" },
  ]);
  // Online account settlement pays this same known claim via the server.
  const account = { ...save, hobbyCoins: 0 };
  assert.equal(payHobbyMilestones(account), account);
  const paid = payHobbyMilestones(save);
  assert.equal(paid.progression.xp.fame, 50);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.equal(inspectSecretSave(paid, "lantern", last.venue, last.at), paid);
  assert.equal(inspectSecretSave(fresh, "lantern", last.venue, last.at), fresh);
});

test("journal survives reload, derives keepsake and rejects malformed counts", () => {
  const journal = { steps: { lantern: 2 }, keepsakes: [] };
  const back = loadSave(
    serializeSave({ ...createDefaultSave("Mango"), secretChains: journal }),
    "Mango",
  );
  assert.deepEqual(back.secretChains, journal);
  for (const count of [99, -1, "1", 1.5, null])
    assert.deepEqual(
      cleanSecretJournal({ steps: { lantern: count }, keepsakes: ["x"] }),
      { steps: { lantern: 0 }, keepsakes: [] },
    );
  assert.deepEqual(cleanSecretJournal({ steps: [] }), {
    steps: { lantern: 0 },
    keepsakes: [],
  });
  assert.deepEqual(
    cleanSecretJournal({ steps: { lantern: stops.length }, keepsakes: [] }),
    {
      steps: { lantern: stops.length },
      keepsakes: [SECRET_CHAINS.lantern.reward],
    },
  );
  assert.equal(cleanSecretJournal(7), undefined);
});

test("concurrent tabs and account merges retain the furthest completed step", () => {
  const fresh = createDefaultSave("Mango");
  const part = inspectSecretSave(fresh, "lantern", first.venue, first.at);
  let complete = part;
  for (const stop of stops.slice(1))
    complete = inspectSecretSave(complete, "lantern", stop.venue, stop.at);
  assert.equal(mergeSecretJournals(undefined, undefined), undefined);
  assert.equal(
    mergeSecretJournals(undefined, complete.secretChains),
    complete.secretChains,
  );
  assert.equal(
    mergeSecretJournals(complete.secretChains),
    complete.secretChains,
  );
  assert.equal(
    mergeSecretJournals(complete.secretChains, part.secretChains),
    complete.secretChains,
  );
  assert.deepEqual(
    mergeHobbyRecords(part, complete).secretChains,
    complete.secretChains,
  );
  assert.deepEqual(
    mergeHobbyRecords(complete, part).secretChains,
    complete.secretChains,
  );
  const merged = adoptStoredSave(complete, serializeSave(part), "Mango");
  assert.deepEqual(merged?.secretChains, complete.secretChains);
  assert.equal(merged?.progression.xp.fame, 50);
  assert.equal(payHobbyMilestones(merged ?? fresh).progression.xp.fame, 50);
});

test("the journal appears at discovery, follows progress and archives the keepsake", () => {
  assert.deepEqual(visibleSecretChains("museum"), ["lantern"]);
  assert.deepEqual(visibleSecretChains("marina"), []);
  assert.deepEqual(
    visibleSecretChains("city", { steps: { lantern: 1 }, keepsakes: [] }),
    ["lantern"],
  );
  const finished = {
    steps: { lantern: stops.length },
    keepsakes: [SECRET_CHAINS.lantern.reward],
  };
  assert.deepEqual(visibleSecretChains("museum", finished), ["lantern"]);
  assert.deepEqual(visibleSecretChains("aquarium", finished), ["lantern"]);
  assert.deepEqual(visibleSecretChains("city", finished), []);
});
