// Colds: NPC prevalence, sneeze-cone transmission, mask protection,
// incubation, severity, energy drain, forced rest/pass-out, and care actions.
import assert from "node:assert/strict";
import test from "node:test";
import { npcKey } from "../social/npcMemory.ts";
import {
  COUGH_DROP_MAX,
  COUGH_DROP_MS,
  COUGH_MAX_DIST,
  ELBOW_RANGE_MULT,
  GERM_CLOUD_INDOOR_MS,
  GERM_CLOUD_OUTDOOR_MS,
  TISSUE_RANGE_MULT,
  DEFAULT_COLD,
  FEVER_PATCH_MAX,
  FEVER_PATCH_MS,
  FLU_TEST_COST,
  IMMUNITY_MS,
  INCUBATION_MIN_MS,
  MEDICINE_COOLDOWN_MS,
  MEDICINE_COST,
  MEDICINE_SUPPRESS_MS,
  NPC_VISIBLE_SICK_LINES,
  SNEEZE_ANNOYED_LINES,
  SNEEZE_HIT_LINES,
  SNEEZE_INTERVAL_MILD_MS,
  SNEEZE_INTERVAL_SEVERE_MS,
  SNEEZE_MAX_DIST,
  WAKE_ENERGY,
  NPC_FLOOR_GAP,
  crowdColdId,
  npcColdId,
  npcCoughsInstead,
  npcReachDist,
  npcSneezeCooldown,
  npcSneezeDue,
  NPC_COVER_CHANCE,
  TISSUE_MAX,
  TISSUE_READY_MS,
  applyFeverPatch,
  buyCoughDrops,
  buyFeverPatches,
  buyTissues,
  coughBlockedByDrop,
  coughSuppressChance,
  coughSuppressed,
  coverLeakChance,
  coverRangeMult,
  createGermCloud,
  catchFromClouds,
  cloudOnFloor,
  germCloudChance,
  type GermCloud,
  pruneGermClouds,
  feverPatchActive,
  grabTissue,
  clearImmunity,
  isForcedDown,
  isImmune,
  npcCoversSneeze,
  runFluTest,
  sickAvoidance,
  symptomPhase,
  takeCoughDrop,
  tissueReady,
  coldHeavyLid,
  coldLabel,
  coldPaceMultiplier,
  coldRedEyes,
  coldRoll,
  coldStage,
  coldSway,
  coughInfectionChance,
  drinkForCold,
  exposeToCold,
  feverLevel,
  feverTempF,
  markSneezed,
  npcAngerReaction,
  npcColdRateMultiplier,
  npcColdSeverity,
  npcHasCold,
  npcWearsMask,
  pickSneezeLine,
  setResting,
  shouldDoubleCough,
  shouldReboundAfterMedicine,
  shouldShiver,
  shouldSneeze,
  shouldStumble,
  surfaceExposureChance,
  sneezeInfectionChance,
  startColdNow,
  stepCold,
  symptomsSuppressed,
  takeMedicine,
  toggleMask,
  validateCold,
} from "./cold.ts";

test("npcHasCold stays deterministic and near a realistic ~8% rate", () => {
  let sick = 0;
  const total = 1000;
  for (let i = 0; i < total; i++) {
    const id = `npc-${i}`;
    assert.equal(npcHasCold(id, 42), npcHasCold(id, 42));
    if (npcHasCold(id, 42)) sick++;
  }
  const rate = sick / total;
  assert.ok(rate > 0.04 && rate < 0.14, `unexpected cold rate: ${rate}`);
});

test("sneezeInfectionChance respects distance, angle cone, and masks", () => {
  // yaw 0 faces +z
  const close = sneezeInfectionChance({
    fromPos: [0, 0],
    fromYaw: 0,
    toPos: [0, 0.8],
    targetMasked: false,
    sneezerMasked: false,
  });
  assert.ok(close > 0.4);

  const far = sneezeInfectionChance({
    fromPos: [0, 0],
    fromYaw: 0,
    toPos: [0, SNEEZE_MAX_DIST + 0.5],
    targetMasked: false,
    sneezerMasked: false,
  });
  assert.equal(far, 0);

  const behind = sneezeInfectionChance({
    fromPos: [0, 0],
    fromYaw: 0,
    toPos: [0, -0.8],
    targetMasked: false,
    sneezerMasked: false,
  });
  assert.equal(behind, 0);

  const side = sneezeInfectionChance({
    fromPos: [0, 0],
    fromYaw: 0,
    toPos: [1.0, 0],
    targetMasked: false,
    sneezerMasked: false,
  });
  assert.equal(side, 0);

  const targetMasked = sneezeInfectionChance({
    fromPos: [0, 0],
    fromYaw: 0,
    toPos: [0, 0.8],
    targetMasked: true,
    sneezerMasked: false,
  });
  assert.equal(targetMasked, 0);

  const sneezerMasked = sneezeInfectionChance({
    fromPos: [0, 0],
    fromYaw: 0,
    toPos: [0, 0.8],
    targetMasked: false,
    sneezerMasked: true,
  });
  assert.equal(sneezerMasked, 0);
});

test("exposure incubates before symptoms appear and mask blocks exposure", () => {
  const masked = toggleMask(DEFAULT_COLD);
  assert.equal(exposeToCold(masked, 1000), masked);

  const exposed = exposeToCold(DEFAULT_COLD, 1000, 0, "mild");
  assert.equal(coldStage(exposed, 1000), "incubating");
  assert.equal(coldStage(exposed, 1000 + INCUBATION_MIN_MS - 1), "incubating");
  assert.equal(coldStage(exposed, 1000 + INCUBATION_MIN_MS), "mild");

  // Severe sneeze causes severe cold directly
  const bad = exposeToCold(DEFAULT_COLD, 1000, 0, "severe");
  assert.equal(bad.severity, "severe");
  assert.equal(bad.exposures, 1);

  // Repeated mild sneezes escalate to severe and hit sooner (shorter incubation)
  const twice = exposeToCold(exposed, 2000, 0.5, "mild");
  assert.equal(twice.exposures, 2);
  assert.equal(twice.severity, "severe");
  assert.ok((twice.symptomsAt ?? Infinity) < (exposed.symptomsAt ?? 0));

  // npcColdSeverity is deterministic
  assert.equal(npcColdSeverity("ped-1", 10), npcColdSeverity("ped-1", 10));
});

test("mild cold resolves on its own and faster with care", () => {
  const t0 = 10_000;
  const sick = startColdNow(DEFAULT_COLD, t0, "mild");
  assert.equal(coldStage(sick, t0), "mild");

  const hydrated = drinkForCold(sick, t0);
  assert.ok((hydrated.endsAt ?? 0) < (sick.endsAt ?? 0));
  // Drinking repeatedly while hydrated gives no extra time off or energy.
  const spammed = drinkForCold(hydrated, t0);
  assert.equal(spammed.endsAt, hydrated.endsAt);
  assert.equal(spammed.energy, hydrated.energy);

  const med = takeMedicine(sick, t0, MEDICINE_COST);
  assert.ok(med);
  assert.equal(med.coins, 0);
  assert.ok((med.cold.endsAt ?? 0) < (sick.endsAt ?? 0));

  // Unaffordable medicine fails.
  assert.equal(takeMedicine(sick, t0, MEDICINE_COST - 1), null);

  // Self-resolves after endsAt.
  const end = sick.endsAt ?? t0;
  const done = stepCold(sick, end + 1000, 1, { moving: false, inBed: false });
  assert.equal(done.event, "recovered");
  assert.equal(coldStage(done.cold, end + 1000), "healthy");
});

test("cold never makes you pass out, while flu does at 0 energy and recovers after resting", () => {
  const t0 = 50_000;
  // Severe cold even at 0 energy does NOT pass out.
  const severeOut = { ...startColdNow(DEFAULT_COLD, t0, "severe"), energy: 0 };
  const stillUp = stepCold(severeOut, t0 + 1000, 1, {
    moving: true,
    inBed: false,
  });
  assert.equal(stillUp.event, null);
  assert.equal(stillUp.cold.passedOut, false);
  assert.equal(stillUp.cold.resting, false);

  // Flu hitting 0 energy DOES pass out.
  const fluAlmostOut = {
    ...startColdNow(DEFAULT_COLD, t0, "flu"),
    energy: 0.5,
  };
  const out = stepCold(fluAlmostOut, t0 + 1000, 1, {
    moving: false,
    inBed: false,
  });
  assert.equal(out.event, "passed-out");
  assert.equal(out.cold.passedOut, true);
  assert.equal(out.cold.resting, true);

  // Cannot stand up while passed out and low on energy.
  assert.equal(setResting(out.cold, false, t0 + 1000).resting, true);

  // Resting recovers energy until waking up.
  let cur = out.cold;
  let t = t0 + 1000;
  let woke = false;
  for (let i = 0; i < 40; i++) {
    t += 1000;
    const r = stepCold(cur, t, 1, { moving: false, inBed: true });
    cur = r.cold;
    if (r.event === "woke-up") {
      woke = true;
      break;
    }
  }
  assert.equal(woke, true);
  assert.equal(cur.passedOut, false);
  assert.ok(cur.energy >= WAKE_ENERGY);

  // Flu is visibly stronger than a severe cold: sway, pace, eyes, medicine step-down.
  const flu = startColdNow(DEFAULT_COLD, t0, "flu");
  const severe = startColdNow(DEFAULT_COLD, t0, "severe");
  assert.ok(coldSway(flu, t0, true, 0.5) !== 0);
  assert.ok(
    Math.abs(coldSway(flu, t0, true, 0.5)) >
      Math.abs(coldSway(severe, t0, true, 0.5)),
  );
  assert.ok(coldPaceMultiplier(flu, t0) < coldPaceMultiplier(severe, t0));
  assert.ok(coldRedEyes(flu, t0) > coldRedEyes(severe, t0));
  assert.equal(coldLabel(flu, t0), "Flu");
  assert.equal(validateCold({ severity: "flu" }).severity, "flu");
  const med = takeMedicine(flu, t0, 100);
  assert.equal(med?.cold.severity, "severe");

  // Cough spreads germs at shorter range than a sneeze and respects masks.
  assert.ok(
    coughInfectionChance({
      fromPos: [0, 0],
      fromYaw: 0,
      toPos: [0, 0.8],
      targetMasked: false,
      sneezerMasked: false,
    }) > 0,
  );
  assert.equal(
    coughInfectionChance({
      fromPos: [0, 0],
      fromYaw: 0,
      toPos: [0, COUGH_MAX_DIST + 0.3],
      targetMasked: false,
      sneezerMasked: false,
    }),
    0,
  );
  assert.equal(
    coughInfectionChance({
      fromPos: [0, 0],
      fromYaw: 0,
      toPos: [0, 0.8],
      targetMasked: true,
      sneezerMasked: false,
    }),
    0,
  );
});

test("npc anger escalation, handwritten sneeze lines, and severe-cold stumbling", () => {
  assert.ok(SNEEZE_ANNOYED_LINES.length >= 10);
  assert.ok(SNEEZE_HIT_LINES.length >= 10);
  assert.equal(npcAngerReaction(0.7, 3, 0.5), "hit");
  assert.equal(npcAngerReaction(0.7, 1, 0.5), "annoyed");
  assert.equal(npcAngerReaction(2.2, 1, 0.99), "none");
  assert.ok(SNEEZE_HIT_LINES.includes(pickSneezeLine("hit", 0.3)));
  assert.ok(SNEEZE_ANNOYED_LINES.includes(pickSneezeLine("annoyed", 0.3)));

  const t0 = 10_000;
  const severe = startColdNow(DEFAULT_COLD, t0, "severe");
  assert.equal(shouldStumble(severe, t0, true, 0.01), true);
  assert.equal(shouldStumble(severe, t0, false, 0.01), false);
  assert.equal(shouldStumble(DEFAULT_COLD, t0, true, 0.01), false);
});

test("sneezing occurs more often with severe cold and pace slows with low energy", () => {
  const t0 = 1000;
  const mild = startColdNow(DEFAULT_COLD, t0, "mild");
  const severe = startColdNow(DEFAULT_COLD, t0, "severe");
  assert.equal(
    shouldSneeze(mild, t0 + 22_000, () => 0.01),
    false,
  );
  assert.equal(
    shouldSneeze(severe, t0 + 22_000, () => 0.01),
    true,
  );
  assert.ok(coldPaceMultiplier({ ...severe, energy: 10 }, t0) < 0.7);
});

test("validateCold salvages valid fields and clamps energy", () => {
  const cleaned = validateCold({
    infectedAt: 100,
    symptomsAt: 200,
    endsAt: 300,
    severity: "severe",
    energy: 999,
    resting: true,
    passedOut: false,
    masked: true,
    lastMedicineAt: "bad",
    hydratedUntil: NaN,
    lastSneezeAt: null,
  });
  assert.equal(cleaned.energy, 100);
  assert.equal(cleaned.severity, "severe");
  assert.equal(cleaned.masked, true);
  assert.equal(cleaned.lastMedicineAt, null);
  assert.equal(cleaned.hydratedUntil, null);
  assert.deepEqual(validateCold(null), DEFAULT_COLD);
});

test("coldRoll returns a number in [0, 1)", () => {
  for (let i = 0; i < 16; i++) {
    const r = coldRoll();
    assert.ok(Number.isFinite(r) && r >= 0 && r < 1);
  }
});

test("coldLabel, point-blank/NaN sneeze chances, and voluntary rest/medicine edge cases", () => {
  const t0 = 20_000;
  assert.equal(coldLabel(DEFAULT_COLD, t0), "Feeling well");

  const mild = startColdNow(DEFAULT_COLD, t0, "mild");
  assert.equal(coldLabel(mild, t0), "Mild cold");
  assert.equal(
    coldLabel(setResting(mild, true, t0), t0),
    "Resting (mild cold)",
  );
  assert.equal(
    setResting(setResting(mild, true, t0), false, t0).resting,
    false,
  );

  const severe = startColdNow(DEFAULT_COLD, t0, "severe");
  assert.equal(coldLabel(severe, t0), "Bad cold");
  assert.equal(
    coldLabel(setResting(severe, true, t0), t0),
    "Resting (bad cold)",
  );
  assert.equal(coldLabel({ ...severe, passedOut: true }, t0), "Passed out");

  // Point-blank and invalid inputs
  assert.ok(
    sneezeInfectionChance({
      fromPos: [0, 0],
      fromYaw: 0,
      toPos: [0, 0.01],
      targetMasked: false,
      sneezerMasked: false,
    }) > 0.5,
  );
  assert.equal(
    sneezeInfectionChance({
      fromPos: [0, 0],
      fromYaw: Number.NaN,
      toPos: [0, 0.5],
      targetMasked: false,
      sneezerMasked: false,
    }),
    0,
  );

  // Medicine eases severe -> mild and enforces cooldown; fails when healthy
  assert.equal(takeMedicine(DEFAULT_COLD, t0, 100), null);
  const treated = takeMedicine(severe, t0, 100);
  assert.ok(treated);
  assert.equal(treated.cold.severity, "mild");
  assert.equal(symptomsSuppressed(treated.cold, t0), true);
  assert.equal(coldRedEyes(treated.cold, t0), 0);
  assert.equal(
    shouldSneeze(treated.cold, t0 + 99_000, () => 0),
    false,
  );
  assert.equal(
    symptomsSuppressed(treated.cold, t0 + MEDICINE_SUPPRESS_MS + 1),
    false,
  );
  assert.equal(
    takeMedicine(treated.cold, t0 + MEDICINE_COOLDOWN_MS - 1000, 100),
    null,
  );
  assert.ok(
    takeMedicine(treated.cold, t0 + MEDICINE_COOLDOWN_MS + 1000, 100) !== null,
  );
});

test("stepCold covers invalid dt, incubation symptoms, hydration, bed rest, and sneezing", () => {
  const t0 = 30_000;
  // Invalid dt is a no-op
  assert.equal(
    stepCold(DEFAULT_COLD, t0, 0, { moving: false, inBed: false }).event,
    null,
  );
  assert.equal(
    stepCold(DEFAULT_COLD, t0, -1, { moving: false, inBed: false }).event,
    null,
  );

  // Healthy player recovers energy
  const tired = { ...DEFAULT_COLD, energy: 50 };
  const rested = stepCold(tired, t0, 2, { moving: false, inBed: false });
  assert.ok(rested.cold.energy > 50);

  // Incubation crosses into symptoms
  const incubating = exposeToCold(DEFAULT_COLD, t0, 0, "mild");
  const sym = stepCold(incubating, (incubating.symptomsAt ?? t0) + 100, 1, {
    moving: false,
    inBed: false,
  });
  assert.equal(sym.event, "symptoms");

  // Hydration & bed rest speed healing; mild cold resolves when accelerated past endsAt
  const hydratedMild = drinkForCold(startColdNow(DEFAULT_COLD, t0, "mild"), t0);
  const mildStep = stepCold(hydratedMild, t0 + 1000, 1, {
    moving: true,
    inBed: false,
  });
  assert.ok(mildStep.cold.energy < hydratedMild.energy);
  const almostDone = {
    ...startColdNow(DEFAULT_COLD, t0, "mild"),
    resting: true,
    endsAt: t0 + 500,
  };
  assert.equal(
    stepCold(almostDone, t0 + 100, 1, { moving: false, inBed: true }).event,
    "recovered",
  );

  // Sneezing checks: healthy, passed out, too early, mid-window, overdue
  assert.equal(
    shouldSneeze(DEFAULT_COLD, t0, () => 0),
    false,
  );
  const mild = startColdNow(DEFAULT_COLD, t0, "mild");
  assert.equal(
    shouldSneeze({ ...mild, passedOut: true }, t0 + 99_000, () => 0),
    false,
  );
  assert.equal(
    shouldSneeze(mild, t0 + 1000, () => 0),
    false,
  );
  assert.equal(
    shouldSneeze(mild, t0 + SNEEZE_INTERVAL_MILD_MS * 2.0, () => 1),
    true,
  );
  const severe = startColdNow(DEFAULT_COLD, t0, "severe");
  const sneezed = markSneezed(severe, t0 + SNEEZE_INTERVAL_SEVERE_MS);
  assert.equal(sneezed.lastSneezeAt, t0 + SNEEZE_INTERVAL_SEVERE_MS);
  assert.ok(sneezed.energy < severe.energy);
  assert.equal(
    markSneezed(mild, t0 + SNEEZE_INTERVAL_MILD_MS).energy,
    mild.energy - 1,
  );

  // validateCold edge cases: invalid severity, bad energy, booleans
  const validMild = validateCold({ severity: "mild", energy: 42 });
  assert.equal(validMild.severity, "mild");
  assert.equal(validMild.energy, 42);
  const badEnergy = validateCold({ energy: "nope", severity: "other" });
  assert.equal(badEnergy.energy, 100);
  assert.equal(badEnergy.severity, null);

  // Cold appearance cues: droopy lids and red/watery eyes scale with severity & energy
  assert.equal(coldHeavyLid(DEFAULT_COLD, t0), 0);
  assert.equal(coldRedEyes(DEFAULT_COLD, t0), 0);
  assert.ok(
    coldHeavyLid(mild, t0) > 0 &&
      coldHeavyLid(severe, t0) > coldHeavyLid(mild, t0),
  );
  assert.ok(
    coldHeavyLid({ ...severe, energy: 0 }, t0) > coldHeavyLid(severe, t0),
  );
  assert.ok(
    coldRedEyes(mild, t0) > 0 &&
      coldRedEyes(severe, t0) > coldRedEyes(mild, t0),
  );
});

test("a tissue in hand covers the next sneeze; NPCs sometimes cover too", () => {
  const t0 = 90_000;
  const sick = startColdNow(DEFAULT_COLD, t0, "mild");
  assert.equal(tissueReady(sick, t0), false);

  const held = grabTissue(sick, t0);
  assert.ok(held);
  assert.equal(held.tissues, sick.tissues - 1);
  assert.equal(tissueReady(held, t0), true);
  assert.equal(tissueReady(held, t0 + TISSUE_READY_MS + 1), false);
  // already holding one, or none left
  assert.equal(grabTissue(held, t0), null);
  assert.equal(grabTissue({ ...sick, tissues: 0 }, t0), null);

  // the sneeze uses it up
  assert.equal(markSneezed(held, t0 + 1000).tissueUntil, null);

  // buying: capped, costs coins, fails when broke or full
  assert.equal(buyTissues(sick, 0), null);
  const bought = buyTissues({ ...sick, tissues: 8 }, 10);
  assert.ok(bought);
  assert.equal(bought.cold.tissues, TISSUE_MAX);
  assert.equal(buyTissues({ ...sick, tissues: TISSUE_MAX }, 10), null);

  // NPC cover chance follows the roll
  assert.equal(npcCoversSneeze(NPC_COVER_CHANCE - 0.01), true);
  assert.equal(npcCoversSneeze(NPC_COVER_CHANCE + 0.01), false);

  // validateCold keeps and caps tissues
  assert.equal(validateCold({ tissues: 99 }).tissues, TISSUE_MAX);
  assert.equal(validateCold({ tissues: "x" }).tissues, DEFAULT_COLD.tissues);
});

test("immunity, gradual onset/tapering, cough drops, flu test, and visible sick lines", () => {
  const t0 = 120_000;
  // Post-recovery immunity blocks immediate re-infection.
  const recovered = stepCold(
    { ...startColdNow(DEFAULT_COLD, t0, "mild"), endsAt: t0 + 100 },
    t0 + 200,
    1,
    { moving: false, inBed: false },
  );
  assert.equal(recovered.event, "recovered");
  assert.equal(isImmune(recovered.cold, t0 + 200), true);
  assert.equal(isImmune(recovered.cold, t0 + 200 + IMMUNITY_MS + 1), false);
  assert.equal(
    exposeToCold(recovered.cold, t0 + 200, 0, "flu").infectedAt,
    null,
  );

  // Symptom phase: onset -> peak -> tapering.
  const sick = startColdNow(DEFAULT_COLD, t0, "mild");
  const span = (sick.endsAt ?? t0) - (sick.symptomsAt ?? t0);
  assert.equal(symptomPhase(sick, t0 + 10), "onset");
  assert.equal(symptomPhase(sick, t0 + span * 0.5), "peak");
  assert.equal(symptomPhase(sick, t0 + span * 0.9), "tapering");
  assert.equal(symptomPhase(DEFAULT_COLD, t0), "none");

  // Cough drops soothe coughing and cap at COUGH_DROP_MAX.
  const drop = takeCoughDrop(sick, t0);
  assert.ok(drop);
  assert.equal(coughSuppressed(drop, t0), true);
  assert.equal(coughSuppressed(drop, t0 + COUGH_DROP_MS + 1), false);
  assert.equal(takeCoughDrop(drop, t0), null);
  const bought = buyCoughDrops({ ...sick, coughDrops: 8 }, 20);
  assert.equal(bought?.cold.coughDrops, COUGH_DROP_MAX);
  assert.equal(buyCoughDrops(sick, 0), null);

  // Hospital flu test reveals exact stage.
  const flu = startColdNow(DEFAULT_COLD, t0, "flu");
  const testRes = runFluTest(flu, t0, FLU_TEST_COST);
  assert.equal(testRes?.result, "flu");
  assert.equal(testRes?.cold.diagnosed, true);
  assert.equal(runFluTest(flu, t0, FLU_TEST_COST - 1), null);

  // Handwritten reactions bank has 10+ entries.
  assert.ok(NPC_VISIBLE_SICK_LINES.length >= 10);

  // NPC avoidance radius and hurry speed scale with visible sickness; mask/medicine clear it.
  assert.equal(sickAvoidance(DEFAULT_COLD, t0).radius, 0);
  const mildAvoid = sickAvoidance(sick, t0);
  const sevAvoid = sickAvoidance(startColdNow(DEFAULT_COLD, t0, "severe"), t0);
  const fluAvoid = sickAvoidance(flu, t0);
  assert.ok(
    mildAvoid.radius > 0 &&
      sevAvoid.radius > mildAvoid.radius &&
      fluAvoid.radius > sevAvoid.radius,
  );
  assert.ok(
    fluAvoid.speedMult > sevAvoid.speedMult &&
      sevAvoid.speedMult > mildAvoid.speedMult,
  );
  assert.equal(fluAvoid.run, true);
  assert.equal(mildAvoid.run, false);
  assert.equal(sickAvoidance({ ...flu, masked: true }, t0).radius, 0);
});

test("higher fever worsens visuals and slows movement", () => {
  const t0 = 5_000_000;
  const healthy = DEFAULT_COLD;
  const mild = { ...startColdNow(DEFAULT_COLD, t0, "mild"), energy: 80 };
  const severe = { ...startColdNow(DEFAULT_COLD, t0, "severe"), energy: 40 };
  const flu = { ...startColdNow(DEFAULT_COLD, t0, "flu"), energy: 20 };
  const tPeak = t0 + 500_000;
  assert.equal(feverLevel(healthy, tPeak), 0);
  assert.equal(feverTempF(healthy, tPeak), 98.6);
  assert.ok(feverLevel(mild, tPeak) < feverLevel(severe, tPeak));
  assert.ok(feverLevel(severe, tPeak) < feverLevel(flu, tPeak));
  assert.ok(feverTempF(flu, tPeak) > feverTempF(severe, tPeak));
  const lowFeverFlu = {
    ...startColdNow(DEFAULT_COLD, t0, "flu"),
    energy: 100,
  };
  assert.ok(coldRedEyes(flu, tPeak) > coldRedEyes(lowFeverFlu, tPeak));
  assert.ok(coldHeavyLid(flu, tPeak) > coldHeavyLid(lowFeverFlu, tPeak));
  assert.ok(
    coldPaceMultiplier(flu, tPeak) < coldPaceMultiplier(lowFeverFlu, tPeak),
  );
  const suppressed = takeMedicine(flu, tPeak, 50);
  assert.ok(suppressed);
  assert.equal(feverLevel(suppressed.cold, tPeak), 0);
});

test("cough drops suppress probabilistically and fever patches lower fever", () => {
  const t0 = 6_000_000;
  const mild = startColdNow(DEFAULT_COLD, t0, "mild");
  const flu = { ...startColdNow(DEFAULT_COLD, t0, "flu"), energy: 25 };
  assert.equal(coughSuppressChance(mild, t0), 0);
  assert.equal(coughBlockedByDrop(mild, t0, 0), false);

  const mildDrop = takeCoughDrop(mild, t0);
  const fluDrop = takeCoughDrop(flu, t0);
  assert.ok(mildDrop && fluDrop);
  const mildChance = coughSuppressChance(mildDrop, t0);
  const fluChance = coughSuppressChance(fluDrop, t0);
  assert.ok(mildChance > fluChance && fluChance > 0);
  assert.equal(coughBlockedByDrop(mildDrop, t0, mildChance - 0.01), true);
  assert.equal(coughBlockedByDrop(mildDrop, t0, mildChance + 0.01), false);

  const patched = applyFeverPatch(flu, t0);
  assert.ok(patched);
  assert.equal(feverPatchActive(patched, t0), true);
  assert.equal(feverPatchActive(patched, t0 + FEVER_PATCH_MS + 1), false);
  assert.ok(feverLevel(patched, t0) < feverLevel(flu, t0));
  assert.ok(feverTempF(patched, t0) < feverTempF(flu, t0));
  assert.equal(applyFeverPatch(patched, t0), null);
  const bought = buyFeverPatches({ ...patched, feverPatches: 5 }, 20);
  assert.equal(bought?.cold.feverPatches, FEVER_PATCH_MAX);
});

test("indoor/outdoor air and incomplete elbow vs tissue cover scale transmission", () => {
  const fromPos: [number, number] = [0, 0];
  const toPos: [number, number] = [0, 1];
  const base = {
    fromPos,
    fromYaw: 0,
    toPos,
    targetMasked: false,
    sneezerMasked: false,
  };
  const outdoor = sneezeInfectionChance({ ...base, indoor: false });
  const indoor = sneezeInfectionChance({ ...base, indoor: true });
  assert.ok(indoor > outdoor && outdoor > 0);
  const closeTo: [number, number] = [0, 0.4];
  const closeBase = { ...base, toPos: closeTo };
  const elbow = sneezeInfectionChance({ ...closeBase, coverKind: "elbow" });
  const tissue = sneezeInfectionChance({ ...closeBase, coverKind: "tissue" });
  const none = sneezeInfectionChance({ ...closeBase, coverKind: "none" });
  assert.ok(none > elbow && elbow > tissue && tissue > 0);
  assert.equal(coverLeakChance("none"), 1);
  assert.equal(coverRangeMult("none"), 1);
  assert.equal(coverRangeMult("elbow"), ELBOW_RANGE_MULT);
  assert.equal(coverRangeMult("tissue"), TISSUE_RANGE_MULT);
});

test("covered sneezes and coughs have shorter realistic reach", () => {
  const fromPos: [number, number] = [0, 0];
  const base = {
    fromPos,
    fromYaw: 0,
    targetMasked: false,
    sneezerMasked: false,
  };
  const midSneeze = SNEEZE_MAX_DIST * ELBOW_RANGE_MULT + 0.1;
  assert.ok(
    sneezeInfectionChance({
      ...base,
      toPos: [0, midSneeze],
      coverKind: "none",
    }) > 0,
  );
  assert.equal(
    sneezeInfectionChance({
      ...base,
      toPos: [0, midSneeze],
      coverKind: "elbow",
    }),
    0,
  );
  const nearElbowSneeze = SNEEZE_MAX_DIST * TISSUE_RANGE_MULT + 0.1;
  assert.ok(
    sneezeInfectionChance({
      ...base,
      toPos: [0, nearElbowSneeze],
      coverKind: "elbow",
    }) > 0,
  );
  assert.equal(
    sneezeInfectionChance({
      ...base,
      toPos: [0, nearElbowSneeze],
      coverKind: "tissue",
    }),
    0,
  );
  assert.ok(
    sneezeInfectionChance({
      ...base,
      toPos: [0, SNEEZE_MAX_DIST * TISSUE_RANGE_MULT - 0.1],
      coverKind: "tissue",
    }) > 0,
  );

  const midCough = COUGH_MAX_DIST * ELBOW_RANGE_MULT + 0.1;
  assert.ok(
    coughInfectionChance({ ...base, toPos: [0, midCough], coverKind: "none" }) >
      0,
  );
  assert.equal(
    coughInfectionChance({
      ...base,
      toPos: [0, midCough],
      coverKind: "elbow",
    }),
    0,
  );
  const nearElbowCough = COUGH_MAX_DIST * TISSUE_RANGE_MULT + 0.1;
  assert.ok(
    coughInfectionChance({
      ...base,
      toPos: [0, nearElbowCough],
      coverKind: "elbow",
    }) > 0,
  );
  assert.equal(
    coughInfectionChance({
      ...base,
      toPos: [0, nearElbowCough],
      coverKind: "tissue",
    }),
    0,
  );
});

test("uncovered sneezes and coughs leave lingering germ clouds", () => {
  const t0 = 1_000_000;
  assert.equal(
    createGermCloud({
      fromPos: [0, 0],
      fromYaw: 0,
      now: t0,
      severity: "mild",
      source: "sneeze",
      indoor: true,
      sneezerMasked: true,
    }),
    null,
  );
  assert.equal(
    createGermCloud({
      fromPos: [0, 0],
      fromYaw: 0,
      now: t0,
      severity: "mild",
      source: "sneeze",
      indoor: true,
      sneezerMasked: false,
      coverKind: "elbow",
    }),
    null,
  );
  const indoor = createGermCloud({
    fromPos: [0, 0],
    fromYaw: 0,
    now: t0,
    severity: "severe",
    source: "sneeze",
    indoor: true,
    sneezerMasked: false,
    coverKind: "none",
    fromId: "player",
  });
  const outdoor = createGermCloud({
    fromPos: [0, 0],
    fromYaw: 0,
    now: t0,
    severity: "mild",
    source: "cough",
    indoor: false,
    sneezerMasked: false,
    coverKind: "none",
  });
  assert.ok(indoor && outdoor);
  assert.equal(indoor.expiresAt - indoor.createdAt, GERM_CLOUD_INDOOR_MS);
  assert.equal(outdoor.expiresAt - outdoor.createdAt, GERM_CLOUD_OUTDOOR_MS);
  assert.ok(germCloudChance(indoor, indoor.pos, t0, false) > 0);
  assert.equal(germCloudChance(indoor, indoor.pos, t0, true), 0);
  assert.equal(germCloudChance(indoor, indoor.pos, t0, false, "player"), 0);
  assert.ok(
    germCloudChance(indoor, indoor.pos, t0 + 10_000, false) <
      germCloudChance(indoor, indoor.pos, t0, false),
  );
  assert.equal(germCloudChance(indoor, indoor.pos, indoor.expiresAt, false), 0);
  assert.equal(
    germCloudChance(
      indoor,
      [indoor.pos[0] + indoor.radius + 0.1, 0],
      t0,
      false,
    ),
    0,
  );
  assert.equal(pruneGermClouds([indoor, outdoor], t0 + 15_000).length, 1);
  assert.equal(pruneGermClouds([indoor, outdoor], t0 + 60_000).length, 0);
});

test("time-of-day and rain raise NPC cold prevalence realistically", () => {
  const sunny = npcColdRateMultiplier(14, false);
  const night = npcColdRateMultiplier(23, false);
  const rainyNight = npcColdRateMultiplier(23, true);
  assert.ok(sunny < night && night < rainyNight);
  let baseCount = 0;
  let rainyCount = 0;
  for (let i = 0; i < 400; i++) {
    if (npcHasCold(`npc-${i}`, 10, sunny)) baseCount++;
    if (npcHasCold(`npc-${i}`, 10, rainyNight)) rainyCount++;
  }
  assert.ok(rainyCount > baseCount);
});

test("rebound, double-cough fit, shiver, NPC self-mask, and surface decay", () => {
  const t0 = 7_000_000;
  const flu = { ...startColdNow(DEFAULT_COLD, t0, "flu"), energy: 20 };
  const med = { ...flu, suppressedUntil: t0 + 1000, resting: false };
  assert.equal(shouldReboundAfterMedicine(med, t0 + 500, t0 + 1500, 0.1), true);
  assert.equal(
    shouldReboundAfterMedicine(
      { ...med, resting: true },
      t0 + 500,
      t0 + 1500,
      0.01,
    ),
    false,
  );
  assert.equal(shouldDoubleCough(flu, t0, 0.2), true);
  assert.equal(shouldShiver(DEFAULT_COLD, t0, 0), false);
  assert.equal(shouldShiver(flu, t0, 0.05), true);
  let masked = 0;
  for (let i = 0; i < 300; i++) if (npcWearsMask(`npc-${i}`, 5)) masked++;
  assert.ok(masked > 20 && masked < 100);
  assert.ok(
    surfaceExposureChance(10, "flu") > surfaceExposureChance(120, "flu") &&
      surfaceExposureChance(200, "flu") === 0,
  );
  // Cover flu onset symptoms, rest healing, and higher sneeze energy drain.
  const incFlu = exposeToCold(DEFAULT_COLD, t0, 0, "flu");
  assert.ok(incFlu.symptomsAt !== null);
  const onset = stepCold(incFlu, incFlu.symptomsAt, 2, {
    moving: false,
    inBed: false,
  });
  assert.equal(onset.event, "symptoms");
  const restingFlu = stepCold(
    { ...flu, resting: true, endsAt: t0 + 100_000 },
    t0 + 1000,
    2,
    { moving: false, inBed: true },
  );
  assert.ok(
    restingFlu.cold.endsAt !== null && restingFlu.cold.endsAt < t0 + 100_000,
  );
  const sneezedFlu = markSneezed(flu, t0);
  assert.equal(sneezedFlu.energy, flu.energy - 4);
  // Voluntary severe-cold rest is allowed to stand up even at low energy.
  const tiredSevere = {
    ...startColdNow(DEFAULT_COLD, t0, "severe"),
    resting: true,
    energy: 10,
  };
  assert.equal(setResting(tiredSevere, false, t0).resting, false);
});

test("npcSneezeDue needs a sick NPC within reach once her cooldown has passed", () => {
  assert.equal(npcSneezeDue(false, true, 1, 10, 5), true);
  assert.equal(npcSneezeDue(false, false, 1, 10, 5), false);
  assert.equal(npcSneezeDue(false, true, SNEEZE_MAX_DIST + 0.01, 10, 5), false);
  assert.equal(npcSneezeDue(false, true, SNEEZE_MAX_DIST, 10, 5), true);
  assert.equal(npcSneezeDue(false, true, 1, 4, 5), false);
});

test("npcSneezeDue lets a forced sneeze reach any distance but not skip the cold", () => {
  assert.equal(npcSneezeDue(true, true, 40, 10, 9.5), true);
  assert.equal(npcSneezeDue(true, false, 40, 10, 9.5), false);
  assert.equal(npcSneezeDue(true, true, 40, 9, 9.5), false);
  assert.equal(npcSneezeDue(true, true, Infinity, 10, 9.5), true);
});

test("npcReachDist ignores NPCs on another floor", () => {
  assert.equal(npcReachDist(3, 0, 4), 5);
  assert.equal(npcReachDist(3, NPC_FLOOR_GAP, 4), 5);
  assert.equal(npcReachDist(0.1, NPC_FLOOR_GAP + 0.01, 0), Infinity);
  assert.equal(npcReachDist(0.1, -3, 0), Infinity);
});

test("crowdColdId is stable per room, seed and look, and distinguishes them", () => {
  const a = crowdColdId("club", 3, ["#94603f", "low-pony", "blouse"]);
  assert.equal(a, crowdColdId("club", 3, ["#94603f", "low-pony", "blouse"]));
  assert.match(a, /^crowd-club-3-[0-9a-z]+$/);
  assert.notEqual(a, crowdColdId("club", 4, ["#94603f", "low-pony", "blouse"]));
  assert.notEqual(a, crowdColdId("bar", 3, ["#94603f", "low-pony", "blouse"]));
  assert.notEqual(a, crowdColdId("club", 3, ["#94603f", "bob", "blouse"]));
  assert.match(crowdColdId("x", 0, []), /^crowd-x-0-/);
});

test("npcSneezeCooldown spreads NPCs over 25-44 s", () => {
  const seen = new Set<number>();
  for (let seed = -50; seed < 50; seed++) {
    const s = npcSneezeCooldown(seed);
    assert.ok(s >= 25 && s < 45, `seed ${seed} -> ${s}`);
    seen.add(s);
  }
  assert.ok(seen.size > 10);
});

test("npcCoughsInstead: sick NPCs cough ~30% of the time, flu ~45%", () => {
  assert.equal(npcCoughsInstead("mild", 0.29), true);
  assert.equal(npcCoughsInstead("mild", 0.3), false);
  assert.equal(npcCoughsInstead("severe", 0.29), true);
  assert.equal(npcCoughsInstead("flu", 0.44), true);
  assert.equal(npcCoughsInstead("flu", 0.45), false);
});

test("catchFromClouds rolls against each cloud in reach and stops at the first catch", () => {
  const cloud = (over: Partial<GermCloud> = {}): GermCloud => ({
    pos: [0, 0],
    createdAt: 1000,
    expiresAt: 61_000,
    radius: 2,
    peakChance: 0.5,
    severity: "mild",
    source: "sneeze",
    indoor: false,
    ...over,
  });
  const rolls: number[] = [];
  const roll = (v: number) => () => {
    rolls.push(v);
    return v;
  };
  // empty, masked or out of reach: no roll at all
  assert.equal(
    catchFromClouds([], 0, 0, 0, 2000, false, "npc-a", roll(0)),
    false,
  );
  assert.equal(
    catchFromClouds([cloud()], 0, 0, 0, 2000, true, "npc-a", roll(0)),
    false,
  );
  assert.equal(
    catchFromClouds([cloud()], 5, 0, 0, 2000, false, "npc-a", roll(0)),
    false,
  );
  assert.equal(
    catchFromClouds(
      [cloud({ fromId: "npc-a" })],
      0,
      0,
      0,
      2000,
      false,
      "npc-a",
      roll(0),
    ),
    false,
  );
  // a cloud over another floor (a ceiling between) is out of reach too
  assert.equal(
    catchFromClouds([cloud({ y: 0 })], 0, 4, 0, 2000, false, "npc-a", roll(0)),
    false,
  );
  assert.deepEqual(rolls, []);
  // a low roll catches; a high roll does not
  assert.equal(
    catchFromClouds([cloud()], 0, 0, 0, 2000, false, "npc-a", roll(0.01)),
    true,
  );
  assert.equal(
    catchFromClouds([cloud()], 0, 0, 0, 2000, false, "npc-a", roll(0.99)),
    false,
  );
  // the second cloud gets its own roll after the first misses
  rolls.length = 0;
  let n = 0;
  const seq = () => {
    n++;
    return n === 1 ? 0.99 : 0.001;
  };
  assert.equal(
    catchFromClouds(
      [cloud(), cloud({ pos: [0.5, 0] })],
      0,
      0,
      0,
      2000,
      false,
      "npc-a",
      seq,
    ),
    true,
  );
  assert.equal(n, 2);
});

test("a germ cloud keeps its sneezer's floor height, and reaches that floor only", () => {
  const params = {
    fromYaw: 0,
    now: 1000,
    severity: "mild",
    source: "sneeze",
    indoor: false,
    sneezerMasked: false,
  } as const;
  const old = createGermCloud({ ...params, fromPos: [0, 0] });
  const upstairs = createGermCloud({ ...params, fromPos: [0, 0], fromY: 4 });
  assert.ok(old && upstairs);
  assert.equal(old.y, undefined);
  assert.equal(upstairs.y, 4);
  // a cloud with no height reaches every floor, as before
  assert.equal(cloudOnFloor(old, 9), true);
  assert.equal(cloudOnFloor(upstairs, 4.5), true);
  assert.equal(cloudOnFloor(upstairs, 0), false);
});

test("npcColdId separates same-named NPCs in different venues", () => {
  assert.notEqual(
    npcColdId(npcKey("club", "Bartender")),
    npcColdId(npcKey("cafe", "Bartender")),
  );
});

test("clearImmunity drops only the immunity window", () => {
  const sick = {
    ...DEFAULT_COLD,
    immuneUntil: 5000,
    tissues: 3,
    masked: true,
  };
  const out = clearImmunity(sick);
  assert.equal(out.immuneUntil, null);
  assert.deepEqual({ ...out, immuneUntil: 5000 }, sick);
});

test("coldRoll falls back to 0.5 when global crypto is absent", () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", {
    value: undefined,
    configurable: true,
    writable: true,
  });
  try {
    assert.equal(coldRoll(), 0.5);
  } finally {
    if (desc) Object.defineProperty(globalThis, "crypto", desc);
  }
});

test("createGermCloud and germCloudChance reject invalid yaw, time, life, and radius", () => {
  assert.equal(
    createGermCloud({
      fromPos: [0, 0],
      fromYaw: Number.NaN,
      now: 1000,
      severity: "mild",
      source: "sneeze",
      indoor: false,
      sneezerMasked: false,
    }),
    null,
  );
  assert.equal(
    createGermCloud({
      fromPos: [0, 0],
      fromYaw: 0,
      now: Number.POSITIVE_INFINITY,
      severity: "mild",
      source: "cough",
      indoor: false,
      sneezerMasked: false,
    }),
    null,
  );
  const badLife: GermCloud = {
    severity: "mild",
    pos: [0, 0],
    radius: 2,
    createdAt: 1000,
    expiresAt: 1000,
    peakChance: 0.5,
    indoor: false,
    source: "sneeze",
  };
  assert.equal(germCloudChance(badLife, [0, 0], 1000, false), 0);
  assert.equal(
    germCloudChance(
      { ...badLife, expiresAt: 5000, radius: 0 },
      [0, 0],
      2000,
      false,
    ),
    0,
  );
});

test("coldStage, isForcedDown, feverLevel, and shouldSneeze handle edge phases and fallbacks", () => {
  const now = 1_000_000;
  // missing severity defaults to mild when infected/symptoms/ends windows are set
  const noSev = {
    ...DEFAULT_COLD,
    infectedAt: now - 20_000,
    severity: null,
    symptomsAt: now - 10_000,
    endsAt: now + 60_000,
  };
  assert.equal(coldStage(noSev, now), "mild");

  // resting with flu below WAKE_ENERGY forces down
  const flu = startColdNow(DEFAULT_COLD, now, "flu");
  assert.equal(
    isForcedDown({ ...flu, resting: true, energy: WAKE_ENERGY - 1 }, now + 1),
    true,
  );
  assert.equal(
    isForcedDown({ ...flu, resting: true, energy: WAKE_ENERGY }, now + 1),
    false,
  );

  // tapering phase lowers fever and slows sneezing
  const endsAt = flu.endsAt ?? now + 100_000;
  const symptomsAt = flu.symptomsAt ?? now;
  const taperingAt = symptomsAt + (endsAt - symptomsAt) * 0.9;
  assert.equal(symptomPhase(flu, taperingAt), "tapering");
  assert.ok(
    feverLevel(flu, taperingAt) <
      feverLevel(flu, symptomsAt + (endsAt - symptomsAt) * 0.5),
  );
  // Elapsed since symptomsAt exceeds scaled * 1.4, so sneezing is guaranteed
  assert.equal(
    shouldSneeze({ ...flu, lastSneezeAt: null }, taperingAt, () => 0.99),
    true,
  );
  assert.equal(
    shouldSneeze(
      { ...flu, lastSneezeAt: null, symptomsAt: null },
      taperingAt,
      () => 0.99,
    ),
    false,
  );

  // repeat exposure while sick escalates mild cold to severe and keeps valid end time
  const mild = startColdNow(DEFAULT_COLD, now, "mild");
  const exposed = exposeToCold(mild, now + 1000, 0.5, "severe");
  assert.equal(exposed.severity, "severe");
  assert.ok(exposed.endsAt !== null && exposed.endsAt > now);
});

test("care purchases return null when at cap or broke", () => {
  const fullDrops = { ...DEFAULT_COLD, coughDrops: COUGH_DROP_MAX };
  assert.equal(buyCoughDrops(fullDrops, 10_000), null);
  const fullPatches = { ...DEFAULT_COLD, feverPatches: FEVER_PATCH_MAX };
  assert.equal(buyFeverPatches(fullPatches, 10_000), null);
  assert.equal(buyFeverPatches(DEFAULT_COLD, 0), null);
  assert.equal(takeMedicine(DEFAULT_COLD, 1_000_000, 10_000), null);
});
