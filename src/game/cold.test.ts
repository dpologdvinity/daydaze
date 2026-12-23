// Colds: NPC prevalence, sneeze-cone transmission, mask protection,
// incubation, severity, energy drain, forced rest/pass-out, and care actions.
import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_COLD,
  INCUBATION_MIN_MS,
  MEDICINE_COST,
  SNEEZE_MAX_DIST,
  WAKE_ENERGY,
  coldPaceMultiplier,
  coldRoll,
  coldStage,
  drinkForCold,
  exposeToCold,
  isForcedDown,
  npcHasCold,
  setResting,
  shouldSneeze,
  sneezeInfectionChance,
  startColdNow,
  stepCold,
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

  const exposed = exposeToCold(DEFAULT_COLD, 1000, 0, 0.9);
  assert.equal(coldStage(exposed, 1000), "incubating");
  assert.equal(coldStage(exposed, 1000 + INCUBATION_MIN_MS - 1), "incubating");
  assert.equal(coldStage(exposed, 1000 + INCUBATION_MIN_MS), "mild");
});

test("mild cold resolves on its own and faster with care", () => {
  const t0 = 10_000;
  const sick = startColdNow(DEFAULT_COLD, t0, "mild");
  assert.equal(coldStage(sick, t0), "mild");

  const hydrated = drinkForCold(sick, t0);
  assert.ok((hydrated.endsAt ?? 0) < (sick.endsAt ?? 0));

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

test("severe cold drains energy, forces rest, and passing out at 0 recovers after resting", () => {
  const t0 = 50_000;
  const severe = { ...startColdNow(DEFAULT_COLD, t0, "severe"), energy: 16 };
  const forced = stepCold(severe, t0 + 2000, 2, { moving: true, inBed: false });
  assert.equal(forced.event, "forced-rest");
  assert.equal(forced.cold.resting, true);
  assert.equal(isForcedDown(forced.cold, t0 + 2000), true);
  // Cannot stand up while forced down and low on energy.
  assert.equal(setResting(forced.cold, false, t0 + 2000).resting, true);

  // Running out of energy causes pass-out.
  const almostOut = {
    ...startColdNow(DEFAULT_COLD, t0, "severe"),
    energy: 0.5,
  };
  const out = stepCold(almostOut, t0 + 1000, 1, {
    moving: false,
    inBed: false,
  });
  assert.equal(out.event, "passed-out");
  assert.equal(out.cold.passedOut, true);
  assert.equal(out.cold.resting, true);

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
