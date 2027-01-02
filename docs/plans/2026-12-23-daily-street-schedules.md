# Daily street schedules implementation plan

Status: done (PR #1385). The last box (draft PR and CI) was never ticked.

> **For agentic workers:** Use superpowers:executing-plans to implement the
> tasks in order, with test-first pure game rules.

**Goal:** Make street activity and staffed services follow the city clock.

**Architecture:** Pure schedule functions supply the current roster and service
availability. Existing UI, models, and session stores consume those decisions.

**Tech stack:** TypeScript, React, R3F, Node test runner, Playwright.

**Spec:** [Daily street schedules](../specs/2026-12-23-daily-street-schedules.md).

## Global constraints

Keep venues accessible, respect existing age gates, keep existing doll limits,
and use the shared city time and preview override. No new dependencies or
assets. Keep the low tier below 250 draws, 600,000 triangles and four lights.

## Review focus

- Weekly windows that cross midnight, including Sunday to Monday.
- Live schedule changes with an already-open purchase panel.
- Existing active transit rides and order sessions across closing time.
- Matching pedestrian eligibility in visible and collision rosters.
- Closed street fixtures remain solid and have no active staff or sound.

## Tasks

- [x] Test daily/weekly service windows and reopenings in
      `src/game/city/crowd/schedules.test.ts`. Implement `serviceOpen` and `nextOpening`
      in `schedules.ts`, using posted hours from the spec. Add a client clock read
      and subscription in `src/client/city/weather/daylight.ts`.
- [x] Test cohort activity at 8, 14, 18, 23 and 4 hours in
      `pedestrians.test.ts`. Implement eligibility in `pedestrians.ts` and its
      corresponding chat-group trough in `chatGroups.ts`. Preserve roster size,
      midday eligibility, pedestrian indices, collision and nearest selection.
- [x] Test bus rider activity by hour, repeat cycle and stop in
      `transit.test.ts`. Implement deterministic per-cycle `busRiderScheduled`
      and route it through `CityTransit.tsx`, maintaining the existing rider cap.
- [x] Test street-food opening boundaries and order/visibility checks in
      `vendors.test.ts`. Implement shared service predicates in `vendors.ts`;
      wire the render, sound and live counter checks in `StreetFood.tsx` and
      `foodVendors.ts`. Apply night-market schedule in `NightMarket.tsx`.
- [x] Test scheduled shop entry and live purchase guards. Implement closed
      status by physical counter source in `shopRequest.ts`/`ShopPanel.tsx`, add
      guards to `RecordsPanel.tsx`, `DealershipPanel.tsx`, `PiercingPanel.tsx`,
      and `WeedShopPanel.tsx`. Keep the catalog entry separate. Wire staffed
      new order starts through shared order session guards. Keep current games,
      owned item use, repairs and exits intact.
- [ ] Run all touched Node tests and targeted lint/format checks. Push draft
      PR, use CI for typecheck and browser tests, capture representative clock
      views and review. Resolve review threads and merge on green.
