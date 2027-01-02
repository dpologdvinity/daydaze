// Local guest completion claims are distinct from attendance and survive save
// reloads and same-profile merges without paying a slot twice.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
  adoptStoredSave,
} from "../../save.ts";
import {
  cleanChallengeJournal,
  recordGuestChallenge,
  mergeChallengeJournal,
} from "./challengeJournal.ts";
import type { CompletedChallenge } from "./challenges.ts";

const run: CompletedChallenge = {
  state: "completed",
  kind: "flashmob",
  slot: 1000,
  started: 100,
  deadline: 120,
  preview: false,
  step: 4,
  score: 8,
  faults: 0,
  nextAt: 116,
  qualified: true,
  completedAt: 117,
};

test("only qualified live guest completions claim coins once per occurrence", () => {
  const base = { ...createDefaultSave("Player"), profileId: "profile-1" };
  const claimed = recordGuestChallenge(base, run);
  assert.equal(claimed.coins, base.coins + 15);
  assert.equal(claimed.progression, base.progression);
  assert.equal(recordGuestChallenge(claimed, run), claimed);
  assert.equal(recordGuestChallenge(claimed, { ...run, slot: 999 }), claimed);
  assert.equal(recordGuestChallenge(base, { ...run, preview: true }), base);
  assert.equal(recordGuestChallenge(base, { ...run, qualified: false }), base);
  assert.equal(recordGuestChallenge(base, { ...run, score: 99 }), base);
  const reloaded = loadSave(serializeSave(claimed), "Player");
  assert.deepEqual(reloaded.cityChallenges, claimed.cityChallenges);
  assert.equal(recordGuestChallenge(reloaded, run), reloaded);
});

test("journal cleaning and same-profile merge reject malformed or duplicate claims", () => {
  assert.equal(cleanChallengeJournal(null), undefined);
  assert.equal(
    cleanChallengeJournal({ flashmob: [{ slot: -1, score: 8, faults: 0 }] }),
    undefined,
  );
  const valid = { slot: 1000, score: 8, faults: 0 };
  assert.deepEqual(
    cleanChallengeJournal({
      flashmob: [valid, valid, { slot: 1001, score: 100, faults: 0 }],
      celebrity: "bad",
      invalid: [valid],
    }),
    { flashmob: [valid] },
  );
  const base = { ...createDefaultSave("Player"), profileId: "profile-1" };
  const a = recordGuestChallenge(base, run);
  const b = recordGuestChallenge(base, {
    ...run,
    kind: "blackout",
    score: 3,
    step: 3,
  });
  const combined = mergeChallengeJournal(a.cityChallenges, b.cityChallenges);
  assert.equal(combined.coins, 20);
  assert.equal(
    mergeChallengeJournal(combined.journal, b.cityChallenges).coins,
    0,
  );
  const stored = adoptStoredSave(b, serializeSave(a), "Player", true);
  assert.ok(stored);
  assert.equal(stored.coins, base.coins + 35);
  assert.deepEqual(stored.cityChallenges, combined.journal);
  assert.equal(
    adoptStoredSave(b, serializeSave(a), "Player", false)?.coins,
    a.coins,
  );
  assert.equal(
    adoptStoredSave(
      b,
      serializeSave({ ...a, profileId: "other" }),
      "Player",
      true,
    )?.coins,
    a.coins,
  );
});

test("bounded history keeps latest slots and ignores a pruned stale receipt", () => {
  const base = createDefaultSave("Player");
  let save = base;
  for (let slot = 1000; slot < 1010; slot++)
    save = recordGuestChallenge(save, { ...run, slot });
  assert.equal(save.cityChallenges?.flashmob?.length, 8);
  assert.equal(save.cityChallenges?.flashmob?.[0]?.slot, 1009);
  assert.equal(save.cityChallenges?.flashmob?.at(-1)?.slot, 1002);
  assert.equal(recordGuestChallenge(save, run), save);
  const stale = recordGuestChallenge(base, run);
  assert.equal(
    mergeChallengeJournal(save.cityChallenges, stale.cityChallenges).coins,
    0,
  );
  const malformed = [
    null,
    { slot: 3 },
    { slot: "3", score: 8, faults: 0 },
    { slot: 3, score: "8", faults: 0 },
    { slot: 3, score: 3, faults: 0 },
    { slot: 3, score: 8, faults: "0" },
    { slot: 3, score: 8, faults: 5 },
    { slot: 3, score: 8, faults: -1 },
    { slot: 3.5, score: 8, faults: 0 },
  ];
  assert.equal(cleanChallengeJournal({ flashmob: malformed }), undefined);
  assert.equal(recordGuestChallenge(base, { ...run, step: 1 }), base);
  assert.equal(
    recordGuestChallenge(base, { ...run, completedAt: run.deadline }),
    base,
  );
  assert.equal(mergeChallengeJournal(undefined, undefined).journal, undefined);
});

test("validated receipts sort and merge different slots of one challenge", () => {
  const old = { slot: 1000, score: 4, faults: 2 };
  const recent = { slot: 1001, score: 6, faults: 1 };
  assert.deepEqual(cleanChallengeJournal({ flashmob: [old, recent] }), {
    flashmob: [recent, old],
  });
  const merged = mergeChallengeJournal(
    { flashmob: [recent] },
    { flashmob: [old] },
  );
  assert.deepEqual(merged.journal, { flashmob: [recent, old] });
  assert.equal(merged.coins, 15);
});
