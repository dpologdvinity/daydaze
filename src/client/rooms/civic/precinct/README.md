# src/client/rooms/civic/precinct

- `patrolSession.ts`: the client session for a patrol shift (eight calls one at a time, four actions, a shift summary and pay, a short break between shifts). The rules are in `src/game/police/patrol.ts`.
- `PatrolPanel.tsx`: the call text, the action buttons and the pay slip; mounted by the HUD room panels (`src/client/ui/panels/RoomPanels.tsx`).

The room itself is [`../Precinct.tsx`](../Precinct.tsx).
