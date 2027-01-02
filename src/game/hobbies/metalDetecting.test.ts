// Tests for metal detecting and buried city treasures: reachable beach/park
// sites, deterministic daily rotation, non-audio proximity signals, 3-probe
// skill-based digging, cooldown/anti-replay guards, legacy save validation,
// profile-safe merging, museum donation eligibility and hobby milestones.
import assert from "node:assert/strict";
import test from "node:test";
import { isBlocked, clampToArea } from "../area.ts";
import { pointInPolygon } from "../core/walk.ts";
import { BUILDINGS, CITY_AREA, CITY_SURFACES } from "../city/layout.ts";
import { neighborhoodAt } from "../city/cells.ts";
import { PARK } from "../city/park/park.ts";
import {
  adoptStoredSave,
  createDefaultSave,
  loadSave,
  serializeSave,
} from "../save.ts";
import { payHobbyMilestones } from "../progression/activities.ts";
import {
  donateItem,
  eligibleMuseumItems,
  mergeMuseumDonations,
  museumItem,
} from "./museumDonations.ts";
import {
  activeSitesForDay,
  claimDetector,
  cleanMetalDetecting,
  createDigSession,
  DETECTOR_RANGE,
  DIG_REACH,
  DIG_SITES,
  DIG_STEPS,
  digSweetSpot,
  emptyMetalDetecting,
  evaluateDigProbe,
  mergeMetalDetecting,
  probeDig,
  recoverTreasure,
  signalFor,
  SITE_COOLDOWN_MS,
  siteCooldownRemainingMs,
  TREASURE_XP,
  TREASURES,
  treasureById,
} from "./metalDetecting.ts";

test("catalog holds 16 distinct treasures across 4 categories", () => {
  assert.equal(TREASURES.length, 16);
  assert.equal(new Set(TREASURES.map((t) => t.id)).size, 16);
  assert.equal(new Set(TREASURES.map((t) => t.title)).size, 16);
  assert.deepEqual(
    new Set(TREASURES.map((t) => t.category)),
    new Set(["coin", "trinket", "jewelry", "artifact"]),
  );
  for (const t of TREASURES) {
    assert.equal(treasureById(t.id), t);
    assert.ok(t.terrain === "beach" || t.terrain === "park");
    assert.ok(
      t.condition === "any" ||
        t.condition === "clear" ||
        t.condition === "rain" ||
        t.condition === "night",
    );
  }
  assert.equal(treasureById("no-such-treasure"), undefined);
});

test("every designated beach and park dig site is outdoors and reachable", () => {
  assert.equal(DIG_SITES.length, 12);
  assert.equal(DIG_SITES.filter((s) => s.terrain === "beach").length, 6);
  assert.equal(DIG_SITES.filter((s) => s.terrain === "park").length, 6);
  assert.equal(new Set(DIG_SITES.map((s) => s.id)).size, 12);
  for (const site of DIG_SITES) {
    assert.deepEqual(clampToArea(CITY_AREA, site.position), site.position);
    assert.equal(isBlocked(CITY_AREA, site.position), false, site.id);
    assert.ok(
      !BUILDINGS.some((b) => pointInPolygon(b.footprint, site.position)),
      site.id,
    );
    assert.ok(
      !CITY_SURFACES.some(
        (s) => s.kind === "road" && pointInPolygon(s.polygon, site.position),
      ),
      site.id,
    );
    if (site.terrain === "beach") {
      assert.equal(neighborhoodAt(site.position), "beachside", site.id);
    } else {
      assert.equal(neighborhoodAt(site.position), "uptown", site.id);
      assert.ok(
        site.position[0] > PARK.x0 &&
          site.position[0] < PARK.x1 &&
          site.position[1] > PARK.z0 &&
          site.position[1] < PARK.z1,
        site.id,
      );
    }
  }
});

test("daily rotation is deterministic and varies with day and conditions", () => {
  const dayA1 = activeSitesForDay(100, "clear");
  const dayA2 = activeSitesForDay(100, "clear");
  assert.deepEqual(dayA1, dayA2);
  assert.equal(dayA1.length, 6);
  assert.equal(dayA1.filter((s) => s.site.terrain === "beach").length, 3);
  assert.equal(dayA1.filter((s) => s.site.terrain === "park").length, 3);

  const differentDays = new Set(
    Array.from({ length: 14 }, (_, i) =>
      activeSitesForDay(100 + i, "clear")
        .map((entry) => `${entry.site.id}:${entry.treasure.id}`)
        .join(","),
    ),
  );
  assert.ok(differentDays.size > 5);

  const rainPool = new Set(
    Array.from({ length: 20 }, (_, i) =>
      activeSitesForDay(200 + i, "rain").map((entry) => entry.treasure.id),
    ).flat(),
  );
  const nightPool = new Set(
    Array.from({ length: 20 }, (_, i) =>
      activeSitesForDay(200 + i, "night").map((entry) => entry.treasure.id),
    ).flat(),
  );
  assert.ok(rainPool.size > 0);
  assert.ok(nightPool.size > 0);
  const allLoot = new Set(
    Array.from({ length: 60 }, (_, i) =>
      (["clear", "rain", "night"] as const).flatMap((condition) =>
        activeSitesForDay(200 + i, condition).map((entry) => entry.treasure.id),
      ),
    ).flat(),
  );
  assert.equal(allLoot.size, TREASURES.length);
  // Negative/NaN day falls back deterministically to day 0.
  assert.deepEqual(
    activeSitesForDay(Number.NaN, "any"),
    activeSitesForDay(0, "any"),
  );
  assert.deepEqual(activeSitesForDay(-5, "any"), activeSitesForDay(0, "any"));
});

test("claimDetector is free and idempotent", () => {
  const fresh = emptyMetalDetecting();
  assert.equal(fresh.detectorOwned, false);
  const claimed = claimDetector(fresh);
  assert.equal(claimed.detectorOwned, true);
  assert.equal(claimDetector(claimed), claimed);
});

test("signalFor provides accessible non-audio bands, bearings, and silence rules", () => {
  const active = activeSitesForDay(10, "clear");
  const first = active[0];
  assert.ok(first);
  const now = 1_000_000;

  // Unowned detector stays silent.
  assert.equal(
    signalFor(first.site.position, active, emptyMetalDetecting(), now).band,
    "none",
  );

  const owned = claimDetector(emptyMetalDetecting());
  // Directly on target.
  const target = signalFor(first.site.position, active, owned, now);
  assert.equal(target.band, "target");
  assert.equal(target.strength, 1);
  assert.equal(target.bearing, "HERE");
  assert.equal(target.inReach, true);
  assert.equal(target.siteId, first.site.id);
  assert.equal(target.beepIntervalMs, 120);

  // Offset north (+z from site -> target is N, smaller z).
  const north = signalFor(
    [first.site.position[0], first.site.position[1] + 4],
    active,
    owned,
    now,
  );
  assert.equal(north.bearing, "N");
  assert.equal(north.inReach, false);
  assert.equal(north.band, "strong");
  assert.ok(north.beepIntervalMs !== null && north.beepIntervalMs > 120);

  // Offset south-west (east and north of site -> SW).
  const sw = signalFor(
    [first.site.position[0] + 10, first.site.position[1] - 10],
    active,
    owned,
    now,
  );
  assert.equal(sw.bearing, "SW");
  assert.ok(sw.band === "warm" || sw.band === "faint");

  // Offset east, south, west, NE, NW, SE bearings.
  assert.equal(
    signalFor(
      [first.site.position[0] - 5, first.site.position[1]],
      active,
      owned,
      now,
    ).bearing,
    "E",
  );
  assert.equal(
    signalFor(
      [first.site.position[0] + 5, first.site.position[1]],
      active,
      owned,
      now,
    ).bearing,
    "W",
  );
  assert.equal(
    signalFor(
      [first.site.position[0], first.site.position[1] - 5],
      active,
      owned,
      now,
    ).bearing,
    "S",
  );
  assert.equal(
    signalFor(
      [first.site.position[0] - 5, first.site.position[1] + 5],
      active,
      owned,
      now,
    ).bearing,
    "NE",
  );
  assert.equal(
    signalFor(
      [first.site.position[0] + 5, first.site.position[1] + 5],
      active,
      owned,
      now,
    ).bearing,
    "NW",
  );
  assert.equal(
    signalFor(
      [first.site.position[0] - 5, first.site.position[1] - 5],
      active,
      owned,
      now,
    ).bearing,
    "SE",
  );

  // Just inside max range => faint.
  const faint = signalFor(
    [first.site.position[0] + DETECTOR_RANGE - 1, first.site.position[1]],
    active,
    owned,
    now,
  );
  assert.equal(faint.band, "faint");
  assert.ok(faint.beepIntervalMs !== null && faint.beepIntervalMs >= 800);

  // Out of range => none.
  const far = signalFor([10_000, 10_000], active, owned, now);
  assert.equal(far.band, "none");
  assert.equal(far.strength, 0);
  assert.equal(far.beepIntervalMs, null);
  assert.equal(far.siteId, null);

  // Site on cooldown is skipped by detector signal.
  const cooled = {
    ...owned,
    siteCooldowns: { [first.site.id]: now },
  };
  assert.equal(
    signalFor(first.site.position, active, cooled, now + 1000).band,
    "none",
  );
});

test("3-probe skill-based dig evaluates sweet spots and requires 2 of 3 hits", () => {
  const session = createDigSession("beach-1", 42);
  assert.equal(session.step, 0);
  assert.equal(session.hits, 0);
  assert.equal(session.misses, 0);
  assert.equal(session.status, "active");

  const spot0 = digSweetSpot(session, 0);
  assert.ok(spot0.min >= 0 && spot0.max <= 1 && spot0.max > spot0.min);
  assert.equal(evaluateDigProbe((spot0.min + spot0.max) / 2, spot0), "hit");
  assert.equal(evaluateDigProbe(0.999, spot0), "miss");
  assert.equal(evaluateDigProbe(Number.NaN, spot0), "miss");

  // 2 hits then 1 miss -> success at step 2 (early win on 2 hits).
  const afterHit1 = probeDig(session, (spot0.min + spot0.max) / 2);
  assert.equal(afterHit1.hits, 1);
  assert.equal(afterHit1.status, "active");
  const spot1 = digSweetSpot(afterHit1, 1);
  const afterMiss = probeDig(afterHit1, spot1.min > 0.5 ? 0.01 : 0.99);
  assert.equal(afterMiss.misses, 1);
  assert.equal(afterMiss.status, "active");
  const spot2 = digSweetSpot(afterMiss, 2);
  const afterHit2 = probeDig(afterMiss, (spot2.min + spot2.max) / 2);
  assert.equal(afterHit2.hits, 2);
  assert.equal(afterHit2.status, "succeeded");
  // Extra probe after completion is ignored.
  assert.equal(probeDig(afterHit2, 0.5), afterHit2);

  // 2 misses -> failed.
  const f1 = probeDig(session, spot0.min > 0.5 ? 0.01 : 0.99);
  const fSpot1 = digSweetSpot(f1, 1);
  const f2 = probeDig(f1, fSpot1.min > 0.5 ? 0.01 : 0.99);
  assert.equal(f2.status, "failed");
  assert.equal(probeDig(f2, 0.5), f2);
  assert.equal(DIG_STEPS, 3);
});

test("recoverTreasure enforces ownership, active site, reach, and cooldown", () => {
  const active = activeSitesForDay(5, "clear");
  const first = active[0];
  assert.ok(first);
  const inactive = DIG_SITES.find(
    (s) => !active.some((a) => a.site.id === s.id),
  );
  assert.ok(inactive);
  const now = 5_000_000;
  const fresh = emptyMetalDetecting();

  // Unowned detector.
  assert.equal(
    recoverTreasure(fresh, first.site.id, first.site.position, active, now)
      .state,
    fresh,
  );

  const owned = claimDetector(fresh);
  // Inactive site for today.
  assert.equal(
    recoverTreasure(owned, inactive.id, inactive.position, active, now).state,
    owned,
  );
  // Out of reach.
  assert.equal(
    recoverTreasure(
      owned,
      first.site.id,
      [first.site.position[0] + DIG_REACH + 1, first.site.position[1]],
      active,
      now,
    ).state,
    owned,
  );
  // Invalid timestamps.
  assert.equal(
    recoverTreasure(
      owned,
      first.site.id,
      first.site.position,
      active,
      Number.NaN,
    ).state,
    owned,
  );
  assert.equal(
    recoverTreasure(owned, first.site.id, first.site.position, active, -1)
      .state,
    owned,
  );

  // Valid recovery.
  const ok = recoverTreasure(
    owned,
    first.site.id,
    first.site.position,
    active,
    now,
  );
  assert.equal(ok.treasure?.id, first.treasure.id);
  assert.equal(ok.isNew, true);
  assert.deepEqual(ok.state.journal, [first.treasure.id]);
  assert.equal(ok.state.totalDigs, 1);
  assert.equal(ok.state.siteCooldowns[first.site.id], now);
  assert.equal(
    siteCooldownRemainingMs(ok.state, first.site.id, now + 1000),
    SITE_COOLDOWN_MS - 1000,
  );

  // Repeat at same site before cooldown fails.
  const replay = recoverTreasure(
    ok.state,
    first.site.id,
    first.site.position,
    active,
    now + SITE_COOLDOWN_MS - 1,
  );
  assert.equal(replay.treasure, null);
  assert.equal(replay.state, ok.state);

  // After cooldown passes, site is diggable again; already-owned treasure marks isNew=false.
  const again = recoverTreasure(
    ok.state,
    first.site.id,
    first.site.position,
    active,
    now + SITE_COOLDOWN_MS,
  );
  assert.equal(again.treasure?.id, first.treasure.id);
  assert.equal(again.isNew, false);
  assert.equal(again.state.journal.length, 1);
  assert.equal(again.state.totalDigs, 2);
  assert.equal(siteCooldownRemainingMs(again.state, "unknown-site", now), 0);
  assert.equal(siteCooldownRemainingMs(again.state, first.site.id, -1), 0);
});

test("cleanMetalDetecting handles legacy and untrusted payloads", () => {
  assert.equal(cleanMetalDetecting(undefined), undefined);
  assert.equal(cleanMetalDetecting(null), undefined);
  assert.equal(cleanMetalDetecting("bad"), undefined);
  assert.equal(cleanMetalDetecting([]), undefined);

  const sampleId = TREASURES[0].id;
  const cleaned = cleanMetalDetecting({
    detectorOwned: true,
    journal: [sampleId, sampleId, "fake-treasure", 123],
    siteCooldowns: {
      "beach-1": 1000,
      "bad-site": 5000,
      "park-1": -10,
      "park-2": 1.5,
      "park-3": "nope",
    },
    totalDigs: 0, // raised to journal length (1)
  });
  assert.deepEqual(cleaned, {
    detectorOwned: true,
    journal: [sampleId],
    siteCooldowns: { "beach-1": 1000 },
    totalDigs: 1,
  });

  // Legacy save without metalDetecting keeps it omitted.
  const legacy = loadSave(
    JSON.stringify({ version: 1, name: "Legacy" }),
    "Legacy",
  );
  assert.equal(legacy.metalDetecting, undefined);
});

test("mergeMetalDetecting keeps base ref when unchanged and preserves cooldowns", () => {
  assert.equal(mergeMetalDetecting(undefined, undefined), undefined);
  const a = claimDetector(emptyMetalDetecting());
  assert.equal(mergeMetalDetecting(a, undefined), a);
  assert.equal(mergeMetalDetecting(undefined, a), a);
  assert.equal(mergeMetalDetecting(a, a), a);

  const t1 = TREASURES[0].id;
  const t2 = TREASURES[1].id;
  const base = {
    detectorOwned: true,
    journal: [t1],
    siteCooldowns: { "beach-1": 2000 },
    totalDigs: 1,
  };
  const incoming = {
    detectorOwned: false,
    journal: [t2, t1],
    siteCooldowns: { "beach-1": 1000, "park-1": 3000 },
    totalDigs: 2,
  };
  const merged = mergeMetalDetecting(base, incoming);
  assert.ok(merged);
  assert.equal(merged.detectorOwned, true);
  assert.deepEqual(merged.journal, [t1, t2]);
  assert.equal(merged.siteCooldowns["beach-1"], 2000);
  assert.equal(merged.siteCooldowns["park-1"], 3000);
  assert.equal(merged.totalDigs, 2);
});

test("treasures integrate with museum donations, hobby milestones, and profile-safe save merge", () => {
  const t1 = TREASURES[0];
  const t2 = TREASURES[1];
  const donationId = `treasure:${t1.id}`;
  assert.equal(museumItem(donationId)?.kind, "treasure");

  const save = createDefaultSave("Finder");
  // Cannot donate undiscovered treasure.
  assert.equal(donateItem(save, donationId), save);

  const discovered = {
    ...save,
    metalDetecting: {
      detectorOwned: true,
      journal: [t1.id],
      siteCooldowns: { "beach-1": 1000 },
      totalDigs: 1,
    },
  };
  assert.ok(
    eligibleMuseumItems(discovered).some((item) => item.id === donationId),
  );
  const withXp = payHobbyMilestones(discovered);
  assert.equal(withXp.progression.xp.hustle, TREASURE_XP);
  assert.equal(payHobbyMilestones(withXp), withXp);

  // Round-trip reload preserves metalDetecting and claims.
  const reloaded = loadSave(serializeSave(withXp), "Finder");
  assert.deepEqual(reloaded.metalDetecting, discovered.metalDetecting);
  assert.equal(payHobbyMilestones(reloaded), reloaded);

  // Donation awards Fame XP once.
  const donated = donateItem(reloaded, donationId);
  assert.ok(donated.donations.includes(donationId));
  const donatedXp = payHobbyMilestones(donated);
  assert.equal(donatedXp.progression.xp.fame, 20);
  assert.equal(donateItem(donatedXp, donationId), donatedXp);

  // Untrusted incoming save cannot forge a treasure donation without journal proof.
  const forged = { ...save, donations: [`treasure:${t2.id}`] };
  assert.equal(mergeMuseumDonations(save, forged), save);

  // Same profileId merges metalDetecting across tabs; different profileId replaces.
  const tabA = { ...discovered, profileId: "p_same" };
  const tabB = {
    ...save,
    profileId: "p_same",
    metalDetecting: {
      detectorOwned: true,
      journal: [t2.id],
      siteCooldowns: { "park-1": 5000 },
      totalDigs: 1,
    },
  };
  const adopted = adoptStoredSave(tabA, serializeSave(tabB), "Finder");
  assert.ok(adopted);
  assert.deepEqual(adopted.metalDetecting?.journal, [t2.id, t1.id].sort());
});

test("live conditions and a completed in-reach dig are required for recovery", async () => {
  const { detectorCondition, canContinueDig, recoverCompletedDig } =
    await import("./metalDetecting.ts");
  assert.equal(detectorCondition(12, 0, false), "clear");
  assert.equal(detectorCondition(23, 0, false), "night");
  assert.equal(detectorCondition(5, 0, false), "night");
  assert.equal(detectorCondition(2, 0.8, false), "rain");
  assert.equal(detectorCondition(12, 0.8, true), "clear");
  const active = activeSitesForDay(9, "night");
  const first = active[0];
  const state = claimDetector(emptyMetalDetecting());
  const now = 42;
  let dig = createDigSession(first.site.id, 7);
  assert.equal(
    canContinueDig(dig, first.site.position, active, state, now),
    true,
  );
  assert.equal(canContinueDig(dig, null, active, state, now), false);
  assert.equal(canContinueDig(dig, [0, 0], active, state, now), false);
  assert.equal(
    recoverCompletedDig(state, dig, first.site.position, active, now).treasure,
    null,
  );
  for (let i = 0; i < 2; i++) {
    const spot = digSweetSpot(dig, dig.step);
    dig = probeDig(dig, (spot.min + spot.max) / 2);
  }
  assert.equal(
    recoverCompletedDig(state, dig, null, active, now).treasure,
    null,
  );
  assert.equal(
    recoverCompletedDig(state, dig, [0, 0], active, now).treasure,
    null,
  );
  assert.equal(
    recoverCompletedDig(
      state,
      { ...dig, hits: 0 },
      first.site.position,
      active,
      now,
    ).treasure,
    null,
  );
  const found = recoverCompletedDig(
    state,
    dig,
    first.site.position,
    active,
    now,
  );
  assert.equal(found.treasure?.id, first.treasure.id);
  assert.equal(
    canContinueDig(dig, first.site.position, active, found.state, now),
    false,
  );
  assert.equal(
    recoverCompletedDig(found.state, dig, first.site.position, active, now)
      .treasure,
    null,
  );
});

test("malformed optional fields and stale identical journals merge without changes", () => {
  assert.equal(createDigSession("beach-1", Number.NaN).seed, 0);
  const empty = emptyMetalDetecting();
  assert.deepEqual(
    cleanMetalDetecting({ totalDigs: "bad", journal: "bad" }),
    empty,
  );
  const unclaimed = { ...empty, journal: [TREASURES[0].id], totalDigs: 1 };
  assert.equal(mergeMetalDetecting(unclaimed, unclaimed)?.detectorOwned, false);
  assert.equal(
    mergeMetalDetecting(unclaimed, {
      ...unclaimed,
      siteCooldowns: { bad: 1000 },
    }),
    unclaimed,
  );
});
