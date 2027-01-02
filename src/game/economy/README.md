# src/game/economy

Pure rules for coins, wallets, prizes, shifts, careers, contracts, challenges,
shops, holdings, inventory, orders, collections, achievements, records, vending,
and daily streaks. No React or three.js imports; unit tests sit beside each
module as `*.test.ts`. Saves clean their economy fields through the `clean*`
validators here (see `../save.ts`).

## Modules

| File                                                              | What it does                                                                         |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `wallet.ts`                                                       | Coin balance validation and the starting amount.                                     |
| `prizes.ts`                                                       | Minigame prize tiers, personal bests and payouts.                                    |
| `shifts.ts`                                                       | Paid shifts worked, per job.                                                         |
| `careers.ts`                                                      | Career ranks derived from lifetime shifts, raises and promotions.                    |
| `contractRewards.ts`                                              | Guest contract XP and normal prize settlement in one save transition.                |
| `contractSession.ts`                                              | Persistent opt-in offers, activity history and reachable destinations.               |
| `contracts.ts`                                                    | The contracts board: seeded picks, goals and XP per ladder.                          |
| `challenges.ts`                                                   | Daily challenges and the day counter.                                                |
| `shop.ts`                                                         | Shop catalog, prices, purchases and worn-item gating.                                |
| `holdings.ts`                                                     | Owned properties and businesses: income over time, upgrades, staff.                  |
| `inventory.ts`                                                    | The 18+ pouch, strain collection and the daily gift.                                 |
| `orders.ts`                                                       | Order tickets for service minigames.                                                 |
| `collections.ts`                                                  | Closet sets, visited places and set rewards.                                         |
| `consign.ts`, `consignSync.ts`                                    | Gallery consignment of fired pots and the daily ledger.                              |
| `achievementCatalog.ts`, `achievementTypes.ts`, `achievements.ts` | Achievement catalog, shared types, and the stats engine (not wired to the save yet). |
| `records.ts`                                                      | Records bought at Vinyl Vault.                                                       |
| `vending.ts`                                                      | Vending machine stock and purchases.                                                 |
| `streak.ts`, `streakCalendar.ts`, `streakSave.ts`                 | The daily streak, its calendar and its save shape.                                   |
