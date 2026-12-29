# nightlife/karaoke

The Karaoke Loft, a Koreatown-style singing room up the stair off Bassline
Alley.

- `build.ts`: acoustic fabric and mirror walls, ceiling grid, stage deck, plum
  banquettes with low tables, drinks cart, sconces and signs merged into one
  Kit; exports `CART_AT`, `X`, `BACK`, `HEIGHT` and `TABLE_X`.
- `session.ts`: the `karaoke` store: pick a song (`songPick`), count in on the
  band's clock (`start`, `tick`), grade each note (`singOn`), duets
  (`startDuet`) and the prize-desk award. All times are seconds.
- `KaraokePanel.tsx`: the mic panel: songbook, score, call, three sing buttons
  (or J, K, L) and online duet invites; also drives `tick()` each frame.
- `Stage.tsx`: the 3D side: the doll walks to the mic, the big screen shows
  the note lanes, hits burst and flash, and a streak makes the crowd cheer.
- `Npcs.tsx`: Marisol the host, Jo the server (her tap calls `onDrink`), Bel
  and two dancing friends who cheer on a streak.

Songs and rules come from
[`src/game/karaoke/`](../../../../game/karaoke/). Parent:
[`../Karaoke.tsx`](../Karaoke.tsx). Back to [nightlife](../README.md).
