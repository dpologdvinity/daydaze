# src/game/progression

Local progression: levels, ladders, rank coins and titles, and the save updates
that pay them. The XP amounts per action are in the activity modules and
[`../economy/achievements.ts`](../economy/achievements.ts); signed-in accounts
also sync progress with the server (`src/net/client/progressSync.ts`). Pure
functions from one save to the next; unit tests sit beside each file.

## Files

| File                                         | What it does                                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `progression.ts` (+ `progression.test.ts`)   | Gentle levels, three permanent ladders (Street, Fame, Hustle), rank coins and earned titles. Stored XP is validated independently of the outer save.                   |
| `activities.ts` (+ `activities.test.ts`)     | Activity-to-ladder rewards as atomic save updates (shifts, visits, club nights, city events, lifting); claims share the save with the XP, so a reload cannot repay it. |
| `prizeRewards.ts`                            | Which ladder each scored game feeds, grade XP, and the pure score-grading and prize-commit steps the server shares.                                                    |
| `streakReward.ts` (+ `streakReward.test.ts`) | A daily-streak check-in as one atomic save update: the streak record, a milestone's coins and cosmetic, and its XP land together.                                      |
| `hobbyMilestones.ts` (+ test)                | The hobby milestones (crops, restorations, finds, donations) and the rules that merge hobby records across tabs, devices and the account.                              |
| `hobbyRewards.ts` (+ test)                   | Pays earned hobby milestones, re-grades merged score receipts and adopts the account's prize state.                                                                    |
| `hobbyHistory.ts` (+ test)                   | Trims and confirms the recent completion receipts kept until the account confirms them.                                                                                |
