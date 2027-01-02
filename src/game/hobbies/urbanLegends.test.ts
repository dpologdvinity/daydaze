// Urban rumors use recurring shared time/weather windows, physical reach and
// permanent evidence records; a missed sighting never consumes an attempt.
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import {
  withLegends,
  inspectSecretSave,
  SECRET_CHAINS,
} from "./secretChains.ts";
import { payHobbyMilestones } from "../progression/hobbyRewards.ts";
import {
  earnedHobbyMilestones,
  mergeHobbyRecords,
} from "../progression/hobbyMilestones.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LEGENDS,
  LEGEND_IDS,
  activeLegend,
  inspectLegend,
  legendPoint,
  nearbyLegend,
  cleanLegendJournal,
  mergeLegends,
  setQuietLegends,
} from "./urbanLegends.ts";
import { areaOf, isBlocked } from "../area.ts";
import { ROOMS } from "../rooms.ts";
import { VENUE_PLACES } from "../city/places.ts";
import { walkInVenueAt } from "../city/buildings/walkIns.ts";

test("each mystery has two accessible ordinary street stops", () => {
  for (const id of LEGEND_IDS) {
    const legend = LEGENDS[id];
    assert.ok(VENUE_PLACES.some((p) => p.room === legend.landmark));
    for (const point of [legend.rumor, legend.evidence]) {
      assert.equal(isBlocked(areaOf(ROOMS.city), point), false);
      assert.equal(walkInVenueAt(point[0], point[1]), null);
    }
    assert.ok(
      Math.hypot(
        legend.rumor[0] - legend.evidence[0],
        legend.rumor[1] - legend.evidence[1],
      ) > 4,
    );
  }
});
test("nightly windows recur, with an additional rainy evening street event", () => {
  for (const [id, hour, rain, active] of [
    ["ghost", 21, 0, true],
    ["ghost", 0.9, 0, true],
    ["ghost", 1, 0, false],
    ["ghost", 20.99, 0, false],
    ["signal", 19, 0, true],
    ["signal", 21, 0, false],
    ["signal", 18.9, 1, false],
    ["lights", 0, 0, true],
    ["lights", 2, 0, false],
    ["lights", 18, 0.35, true],
    ["lights", 18, 0.34, false],
    ["lights", 17.99, 1, false],
  ] as const)
    assert.equal(activeLegend(id, { hour, rain }), active);
  for (const hour of [-1, 24, NaN])
    assert.equal(activeLegend("ghost", { hour, rain: 0 }), false);
  for (const rain of [-1, 2, NaN])
    assert.equal(activeLegend("lights", { hour: 21, rain }), false);
});
test("rumor precedes evidence, false leads and duplicate inspections never consume progress", () => {
  const { rumor, evidence } = LEGENDS.ghost;
  const now = { hour: 22, rain: 0 };
  assert.equal(inspectLegend(undefined, "ghost", evidence, now), undefined);
  assert.equal(nearbyLegend(undefined, rumor, 2), "ghost");
  assert.equal(nearbyLegend(undefined, [0, 0], 2), null);
  const heard = inspectLegend(undefined, "ghost", rumor, now);
  assert.ok(heard);
  assert.equal(heard.steps.ghost, 1);
  assert.deepEqual(legendPoint(heard, "ghost"), evidence);
  assert.equal(inspectLegend(heard, "ghost", rumor, now), heard);
  assert.equal(
    inspectLegend(heard, "ghost", evidence, { hour: 12, rain: 0 }),
    heard,
  );
  const completed = inspectLegend(heard, "ghost", evidence, now);
  assert.ok(completed);
  assert.equal(completed.steps.ghost, 2);
  assert.equal(inspectLegend(completed, "ghost", evidence, now), completed);
  assert.equal(nearbyLegend(completed, evidence, 2), "ghost");
  assert.deepEqual(legendPoint(undefined, "ghost"), rumor);
});
test("legacy and malformed journals clean, merge evidence monotonically and preserve a local calm preference", () => {
  assert.equal(cleanLegendJournal(null), undefined);
  assert.deepEqual(
    cleanLegendJournal({
      steps: { ghost: 1, signal: 2, lights: 3, unknown: 2 },
      quiet: true,
    }),
    { steps: { ghost: 1, signal: 2 }, quiet: true },
  );
  assert.deepEqual(cleanLegendJournal({ steps: [], quiet: "true" }), {
    steps: {},
    quiet: false,
  });
  const base = setQuietLegends(undefined, true);
  assert.equal(setQuietLegends(base, true), base);
  assert.equal(setQuietLegends(undefined, false), undefined);
  const other = cleanLegendJournal({
    steps: { ghost: 2, signal: 1 },
    quiet: false,
  });
  assert.ok(other);
  const merged = mergeLegends(base, other);
  assert.deepEqual(merged, {
    steps: { ghost: 2, signal: 1 },
    quiet: true,
    quietVersion: 1,
  });
  assert.equal(mergeLegends(merged, other), merged);
  assert.equal(mergeLegends(undefined, other), other);
  assert.equal(mergeLegends(other, undefined), other);
  const enabled = setQuietLegends(merged, false);
  assert.equal(enabled?.quiet, false);
  assert.equal(mergeLegends(merged, enabled)?.quiet, false);
  assert.equal(mergeLegends(enabled, merged), enabled);
  const equal = { ...other, quietVersion: 1 };
  assert.equal(mergeLegends(equal, merged)?.quiet, true);
  assert.equal(mergeLegends(merged, equal), merged);
  assert.deepEqual(
    cleanLegendJournal({ steps: {}, quiet: true, quietVersion: 2 }),
    { steps: {}, quiet: true, quietVersion: 2 },
  );
  for (const quietVersion of [-1, 1.2, "3", Infinity])
    assert.deepEqual(cleanLegendJournal({ quietVersion }), {
      steps: {},
      quiet: false,
    });
});

test("all three evidence milestones survive reload, pay once, and merge with the Lantern Loop", () => {
  const fresh = createDefaultSave("Mango");
  let save = fresh;
  for (const id of LEGEND_IDS) {
    const time = {
      hour: id === "signal" ? 20 : id === "lights" ? 0 : 22,
      rain: 0,
    };
    save = withLegends(
      save,
      inspectLegend(save.secretChains?.legends, id, LEGENDS[id].rumor, time),
    );
    save = withLegends(
      save,
      inspectLegend(save.secretChains?.legends, id, LEGENDS[id].evidence, time),
    );
  }
  assert.equal(save.secretChains?.steps.lantern, 0);
  assert.equal(withLegends(save, undefined), save);
  assert.equal(withLegends(save, save.secretChains?.legends), save);
  assert.deepEqual(
    earnedHobbyMilestones(save),
    LEGEND_IDS.map((id) => ({ id: `legend:${id}`, xp: 40, ladder: "fame" })),
  );
  const paid = payHobbyMilestones(save);
  assert.equal(paid.progression.xp.fame, 120);
  assert.equal(payHobbyMilestones(paid), paid);
  const account = { ...save, hobbyCoins: 0 };
  assert.equal(payHobbyMilestones(account), account);
  const loaded = loadSave(serializeSave(paid), "Mango");
  assert.deepEqual(loaded.secretChains, paid.secretChains);
  assert.deepEqual(
    loaded.progression.hobbies,
    LEGEND_IDS.map((id) => `legend:${id}`),
  );
  const lantern = inspectSecretSave(
    fresh,
    "lantern",
    "museum",
    SECRET_CHAINS.lantern.stops[0].at,
  );
  const calm = withLegends(
    paid,
    setQuietLegends(paid.secretChains?.legends, true),
  );
  const afterCloud = mergeHobbyRecords(paid, calm);
  assert.equal(afterCloud.secretChains?.legends?.quiet, true);
  assert.equal(
    mergeHobbyRecords(afterCloud, paid).secretChains?.legends?.quiet,
    true,
  );
  const merged = mergeHobbyRecords(lantern, paid);
  assert.equal(merged.secretChains?.steps.lantern, 1);
  assert.deepEqual(merged.secretChains?.legends, paid.secretChains?.legends);
  assert.equal(
    mergeHobbyRecords(merged, lantern).secretChains,
    merged.secretChains,
  );
});
