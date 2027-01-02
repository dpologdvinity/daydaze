// Telescope aiming, recurring city-date windows, calibrated discoveries and
// durable photo evidence (no image data in player saves).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CELESTIAL_TARGETS,
  EMPTY_CELESTIAL,
  availableCelestial,
  aimFor,
  aimQuality,
  cleanCelestialJournal,
  mergeCelestialJournals,
  moonPhase,
  recordCelestial,
  constellationComplete,
  type CelestialMoment,
} from "./celestial.ts";

const evening: CelestialMoment = {
  hour: 22,
  rain: 0,
  day: 3,
  month: 1,
  cycle: 20_820,
};
test("original and additional targets recur through daylight, weather and season rollover", () => {
  assert.ok(availableCelestial(evening).includes("orion"));
  assert.ok(availableCelestial(evening).includes("venus"));
  assert.ok(availableCelestial(evening).includes("meteor"));
  assert.ok(
    availableCelestial({ ...evening, hour: 1, month: 7 }).includes("jupiter"),
  );
  assert.ok(availableCelestial({ ...evening, hour: 1 }).includes("lyra"));
  assert.ok(!availableCelestial({ ...evening, hour: 1 }).includes("orion"));
  assert.deepEqual(availableCelestial({ ...evening, rain: 0.4 }), []);
  assert.deepEqual(availableCelestial({ ...evening, hour: 12 }), []);
  for (const { id } of CELESTIAL_TARGETS) {
    assert.ok(
      Array.from({ length: 12 }, (_, i) =>
        [1, 22].some((hour) =>
          availableCelestial({
            ...evening,
            hour,
            day: i + 1,
            cycle: evening.cycle + i,
          }).includes(id),
        ),
      ).some(Boolean),
      id,
    );
  }
  assert.notDeepEqual(
    aimFor("orion", evening),
    aimFor("orion", { ...evening, month: 2, cycle: evening.cycle + 31 }),
  );
  assert.equal(moonPhase(0), "new");
  assert.equal(moonPhase(7), "first-quarter");
  assert.equal(moonPhase(14), "full");
  assert.equal(moonPhase(21), "last-quarter");
  assert.equal(moonPhase(28), "new");
});
test("observe and photograph only focused visible objects, with tighter zoom", () => {
  const center = aimFor("orion", evening);
  assert.equal(aimQuality(center, "orion", evening, "wide"), 100);
  assert.equal(
    aimQuality({ azimuth: -1, elevation: 50 }, "orion", evening, "wide"),
    0,
  );
  assert.equal(
    recordCelestial(
      EMPTY_CELESTIAL,
      "orion",
      { azimuth: 0, elevation: 0 },
      evening,
      "wide",
      false,
    ),
    EMPTY_CELESTIAL,
  );
  assert.equal(
    recordCelestial(
      EMPTY_CELESTIAL,
      "orion",
      center,
      { ...evening, rain: 1 },
      "wide",
      false,
    ),
    EMPTY_CELESTIAL,
  );
  const first = recordCelestial(
    EMPTY_CELESTIAL,
    "orion",
    center,
    evening,
    "wide",
    false,
  );
  assert.deepEqual(first.observed, ["orion"]);
  assert.equal(
    recordCelestial(first, "orion", center, evening, "wide", false),
    first,
  );
  const photographed = recordCelestial(
    first,
    "orion",
    center,
    evening,
    "wide",
    true,
  );
  assert.deepEqual(photographed.photos, ["orion"]);
  assert.equal(
    recordCelestial(photographed, "orion", center, evening, "wide", true),
    photographed,
  );
  const moon = recordCelestial(
    photographed,
    "moon",
    aimFor("moon", evening),
    evening,
    "wide",
    true,
  );
  assert.deepEqual(moon.phases, [moonPhase(evening.cycle)]);
  const shifted = { ...center, azimuth: center.azimuth + 5 };
  assert.ok(
    aimQuality(shifted, "orion", evening, "wide") >
      aimQuality(shifted, "orion", evening, "zoom"),
  );
});
test("untrusted collections and monotonic local/cloud merge remain bounded", () => {
  assert.equal(cleanCelestialJournal(null), undefined);
  const current = cleanCelestialJournal({
    observed: ["orion", "bad", "orion"],
    photos: ["orion", "moon"],
    phases: ["new", "bad"],
    lens: "zoom",
  });
  assert.deepEqual(current, {
    observed: ["orion"],
    photos: ["orion"],
    phases: [],
    lens: "zoom",
  });
  assert.deepEqual(
    cleanCelestialJournal({
      observed: ["moon"],
      phases: ["new", "bad", "new"],
      photos: [],
      lens: "bad",
    }),
    { observed: ["moon"], photos: [], phases: ["new"], lens: "wide" },
  );
  const full = {
    ...EMPTY_CELESTIAL,
    observed: [
      "orion",
      "cassiopeia",
      "taurus",
      "lyra",
      "cygnus",
      "ursa",
    ] as const,
  };
  assert.ok(constellationComplete(full));
  assert.equal(constellationComplete(EMPTY_CELESTIAL), false);
  assert.equal(mergeCelestialJournals(undefined, current), current);
  assert.equal(mergeCelestialJournals(current, undefined), current);
  assert.equal(mergeCelestialJournals(current, current), current);
  assert.ok(mergeCelestialJournals(current, full)?.observed.includes("lyra"));
});

test("journal records survive save validation, cloud/profile merge and one-time rewards", async () => {
  const { createDefaultSave, serializeSave, loadSave, adoptStoredSave } =
    await import("../save.ts");
  const { payHobbyMilestones } = await import("../progression/hobbyRewards.ts");
  const { mergePlayerCloudSave } = await import("../../net/client/saveSync.ts");
  const base = createDefaultSave("Observer");
  const celestial = {
    ...EMPTY_CELESTIAL,
    observed: [
      "orion",
      "cassiopeia",
      "taurus",
      "lyra",
      "cygnus",
      "ursa",
    ] as const,
    photos: ["orion", "cassiopeia", "taurus"] as const,
    lens: "zoom" as const,
  };
  const current = { ...base, celestial };
  const loaded = loadSave(serializeSave(current), "Observer");
  assert.deepEqual(loaded.celestial, celestial);
  const paid = payHobbyMilestones(loaded);
  assert.equal(paid.progression.xp.fame, 70);
  assert.deepEqual(paid.progression.hobbies, [
    "celestial:constellations",
    "celestial:photos",
  ]);
  assert.equal(payHobbyMilestones(paid), paid);
  assert.equal(
    adoptStoredSave(current, serializeSave(base), "Observer")?.celestial
      ?.observed.length,
    6,
  );
  const merged = mergePlayerCloudSave(base, current, {
    ...base,
    celestial: { ...EMPTY_CELESTIAL, observed: ["moon"] },
  });
  assert.ok(merged.save.celestial?.observed.includes("moon"));
  assert.equal(merged.save.celestial?.lens, "zoom");
  assert.equal(merged.dirty, true);
  const other = createDefaultSave("Other");
  assert.equal(
    mergePlayerCloudSave(base, current, other).save.celestial,
    undefined,
  );
  assert.equal(loadSave(serializeSave(base), "Observer").celestial, undefined);
});

test("malformed dates and legacy optional fields fail closed", () => {
  assert.deepEqual(availableCelestial({ ...evening, cycle: NaN }), []);
  assert.deepEqual(availableCelestial({ ...evening, month: 13 }), []);
  assert.deepEqual(availableCelestial({ ...evening, day: 0 }), []);
  assert.equal(moonPhase(NaN), "new");
  assert.equal(moonPhase(-1), "last-quarter");
  assert.deepEqual(cleanCelestialJournal({}), EMPTY_CELESTIAL);
  assert.equal(cleanCelestialJournal([]), undefined);
  assert.equal(
    recordCelestial(
      EMPTY_CELESTIAL,
      "moon",
      aimFor("moon", evening),
      { ...evening, cycle: NaN },
      "wide",
      true,
    ),
    EMPTY_CELESTIAL,
  );
});
