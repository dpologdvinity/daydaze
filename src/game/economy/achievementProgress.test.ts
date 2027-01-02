// Achievement collection lifecycle and migration from existing gameplay evidence.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createDefaultSave, loadSave, serializeSave } from "../save.ts";
import {
  cleanAchievementProgress,
  refreshAchievements,
  recordAchievementGame,
  achievementRows,
  claimAchievement,
  equipAchievement,
  dismissAchievement,
  mergeAchievementProgress,
  verifiedAchievementStats,
  verifiedAchievementReward,
  withAccountAchievementClaims,
  cleanAchievementIds,
} from "./achievementProgress.ts";

test("real play, reload, reward and equip only earned badges once", () => {
  const save = createDefaultSave("Kai");
  const first = recordAchievementGame(save, "bowling", "S", false);
  assert.equal(first.achievements?.stats.gamesPlayed, 1);
  assert.equal(first.achievements?.stats.gradesS, 1);
  assert.equal(
    achievementRows(first.achievements).find((r) => r.id === "first-game")
      ?.earned,
    true,
  );
  const claimed = claimAchievement(first, "first-game", true);
  assert.equal(claimed.progression.xp.hustle, save.progression.xp.hustle + 10);
  assert.equal(claimAchievement(claimed, "first-game", true), claimed);
  assert.equal(equipAchievement(claimed, "games-1000"), claimed);
  const equipped = equipAchievement(claimed, "first-game");
  assert.equal(equipped.achievements?.equipped, "first-game");
  assert.deepEqual(
    loadSave(serializeSave(equipped), "Kai").achievements,
    equipped.achievements,
  );
  const dismissed = dismissAchievement(equipped, "first-game");
  assert.ok(dismissed.achievements?.seen.includes("first-game"));
  assert.equal(dismissAchievement(dismissed, "first-game"), dismissed);
  assert.equal(equipAchievement(equipped, null).achievements?.equipped, null);
});

test("legacy evidence gives existing firsts; private account rewards never add local XP", () => {
  const save = {
    ...createDefaultSave("Kai"),
    visited: ["plaza", "green-haze"] as const,
    bests: { bowling: 300, "wine-pour": 500 },
  };
  const current = refreshAchievements(
    { ...save, visited: [...save.visited] },
    false,
  );
  assert.equal(current.achievements?.stats.placesVisited, 1);
  assert.equal(current.achievements?.stats.gameVariety, 1);
  assert.equal(current.achievements?.stats.gamesPlayed, 1);
  const claimed = claimAchievement(current, "first-game", false);
  assert.equal(claimed, current);
  assert.deepEqual(claimed.progression, current.progression);
  assert.equal(claimAchievement(claimed, "first-game", false), claimed);
  assert.equal(
    recordAchievementGame(current, "wine-pour", "A", false),
    current,
  );
});

test("malformed storage, unknown claims and locked secrets remain private", () => {
  assert.equal(cleanAchievementProgress(null), undefined);
  const clean = cleanAchievementProgress({
    stats: { gamesPlayed: 1, gradesS: -5, gameVariety: Infinity },
    claimed: ["first-game", "first-game", "first-s", "bad"],
    seen: ["first-game", "bad"],
    equipped: "bad",
    lastDay: -1,
  });
  assert.ok(clean);
  assert.deepEqual(clean.claimed, ["first-game"]);
  assert.deepEqual(clean.seen, ["first-game"]);
  assert.equal(clean.equipped, null);
  assert.equal(clean.lastDay, 0);
  assert.equal(
    achievementRows(clean).find((r) => r.id === "secret-s")?.title,
    "???",
  );
});

test("karaoke grades, old and new check-ins, evidence ceilings and idempotent refresh", () => {
  const base = createDefaultSave("Kai");
  const legacy = refreshAchievements(
    {
      ...base,
      bests: { karaoke: 99999 },
      streak: { ...base.streak, days: [1, 2], last: 2 },
    },
    false,
  );
  assert.equal(legacy.achievements?.stats.karaokeSongs, 1);
  assert.equal(legacy.achievements?.stats.daysPlayed, 2);
  assert.equal(refreshAchievements(legacy, false), legacy);
  const high = recordAchievementGame(legacy, "karaoke", "S", false);
  const low = recordAchievementGame(high, "karaoke", "C", false);
  assert.equal(low.achievements?.stats.karaokeSongs, 3);
  assert.equal(low.achievements?.stats.karaokeHighScores, 2);
  assert.equal(
    refreshAchievements({ ...low, streak: { ...low.streak, last: 3 } }, false)
      .achievements?.stats.daysPlayed,
    3,
  );
  assert.equal(
    recordAchievementGame(base, "wine-pour", "S", true).achievements?.stats
      .gamesPlayed,
    1,
  );
  const ceiling = cleanAchievementProgress({
    stats: { gamesPlayed: 1e20, chatsHad: 90 },
    lastDay: 23,
    equipped: "first-game",
    accountClaims: ["first-game", "unknown", "first-game"],
  });
  assert.ok(ceiling);
  assert.equal(ceiling.stats.gamesPlayed, 1e6);
  assert.equal(ceiling.stats.chatsHad, 0);
  assert.equal(ceiling.lastDay, 23);
  assert.equal(ceiling.equipped, "first-game");
  assert.deepEqual(ceiling.accountClaims, ["first-game"]);
  assert.equal(dismissAchievement(base, "first-game"), base);
  assert.equal(equipAchievement(base, "first-game"), base);
  assert.equal(claimAchievement(base, "first-game", true), base);
});

test("server verification and same-player merge keep receipts independent of local claims", () => {
  const base = createDefaultSave("Kai");
  const evidence = verifiedAchievementStats(
    { bowling: 300, karaoke: 99999, "wine-pour": 600 },
    ["plaza", "plaza", "green-haze"],
  );
  assert.equal(evidence.gamesPlayed, 2);
  assert.equal(evidence.placesVisited, 1);
  assert.equal(evidence.karaokeSongs, 1);
  assert.deepEqual(verifiedAchievementReward(evidence, "first-game"), {
    ladder: "hustle",
    xp: 10,
  });
  assert.equal(verifiedAchievementReward(evidence, "games-10"), null);
  assert.deepEqual(cleanAchievementIds(["first-game", "first-game", null]), [
    "first-game",
  ]);
  const earned = recordAchievementGame(base, "bowling", "S", false);
  const claimed = claimAchievement(earned, "first-game", true);
  const account = withAccountAchievementClaims(earned, ["first-game"]);
  assert.equal(withAccountAchievementClaims(account, ["first-game"]), account);
  assert.equal(
    achievementRows(account.achievements, false).find(
      (r) => r.id === "first-game",
    )?.claimed,
    true,
  );
  assert.equal(mergeAchievementProgress(base, base, true), base);
  const merged = mergeAchievementProgress(base, claimed, true);
  assert.equal(merged.progression.xp.hustle, claimed.progression.xp.hustle);
  assert.equal(mergeAchievementProgress(merged, claimed, true), merged);
  assert.deepEqual(
    mergeAchievementProgress(earned, account, false).achievements
      ?.accountClaims,
    ["first-game"],
  );
});

test("journal records fill real harvest, species, and secret progress without inventing activity counts", () => {
  const base = createDefaultSave("Kai");
  const save = refreshAchievements(
    {
      ...base,
      farm: { ...base.farm, mastery: { tomato: { harvests: 25, rare: 1 } } },
      fishJournal: { boardwalk: { Pompano: 2.1 }, marina: { Sardine: 0.2 } },
      secretChains: { steps: { lantern: 1 }, keepsakes: [] },
    },
    false,
  );
  assert.equal(save.achievements?.stats.cropsHarvested, 25);
  assert.equal(save.achievements?.stats.fishSpecies, 2);
  assert.equal(save.achievements?.stats.secretsFound, 1);
  assert.equal(
    achievementRows(save.achievements).find((r) => r.id === "secret-1")?.title,
    "Curious",
  );
});
