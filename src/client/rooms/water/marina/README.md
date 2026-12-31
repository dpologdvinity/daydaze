# water/marina

Starboard Marina and fishing, composed by [`../Marina.tsx`](../Marina.tsx).

- `session.ts`, `FishingPanel.tsx`: the reusable fishing game used by every
  fishing spot (marina, boardwalk, farm, forest, open water); the 3D bobber is
  [`../../shared/Fishing.tsx`](../../shared/Fishing.tsx).
- `fishJournalDesk.ts`: the bridge to the app-owned fishing journal.
- `JetSkiRace.tsx`, `JetSkiPanel.tsx`: the Harbor Run (the Speedway's race rules on
  the water).
- `Npcs.tsx`: the yacht club bartender, a dockhand, the party on a yacht deck and a
  regular on the benches.

Rules: [`src/game/minigames/fishing.ts`](../../../../game/minigames/fishing.ts) and
[`src/game/venues/water/marina.ts`](../../../../game/venues/water/marina.ts).
