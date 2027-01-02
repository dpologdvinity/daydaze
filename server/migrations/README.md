# server/migrations

D1 (SQLite) schema migrations for the Worker, applied in filename order by Wrangler (`migrations_dir` in `../wrangler.jsonc`). `server/src/progressStore.test.ts` applies every file here to an in-memory SQLite, so the schema is tested against the real SQL.

## Files

| File                                   | What it does                                                                                                                             |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `0001_init.sql`                        | Accounts (`users`), cookie `sessions`, cloud `saves`, `blocks`, `reports` and `bans` (a ban matches a player id, an IP address, or both) |
| `0002_friends.sql`                     | `friend_requests`; two players are friends when each has asked the other                                                                 |
| `0003_progress.sql`                    | Server-owned `progress` per account, plus the `weekly_scores` and `weekly_xp` tables behind the weekly boards                            |
| `0004_progress_city.sql`               | `progress.city`: the last heist and chase slot each account joined, so a city event pays once                                            |
| `0005_progress_events_challenges.sql`  | `progress.events` and `progress.challenges`: the last club night attended and the daily challenges reached, so each pays its XP once     |
| `0006_progress_shifts.sql`             | `progress.shifts` and `progress.shift_at`: the shifts worked (full or half pay) and when the last was paid, so the server pays shift XP  |
| `0007_progress_lifts.sql`              | `progress.lifted`: the item ids lifted from shop counters, so each pays its Street XP once per account                                   |
| `0010_progress_courier.sql`            | `courier_contracts`: server-issued courier contracts so each delivery settles Street XP once per claim                                   |
| `0011_progress_shift_receipts.sql`     | `progress_shift_receipts`: account-scoped shift settlement receipts so retried shifts return their original outcome without double pay   |
| `0012_progress_courier_milestones.sql` | `courier_contracts`: server-observed pickup index, pickup timestamp, and drop completion timestamp for route-verified settlements        |
| `0013_session_expiry.sql`              | Indexes session expiration timestamps so session creation can purge expired rows                                                         |
| `0015_progress_achievement_claims.sql` | Server-owned receipts for verified achievement XP                                                                                        |

## Notes

- Add a new numbered file; never edit an applied migration.
- Apply locally with `npx wrangler d1 migrations apply DB --local --config server/wrangler.jsonc`. Remote migrations need the owner's approval.
