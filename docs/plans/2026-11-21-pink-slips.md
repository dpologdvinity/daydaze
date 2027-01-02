# Pink-slip races implementation plan

Status: done (PR #507).

**Goal:** Add an NPC pink-slip race to the Speedway, with durable car stakes.

**Architecture:** Keep wager validation in pure game logic. The App owns the
saved garage and synchronously persists the wager before requesting a race;
the Speedway scene reports a finish, while a reload or early exit forfeits it.
Render road cars on the existing oval and expose the entry in its panel.

**Spec:** docs/specs/2026-11-21-speedway-pink-slips.md

1. Test stake eligibility, settlement and invalid inputs; implement pure rules.
2. Connect an entry panel to App-owned garage state and persist the stake before
   starting. Ensure exit and reload forfeit, and the parked car is invalidated.
3. Run a two-car oval race using the chosen road cars; render the cars and
   settle exactly once on finish. Expose a clear result and night availability.
4. Test the flow, run the full suite and required checks, inspect screenshots,
   then open and maintain the PR through merge.
