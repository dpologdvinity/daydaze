# nightlife/cellar

The Cellar 214 wine-pouring minigame: hold to pour five glasses to the line.
At 13+ the wines are juices (wording and names come from the pure rules).

- `session.ts`: the `cellar` store (flight state and the timed hold) over the
  pure rules in
  [`src/game/minigames/winePour.ts`](../../../../game/minigames/winePour.ts);
  `start`, `hold`, `release`, `leave` and `levelNow`. Finishing a flight pays
  the prize desk.
- `PourPanel.tsx`: the hold-to-pour overlay (Space or the button; wording
  differs by age tier). Mounted for the `wine-bar` room by
  [`ui/panels/RoomPanels.tsx`](../../../ui/panels/RoomPanels.tsx).

Room scene (draws the glass that fills as you pour):
[`../WineBar.tsx`](../WineBar.tsx). Back to [nightlife](../README.md).
