// Colds, stage by stage: every severity (mild, severe, flu) through the
// formulas that branch on it: exposure, sneezing, energy drain, care items,
// NPC reactions and the visual tells. Complements cold.test.ts.
import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_COLD,
  FLU_MS,
  MILD_COLD_MS,
  SEVERE_COLD_MS,
  type ColdSave,
  type ColdSeverity,
  coldHeavyLid,
  coldLabel,
  coldPaceMultiplier,
  coldRedEyes,
  coldRoll,
  coldStage,
  coldSway,
  coughBlockedByDrop,
  coughSuppressChance,
  drinkForCold,
  exposeToCold,
  feverLevel,
  markSneezed,
  npcAngerReaction,
  npcColdRateMultiplier,
  npcColdSeverity,
  npcHasCold,
  npcWearsMask,
  pickSneezeLine,
  shouldDoubleCough,
  shouldReboundAfterMedicine,
  shouldShiver,
  shouldSneeze,
  shouldStumble,
  startColdNow,
  stepCold,
  surfaceExposureChance,
  takeMedicine,
  takeCoughDrop,
  SNEEZE_ANNOYED_LINES,
  SNEEZE_HIT_LINES,
  FLU_SHARE_OF_SICK,
  SEVERE_COLD_CHANCE,
} from "./cold.ts";
import { must } from "../core/typed.ts";

const NOW = 1_000_000;
const SEVERITIES: readonly ColdSeverity[] = ["mild", "severe", "flu"];
const sick = (s: ColdSeverity): ColdSave => startColdNow(DEFAULT_COLD, NOW, s);

test("coldRoll is a uniform roll in [0, 1)", () => {
  for (let i = 0; i < 20; i++) {
    const r = coldRoll();
    assert.ok(r >= 0 && r < 1);
  }
});

test("npcColdRateMultiplier: cold nights, sunny afternoons and rain", () => {
  assert.equal(npcColdRateMultiplier(23), 1.25);
  assert.equal(npcColdRateMultiplier(3), 1.25);
  assert.equal(npcColdRateMultiplier(14), 0.85);
  assert.equal(npcColdRateMultiplier(9), 1);
  assert.equal(npcColdRateMultiplier(-1), 1.25, "hours wrap");
  assert.equal(npcColdRateMultiplier(9, true), 1.3);
});

test("NPC colds are deterministic, and severity follows the hash bands", () => {
  assert.equal(npcHasCold("a", 1, 100), npcHasCold("a", 1, 100));
  assert.equal(npcHasCold("a", 1, 0), false);
  const seen = new Set<ColdSeverity>();
  for (let i = 0; i < 400; i++) seen.add(npcColdSeverity(`n${i}`, i));
  assert.deepEqual([...seen].sort(), ["flu", "mild", "severe"]);
  assert.ok(FLU_SHARE_OF_SICK + SEVERE_COLD_CHANCE < 1);
  let masked = 0;
  for (let i = 0; i < 400; i++) if (npcWearsMask(`n${i}`, 0)) masked++;
  assert.ok(masked > 20 && masked < 150, `${masked}`);
});

test("exposure from a healthy start sets the duration by source severity", () => {
  const dur = { mild: MILD_COLD_MS, severe: SEVERE_COLD_MS, flu: FLU_MS };
  for (const s of SEVERITIES) {
    const c = exposeToCold(DEFAULT_COLD, NOW, 0, s);
    assert.equal(c.severity, s);
    assert.equal(must(c.endsAt) - must(c.symptomsAt), dur[s]);
    assert.equal(coldStage(c, NOW), "incubating");
  }
});

test("repeat exposure escalates severity and speeds incubation", () => {
  const first = exposeToCold(DEFAULT_COLD, NOW, 1, "mild");
  const second = exposeToCold(first, NOW + 1000, 1, "mild");
  assert.equal(second.exposures, 2);
  assert.equal(second.severity, "severe", "two exposures make it severe");
  assert.ok(must(second.symptomsAt) < must(first.symptomsAt));
  assert.ok(must(second.endsAt) >= must(first.endsAt));
  const flu = exposeToCold(first, NOW + 1000, 1, "flu");
  assert.equal(flu.severity, "flu");
  assert.equal(exposeToCold(sick("flu"), NOW, 0, "mild").severity, "flu");
  assert.equal(exposeToCold(sick("severe"), NOW, 0, "mild").severity, "severe");
  // already sick: symptoms start is untouched
  const s = sick("mild");
  assert.equal(exposeToCold(s, NOW + 5, 0, "mild").symptomsAt, s.symptomsAt);
  // masked and freshly-recovered players are not exposed
  const masked = { ...DEFAULT_COLD, masked: true };
  assert.equal(exposeToCold(masked, NOW), masked);
  const immune = { ...DEFAULT_COLD, immuneUntil: NOW + 10 };
  assert.equal(exposeToCold(immune, NOW), immune);
});

test("sicker stages sneeze sooner, slow you more and run hotter", () => {
  const paces = SEVERITIES.map((s) => coldPaceMultiplier(sick(s), NOW + 1));
  assert.ok(paces[0] > paces[1] && paces[1] > paces[2]);
  const fevers = SEVERITIES.map((s) => feverLevel(sick(s), NOW + 1));
  assert.ok(fevers[0] < fevers[1] && fevers[1] < fevers[2]);
  // far past the interval a sneeze is certain; just after the last, never
  for (const s of SEVERITIES) {
    assert.equal(
      shouldSneeze(sick(s), NOW + 10 ** 7, () => 1),
      false,
      "ended",
    );
    const c = sick(s);
    assert.equal(
      shouldSneeze(c, NOW + 100, () => 0),
      false,
      "too soon",
    );
    const t = NOW + must(c.endsAt) / 100_000;
    assert.equal(typeof shouldSneeze(c, t, () => 0), "boolean");
  }
  const flu = sick("flu");
  assert.equal(
    shouldSneeze(flu, NOW + 25_000, () => 1),
    true,
    "long overdue",
  );
  assert.equal(
    shouldSneeze(flu, NOW + 8_000, () => 0),
    true,
    "ramping, lucky roll",
  );
  assert.equal(
    shouldSneeze(flu, NOW + 8_000, () => 1),
    false,
    "ramping, unlucky roll",
  );
  assert.equal(
    shouldSneeze(DEFAULT_COLD, NOW, () => 0),
    false,
    "healthy",
  );
  assert.equal(
    shouldSneeze({ ...flu, passedOut: true }, NOW + 25_000, () => 0),
    false,
  );
  assert.equal(
    shouldSneeze(
      { ...flu, suppressedUntil: NOW + 99_999 },
      NOW + 25_000,
      () => 0,
    ),
    false,
  );
});

test("sneezes cost more energy the sicker you are", () => {
  const cost = (s: ColdSeverity) => 100 - markSneezed(sick(s), NOW).energy;
  assert.deepEqual(SEVERITIES.map(cost), [1, 3, 4]);
  assert.equal(markSneezed(DEFAULT_COLD, NOW).energy, 99);
  assert.equal(markSneezed(sick("flu"), NOW).lastSneezeAt, NOW);
});

test("symptom phases scale the sneeze interval: onset and tapering are slower", () => {
  const c = sick("mild");
  const span = must(c.endsAt) - must(c.symptomsAt);
  const at = (f: number) => NOW + span * f;
  const lastAt = (f: number): ColdSave => ({ ...c, lastSneezeAt: at(f) });
  // 50 s after the last sneeze: due in the peak, not yet at the tapering end
  assert.equal(
    shouldSneeze(lastAt(0.5), at(0.5) + 70_000, () => 1),
    true,
  );
  assert.equal(
    shouldSneeze(lastAt(0.9), at(0.9) + 50_000, () => 1),
    false,
  );
  assert.equal(
    shouldSneeze(lastAt(0.05), at(0.05) + 50_000, () => 1),
    false,
  );
});

test("stepCold: energy drains by stage, movement and hydration", () => {
  const drain = (c: ColdSave, moving: boolean) =>
    100 - stepCold(c, NOW + 1, 1, { moving, inBed: false }).cold.energy;
  const mild = drain(sick("mild"), false);
  const severe = drain(sick("severe"), false);
  const flu = drain(sick("flu"), false);
  assert.ok(mild > 0 && mild < severe && severe < flu);
  for (const s of SEVERITIES) {
    assert.ok(drain(sick(s), true) > drain(sick(s), false), `${s} moving`);
    const hydrated = { ...sick(s), hydratedUntil: NOW + 99_999 };
    assert.ok(drain(hydrated, false) < drain(sick(s), false), `${s} hydrated`);
  }
});

test("stepCold: resting and beds heal faster and recover energy", () => {
  const tired = { ...sick("severe"), energy: 10 };
  const plain = stepCold({ ...tired, resting: true }, NOW + 1, 1, {
    moving: false,
    inBed: false,
  });
  const bed = stepCold({ ...tired, resting: true }, NOW + 1, 1, {
    moving: false,
    inBed: true,
  });
  assert.ok(bed.cold.energy > plain.cold.energy && plain.cold.energy > 10);
  assert.ok(must(bed.cold.endsAt) < must(plain.cold.endsAt));
  // hydration shaves time too, and enough healing resolves the cold
  const wet = stepCold({ ...tired, hydratedUntil: NOW + 99_999 }, NOW + 1, 1, {
    moving: false,
    inBed: false,
  });
  assert.ok(must(wet.cold.endsAt) < must(tired.endsAt));
  const nearly = { ...sick("mild"), endsAt: NOW + 500, resting: true };
  const done = stepCold(nearly, NOW + 1, 1, { moving: false, inBed: true });
  assert.equal(done.event, "recovered");
  assert.equal(done.cold.infectedAt, null);
  assert.ok(must(done.cold.immuneUntil) > NOW);
});

test("stepCold: events for symptoms, expiry, passing out and waking", () => {
  const inc = exposeToCold(DEFAULT_COLD, NOW, 0, "mild");
  const onset = must(inc.symptomsAt);
  assert.equal(
    stepCold(inc, onset + 100, 1, { moving: false, inBed: false }).event,
    "symptoms",
  );
  const expired = stepCold(sick("mild"), NOW + MILD_COLD_MS + 1, 1, {
    moving: false,
    inBed: false,
  });
  assert.equal(expired.event, "recovered");
  const flu0 = { ...sick("flu"), energy: 0.1 };
  const down = stepCold(flu0, NOW + 1, 1, { moving: true, inBed: false });
  assert.equal(down.event, "passed-out");
  assert.equal(down.cold.passedOut, true);
  const rested = stepCold({ ...down.cold, energy: 39.9 }, NOW + 2, 5, {
    moving: false,
    inBed: true,
  });
  assert.equal(rested.event, "woke-up");
  assert.equal(rested.cold.passedOut, false);
  // bad time steps change nothing
  for (const dt of [0, -1, NaN]) {
    const same = stepCold(flu0, NOW, dt, { moving: false, inBed: false });
    assert.equal(same.cold, flu0);
    assert.equal(same.event, null);
  }
  // healthy players recover energy
  const low = { ...DEFAULT_COLD, energy: 50 };
  assert.ok(
    stepCold(low, NOW, 1, { moving: false, inBed: false }).cold.energy > 50,
  );
});

test("medicine steps the severity down; water shortens a cold", () => {
  assert.equal(
    must(takeMedicine(sick("flu"), NOW, 100)).cold.severity,
    "severe",
  );
  assert.equal(
    must(takeMedicine(sick("severe"), NOW, 100)).cold.severity,
    "mild",
  );
  assert.equal(
    must(takeMedicine(sick("mild"), NOW, 100)).cold.severity,
    "mild",
  );
  assert.equal(takeMedicine(DEFAULT_COLD, NOW, 100), null, "healthy");
  assert.equal(takeMedicine(sick("mild"), NOW, 0), null, "broke");
  const once = must(takeMedicine(sick("mild"), NOW, 100)).cold;
  assert.equal(takeMedicine(once, NOW + 1, 100), null, "cooldown");
  const sipped = drinkForCold(sick("mild"), NOW);
  assert.ok(must(sipped.endsAt) < must(sick("mild").endsAt));
  assert.equal(drinkForCold(DEFAULT_COLD, NOW).endsAt, null);
  // water helps once per hydration window (#1902): drinking while still
  // hydrated changes nothing, and once the window lapses it works again
  const hydrated = { ...DEFAULT_COLD, hydratedUntil: NOW + 1000 };
  assert.equal(drinkForCold(hydrated, NOW), hydrated);
  const lapsed = drinkForCold(hydrated, NOW + 1000);
  assert.ok(must(lapsed.hydratedUntil) > NOW + 1000);
});

test("cough drops block coughs, less so for sicker stages and fever", () => {
  const dropped = (s: ColdSeverity) => ({
    ...sick(s),
    coughDropUntil: NOW + 99_999,
  });
  const chance = SEVERITIES.map((s) =>
    coughSuppressChance(dropped(s), NOW + 1),
  );
  assert.ok(chance[0] > chance[1] && chance[1] > chance[2]);
  assert.equal(coughSuppressChance(sick("mild"), NOW + 1), 0);
  assert.equal(coughBlockedByDrop(dropped("mild"), NOW + 1, 0), true);
  assert.equal(coughBlockedByDrop(dropped("mild"), NOW + 1, 0.999), false);
  assert.equal(coughBlockedByDrop(sick("mild"), NOW + 1, 0), false);
  const first = must(takeCoughDrop(sick("mild"), NOW));
  assert.equal(takeCoughDrop(first, NOW + 1), null, "one at a time");
  assert.equal(takeCoughDrop({ ...sick("mild"), coughDrops: 0 }, NOW), null);
});

test("coldLabel names every stage, resting or not", () => {
  const labels = (r: boolean) =>
    SEVERITIES.map((s) => coldLabel({ ...sick(s), resting: r }, NOW + 1));
  assert.deepEqual(labels(false), ["Mild cold", "Bad cold", "Flu"]);
  assert.deepEqual(labels(true), [
    "Resting (mild cold)",
    "Resting (bad cold)",
    "Resting (flu)",
  ]);
  assert.equal(coldLabel(DEFAULT_COLD, NOW), "Feeling well");
  assert.equal(
    coldLabel({ ...DEFAULT_COLD, passedOut: true }, NOW),
    "Passed out",
  );
});

test("NPC anger climbs with distance and repeats; lines clamp to their banks", () => {
  assert.equal(npcAngerReaction(5, 1, 0.01), "hit");
  assert.equal(npcAngerReaction(5, 1, 0.3), "annoyed");
  assert.equal(npcAngerReaction(5, 1, 0.99), "none");
  assert.equal(npcAngerReaction(0.5, 1, 0.2), "hit");
  assert.equal(npcAngerReaction(5, 2, 0.2), "hit");
  assert.equal(npcAngerReaction(5, 2, 0.4), "annoyed");
  assert.equal(npcAngerReaction(0.5, 2, 0.5), "hit");
  assert.equal(npcAngerReaction(5, 3, 0.7), "hit");
  assert.equal(pickSneezeLine("hit", 0), SNEEZE_HIT_LINES[0]);
  assert.equal(
    pickSneezeLine("hit", 5),
    SNEEZE_HIT_LINES[SNEEZE_HIT_LINES.length - 1],
  );
  assert.equal(pickSneezeLine("annoyed", -3), SNEEZE_ANNOYED_LINES[0]);
  assert.equal(pickSneezeLine("annoyed", 0.5), SNEEZE_ANNOYED_LINES[6]);
});

test("coughing fits, rebounds, shivers and stumbles grow with severity", () => {
  assert.equal(shouldDoubleCough(DEFAULT_COLD, NOW, 0), false);
  for (const s of SEVERITIES)
    assert.equal(shouldDoubleCough(sick(s), NOW + 1, 0), true);
  assert.equal(shouldDoubleCough(sick("mild"), NOW + 1, 0.3), false);
  assert.equal(shouldDoubleCough(sick("flu"), NOW + 1, 0.6), true);
  // medicine rebound: only the moment it expires, while sick and not resting
  const med = (s: ColdSeverity): ColdSave => ({
    ...sick(s),
    suppressedUntil: NOW + 1000,
  });
  assert.equal(
    shouldReboundAfterMedicine(DEFAULT_COLD, NOW, NOW + 2000, 0),
    false,
  );
  assert.equal(
    shouldReboundAfterMedicine(med("mild"), NOW, NOW + 500, 0),
    false,
    "not expired yet",
  );
  assert.equal(
    shouldReboundAfterMedicine(
      { ...med("mild"), resting: true },
      NOW,
      NOW + 2000,
      0,
    ),
    false,
  );
  assert.equal(
    shouldReboundAfterMedicine(med("mild"), NOW, NOW + 2000, 0.1),
    true,
  );
  assert.equal(
    shouldReboundAfterMedicine(med("mild"), NOW, NOW + 2000, 0.2),
    false,
  );
  assert.equal(
    shouldReboundAfterMedicine(med("severe"), NOW, NOW + 2000, 0.2),
    true,
  );
  assert.equal(
    shouldReboundAfterMedicine(med("flu"), NOW, NOW + 2000, 0.4),
    true,
  );
  // shivers need a real fever
  assert.equal(shouldShiver(sick("mild"), NOW + 1, 0), false);
  assert.equal(shouldShiver(sick("flu"), NOW + 1, 0), true);
  // stumbles: moving flu or severe only
  assert.equal(shouldStumble(sick("flu"), NOW + 1, true, 0.1), true);
  assert.equal(shouldStumble(sick("flu"), NOW + 1, true, 0.2), false);
  assert.equal(shouldStumble(sick("severe"), NOW + 1, true, 0.05), true);
  assert.equal(shouldStumble(sick("severe"), NOW + 1, true, 0.1), false);
  assert.equal(shouldStumble(sick("mild"), NOW + 1, true, 0), false);
  assert.equal(shouldStumble(sick("flu"), NOW + 1, false, 0), false);
  assert.equal(
    shouldStumble({ ...sick("flu"), resting: true }, NOW + 1, true, 0),
    false,
  );
});

test("surface germs fade with time and vary by source", () => {
  assert.equal(surfaceExposureChance(-1, "flu"), 0);
  assert.equal(surfaceExposureChance(181, "flu"), 0);
  assert.equal(surfaceExposureChance(NaN, "flu"), 0);
  assert.equal(surfaceExposureChance(0, "flu"), 0.28);
  assert.equal(surfaceExposureChance(0, "severe"), 0.2);
  assert.equal(surfaceExposureChance(0, "mild"), 0.1);
  assert.ok(surfaceExposureChance(90, "flu") < 0.28);
});

test("visual tells: sway, heavy lids and red eyes follow the stage", () => {
  const t = 1.3;
  assert.equal(coldSway(DEFAULT_COLD, NOW, true, t), 0);
  assert.equal(coldSway(sick("mild"), NOW + 1, true, t), 0);
  assert.equal(
    coldSway(sick("severe"), NOW + 1, false, t),
    0,
    "severe only sways when moving",
  );
  assert.notEqual(coldSway(sick("severe"), NOW + 1, true, t), 0);
  assert.notEqual(coldSway(sick("flu"), NOW + 1, false, t), 0);
  assert.ok(Math.abs(coldSway(sick("flu"), NOW + 1, true, t)) > 0);
  const lids = SEVERITIES.map((s) => coldHeavyLid(sick(s), NOW + 1));
  assert.ok(lids[0] > 0 && lids[0] < lids[1] && lids[1] < lids[2]);
  assert.equal(coldHeavyLid(DEFAULT_COLD, NOW), 0);
  assert.ok(
    coldHeavyLid({ ...DEFAULT_COLD, energy: 0 }, NOW) > 0,
    "exhaustion alone",
  );
  assert.ok(coldHeavyLid({ ...sick("flu"), energy: 0 }, NOW + 1) <= 0.78);
  const eyes = SEVERITIES.map((s) => coldRedEyes(sick(s), NOW + 1));
  assert.ok(eyes[0] > 0 && eyes[0] < eyes[1] && eyes[1] < eyes[2]);
  assert.equal(coldRedEyes(DEFAULT_COLD, NOW), 0);
  const med = { ...sick("flu"), suppressedUntil: NOW + 99_999 };
  assert.equal(coldRedEyes(med, NOW + 1), 0);
  assert.equal(coldHeavyLid(med, NOW + 1), 0);
});
