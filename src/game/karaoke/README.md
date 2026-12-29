# src/game/karaoke

Pure Karaoke Loft logic: the room layout, the melody-lane game, duets, the songbook and its parser. There are no lyrics and no recordings; the game plays the melody on its own procedural band. The React room and UI are in `src/client/rooms/nightlife/karaoke/`; the songbook data is in [`book/`](book/README.md).

## Files

| File              | What it does                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `karaoke.ts`      | The room's layout: floor, stage, mic, booths, spawn, exit and the city door. Shared by `rooms.ts`, the seats and the client scene. |
| `karaokeGame.ts`  | The lane game: seeded charts, grading by tennis timing, points, score and streak.                                                  |
| `karaokeSongs.ts` | The songbook (core songs plus `book/`), the melody parser, `songChart` for a song's notes and `bandPlan` for the backing chords.   |
| `karaokeTypes.ts` | The `KaraokeSong` shape and the list of genres.                                                                                    |
| `karaokeDuet.ts`  | Duets over the `game` relay: line trading, per-part scores and the validated relay messages.                                       |
| `book/`           | The songbook split by family (American, classic, stage, tango, danzón, world). Every song is US public domain.                     |
