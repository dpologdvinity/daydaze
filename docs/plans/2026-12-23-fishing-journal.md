# Fishing journal implementation plan

Status: done (PR #1382, issue #1370). The boxes below were never ticked after the merge.

Paths since moved (now ...): `src/game/fishing.ts` is `src/game/minigames/fishing.ts`; `src/game/fishJournal.test.ts` is under `src/game/hobbies/`; `src/client/rooms/marina/` is `src/client/rooms/water/marina/`; `src/client/ui/Collections.tsx` is `src/client/ui/panels/Collections.tsx`.

**Goal:** give every water a species checklist and personal records.

**Architecture:** the pure fishing catalog and journal helper define valid
records, progress and odds. The existing App save owns the record. The fishing
session reports landings to App and the existing Collections panel reads its
saved record.

**Spec:** [Hobbies and collections](../specs/2026-12-23-hobbies-and-collections.md).

## Tasks

- [ ] Extend `src/game/save.test.ts` for old saves, round-trips and malformed
      species and weights; watch the tests fail before implementing the field.
- [ ] In `src/game/fishJournal.test.ts`, exercise true landings, duplicates,
      records, missed fish and rare odds across all five spots. Implement
      `recordFish`, `cleanFishJournal`, `fishProgress` and `fullCastOdds`,
      adding reachable rare species in `src/game/fishing.ts`.
- [ ] Wire the landing in `src/client/rooms/marina/session.ts` through a
      save-owned callback in App. Keep the record if the session is interrupted,
      and do not repeat a completion reward. Exercise this in `session.test.ts`.
- [ ] Add the fishing page to `src/client/ui/Collections.tsx` and current
      water progress in `FishingPanel.tsx`. Exercise saved records and the
      journal in the browser collections test and review the new journal shot.
- [ ] Run the focused unit tests, verify the full suite in CI and review
      current-head screenshots before landing #1370.
