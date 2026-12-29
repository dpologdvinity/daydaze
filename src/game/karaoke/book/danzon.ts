// The karaoke songbook, part: Cuban danzón from early 20th-century scores.
// Spread into SONGS by ../karaokeSongs.ts.
// Every song is in the US public domain (published in 1929 or earlier, melody
// and words both, or traditional), names its composer and publication year,
// and is written in the note-string format of src/game/karaoke/karaokeSongs.ts. The
// melodies are transcribed from public-domain notation (top line of the piano
// or guión score), moved to a singable key and cut at a cadence; the `source:`
// comments name where each came from. Only the melody is used: the game shows
// no lyrics. Works first published abroad are covered too: the US restored
// their copyright in 1996 for 95 years from publication, and that has run out
// for everything published in 1929 or earlier.

import type { KaraokeSong } from "../karaokeTypes.ts";

/** The danzón pieces, in the order the songbook lists them. */
export const DANZON: readonly KaraokeSong[] = [
  // source: https://gallica.bnf.fr/ark:/12148/bpt6k872284r (also on Wikimedia Commons)
  // Alberto Soler, "Regina: Danzón Cubano" (Paris, copyright 1913). First strain, top voice of the piano score, down an octave.
  {
    id: "regina",
    title: "Regina",
    credit: "Alberto Soler, 1913",
    composer: "Alberto Soler",
    year: 1913,
    genre: "danzon",
    bpm: 76,
    meter: 2,
    pickup: 1.5,
    key: { tonic: 5, minor: false },
    melody:
      "A4/0.5 Bb4/0.5 G4/0.5 " +
      "A4/0.25 F4/0.5 E4/0.25 F4/0.5 F4/0.5 " +
      "E4/0.25 E4/0.5 D4/0.25 E4/0.5 E4/0.5 " +
      "F4/0.25 E4/0.5 D4/0.25 E4/0.5 E4/0.5 " +
      "F4/0.25 A4/0.25 A4/0.25 A4/0.25 Bb4/0.25 Bb4/0.25 G4/0.5 " +
      "A4/0.25 G4/0.25 G4/0.25 F4/0.25 F4/0.5 E4/0.5 " +
      "E4/0.5 E4/0.5 F4/0.25 E4/0.25 D4/0.25 E4/0.25 " +
      "B3/0.25 B3/0.25 C4/0.25 D4/0.25 G4/0.25 E4/0.25 F4/0.25 E4/0.25 " +
      "C4/2",
  },
  // source: https://commons.wikimedia.org/wiki/File:El_Caimito,_danz%C3%B3n_cubano,_por_Alfredo_Nan_de_Allariz.pdf
  // Alfredo Nan de Allariz, "El Caimito: Danzón Cubano" (E. Villanueva é Hijo, Vigo, ca. 1915, BNE). First strain (guión conductor score, pp. 1-2), top melody line.
  {
    id: "el-caimito",
    title: "El Caimito",
    credit: "Alfredo Nan de Allariz, ca. 1915",
    composer: "Alfredo Nan de Allariz",
    year: 1915,
    genre: "danzon",
    bpm: 80,
    meter: 2,
    pickup: 1.5,
    key: { tonic: 5, minor: false },
    melody:
      "C4/0.5 Bb3/0.5 C4/0.5 " +
      "C4/0.5 Bb3/0.25 A3/0.25 G3/0.5 A3/0.25 Bb3/0.25 " +
      "C4/0.5 A4/0.5 F4/0.5 G4/0.5 " +
      "A4/0.5 G4/0.25 F4/0.25 E4/0.5 F4/0.25 G4/0.25 " +
      "C5/0.5 A4/0.5 C5/0.5 F5/0.5 " +
      "F5/0.25 E5/0.25 D5/0.25 E5/0.25 F5/0.5 D5/0.5 " +
      "E5/0.25 D5/0.25 C5/0.25 D5/0.25 E5/0.5 C5/0.5 " +
      "D5/0.25 E5/0.25 F5/0.25 E5/0.25 D5/0.25 E5/0.25 Bb4/0.25 D5/0.25 " +
      "C5/2",
  },
];
