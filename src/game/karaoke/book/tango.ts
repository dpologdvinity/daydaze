// The karaoke songbook, part: the tango halls of the River Plate. Spread into
// SONGS by ../karaokeSongs.ts.
// Every song is in the US public domain (published in 1929 or earlier, melody
// and words both, or traditional), names its composer and publication year,
// and is written in the note-string format of src/game/karaoke/karaokeSongs.ts. The
// melodies are transcribed from public-domain notation (ABC tune archives or
// scans of the first printed editions), moved to a singable key and cut at a
// cadence; the `source:` comments name where each came from. Only the melody
// is used: the game shows no lyrics. Works first published abroad are covered
// too: the US restored their copyright in 1996 for 95 years from publication,
// and that has run out for everything published in 1929 or earlier.

import type { KaraokeSong } from "../karaokeTypes.ts";

/** The tangos, in the order the songbook lists them. */
export const TANGO: readonly KaraokeSong[] = [
  // source: trillian.mit.edu/~jc/music/abc/Argentina/tango/Choclo_Am/0000
  // Ángel Villoldo, "El Choclo", first played in Buenos Aires in 1903 (Villoldo died in 1919). The first strain.
  {
    id: "el-choclo",
    title: "El Choclo",
    credit: "Ángel Villoldo, 1903",
    composer: "Ángel Villoldo",
    year: 1903,
    genre: "tango",
    bpm: 66,
    meter: 2,
    pickup: 0.75,
    key: { tonic: 9, minor: true },
    melody:
      "E4/0.25 E4/0.25 F4/0.25 F4/0.25 E4/0.25 E4/0.25 A4/0.25 A4/0.25 C5/0.25 " +
      "C5/0.25 F5/0.25 F5/0.5 E5/0.5 r/0.25 E5/0.25 E5/0.25 A5/0.25 A5/0.25 E5/0.25 " +
      "E5/0.25 C5/0.25 C5/0.25 D5/0.25 D5/0.25 C5/0.25 C5/0.5 B4/0.5 r/0.25 E4/0.25 " +
      "E4/0.25 F4/0.25 F4/0.25 E4/0.25 E4/0.25 G#4/0.25 G#4/0.25 B4/0.25 B4/0.25 " +
      "F5/0.25 F5/0.5 E5/0.5 r/0.25 E5/0.25 D#5/0.25 E5/0.25 B5/0.25 G#5/0.25 " +
      "G#5/0.25 E5/0.25 E5/0.25 D5/0.25 D5/0.25 C5/0.25 B4/0.5 A4/0.5",
  },
  // source: trillian.mit.edu/~jc/music/abc/Argentina/Cumparsita/0000
  // Gerardo Matos Rodríguez, "La Cumparsita", composed in 1916 and in print by 1917 (the words came in 1924). The first two strains.
  {
    id: "la-cumparsita",
    title: "La Cumparsita",
    credit: "Gerardo Matos Rodríguez, 1916",
    composer: "Gerardo Matos Rodríguez",
    year: 1917,
    genre: "tango",
    bpm: 66,
    pickup: 0.5,
    key: { tonic: 9, minor: true },
    melody:
      "E4/0.25 E4/0.25 E4/1 D5/1 B4/1 G#4/1 r/0.5 E4/0.5 F4/0.5 E4/0.5 D#4/1 E4/0.5 " +
      "E4/0.25 E4/0.25 E4/1 E5/1 C5/1 A4/1 r/0.5 E4/0.5 F4/0.5 E4/0.5 D#4/1 E4/1 " +
      "D4/1 A4/1 G#4/1 A4/1 r/0.5 E4/0.5 F4/0.5 E4/0.5 F4/1 G#4/1 E4/1.5 D4/0.25 " +
      "C#4/0.25 C4/2 r/0.5 D#4/0.5 E4/0.5 D#4/0.5 E4/1 F4/1 D4/1.5 C#4/0.25 C4/0.25 " +
      "B3/2 r/0.5 D4/0.5 C4/0.5 B3/0.5 A3/1 G#3/1 A3/1.5 F4/0.5 E4/0.5 D4/0.5 " +
      "C4/0.5 B3/0.5 A3/1.5 G#4/0.5 A4/0.5",
  },
];
