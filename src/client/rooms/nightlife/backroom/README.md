# nightlife/backroom

The Back Room, a hidden East Village speakeasy on Nightlife Row.

- `build.ts`: shell, bar, booths, piano, bookcase door, chalkboard and framed
  list merged into one Kit; exports `SHELVES` (bottle shelf heights) and
  `HEIGHT`. The framed cocktail list is not tier-aware.
- `CardsPanel.tsx`: the Crazy Eights overlay; opens the shared card table
  against Odette. Mounted for the `back-room` room by
  [`ui/panels/RoomPanels.tsx`](../../../ui/panels/RoomPanels.tsx).

Layout comes from
[`src/game/venues/nightlife/backRoom.ts`](../../../../game/venues/nightlife/backRoom.ts).
Parent: [`../BackRoom.tsx`](../BackRoom.tsx). Back to
[nightlife](../README.md).
