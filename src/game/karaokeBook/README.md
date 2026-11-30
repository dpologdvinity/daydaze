# src/game/karaokeBook

The Karaoke Loft's songbook data, split by family. [`../karaokeSongs.ts`](../karaokeSongs.ts) imports these parts and builds the full songbook.

## Files

| File         | What it does                                                                                                               |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `america.ts` | American songs: spirituals and gospel, old-time and cowboy country, the parlor, the Civil War, patriotic and school songs. |
| `classic.ts` | The concert hall and the nursery: classical themes, opera arias, lullabies and holiday songs.                              |
| `stage.ts`   | The stage and dance hall: blues, early jazz, ragtime, Tin Pan Alley, music hall and the Great War.                         |
| `tango.ts`   | The dance halls of the River Plate: tango.                                                                                 |
| `modern.ts`  | Modern pop and rock: Creative Commons recordings with timed lyrics and an on-screen credit.                                |
| `world.ts`   | The wider world: Irish, Scottish and Welsh songs, sea shanties, Latin songs and folk songs from other countries.           |

## Notes

- Every song except `modern.ts` is in the US public domain (published in 1929 or earlier, melody and words both, or traditional) and names its composer and publication year. Checks live in `../karaokeSongs.test.ts`.
- A `modern.ts` song plays the artist's own instrumental (`public/audio/<file>.ogg`, loaded when the song starts; the band sings instead if it won't load) and shows their published lyrics and a credit line (`../karaokeLyrics.ts`). Only CC0, CC BY and CC BY-SA, never NC or ND; check the license on the song's own page, then add the song to `docs/assets.md` and `../credits.ts` (a test checks both). The `melody` is read off the artist's vocal recording and kept to 80 notes or fewer; `recording.offset` is how many seconds into the file its first note falls. `scripts/build-karaoke-songs.sh` cuts the file.
- Each song's `// source:` comment names the scan or ABC file its melody was read from. Songs first published abroad (tango) are covered too: the US restored their copyright in 1996 for 95 years from publication, which has run out for anything published in 1929 or earlier.
