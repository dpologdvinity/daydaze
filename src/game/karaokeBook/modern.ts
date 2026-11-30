// The karaoke songbook, part: modern songs, Creative Commons recordings.
// Each plays the artist's own free instrumental (a trimmed, re-encoded cut in
// public/audio/, loaded on demand; scripts/build-karaoke-songs.sh) in place
// of the game's band, shows the artist's published lyrics on timed lines, and
// shows the credit line while it plays. The licenses (CC BY 4.0, checked on
// each song's own page) ask for the artist's name every time the music is
// used; the same entries are in src/game/credits.ts and docs/assets.md. The
// `melody` is a short transcription of the sung line, read off the artist's
// vocal recording (pitches snapped to the key), for the scoring lanes: beat 0
// is the first sung note, which falls `offset` seconds into the file. Lyric
// times are seconds into the file, set a fraction early so a line is up
// before it is sung.

import type { KaraokeSong } from "../karaokeTypes.ts";

const JW = "Josh Woodward";
const PAGE = "https://www.joshwoodward.com/mod/song/view_song.php?song_id=";

export const MODERN: readonly KaraokeSong[] = [
  {
    id: "history-repeats",
    title: "History Repeats",
    credit: "Josh Woodward, 2008",
    composer: JW,
    year: 2008,
    genre: "rock",
    bpm: 80,
    key: { tonic: 0, minor: false },
    melody:
      "E4/0.25 r/0.25 D4/1 B3/0.75 r/0.25 D4/0.25 r/0.25 C4/0.25 r/0.25 C4/0.75 " +
      "r/3.25 G3/0.25 r/0.25 E4/0.5 G4/0.25 r/0.5 C4/1.5 r/5 E4/0.5 D4/1 " +
      "C4/0.75 r/0.5 C4/1 r/2.25 E4/0.25 r/0.5 E4/1.25 D4/1 r/0.5 A3/0.75 r/6 " +
      "D4/1 C4/0.75 r/0.5 C4/1 r/4.75 G4/1.25 C4/1 r/5.5 D4/0.75 r/0.5 D4/0.5 " +
      "r/0.5 C4/0.75 r/1.5 A3/0.5 B3/0.25 r/0.25 E4/1.5 r/0.5 D4/0.5 C4/0.75 " +
      "r/0.25 A3/1 r/5.5 B4/1.75 C5/0.5 r/0.5 A4/1.25 r/3.75 B4/1.75 C5/2.5 r/3 " +
      "B4/1.75 G4/1 A4/1 G4/0.5 F4/0.25 r/0.25 E4/0.5 D4/0.25 C4/1 r/1 E4/1 " +
      "G4/1.25 r/0.5 D4/1.25 r/4 A4/0.75 r/0.25 A4/1 B4/0.5 r/0.75 C5/1.25 r/2 " +
      "A4/0.75 r/0.5 F4/0.5",
    recording: {
      file: "history-repeats",
      offset: 2.04,
      artist: JW,
      license: "CC BY 4.0",
      url: `${PAGE}134`,
      lyrics: [
        { at: 1.8, text: "History repeats itself" },
        { at: 7.55, text: "In the patterns in the stone" },
        { at: 13.35, text: "We close our eyes, and fumbling," },
        { at: 17.8, text: "We listen, or we don't" },
        { at: 25.4, text: "The anchorman is babbling" },
        { at: 31.3, text: "The weatherman's a liar" },
        { at: 37.05, text: "The sports report's a waste of time" },
        { at: 41.1, text: "For the bored and the tired" },
        { at: 49.05, text: "And the past is all we talk about" },
        { at: 54.8, text: "Cuz it's all we've ever known" },
        { at: 60.35, text: "I won't go back to the simple life" },
        { at: 66.3, text: "In the comfort of the womb" },
        { at: 72.15, text: "I'm finding a new road home" },
      ],
    },
  },
  {
    id: "already-there",
    title: "Already There",
    credit: "Josh Woodward, 2010",
    composer: JW,
    year: 2010,
    genre: "pop",
    bpm: 129,
    key: { tonic: 0, minor: false },
    melody:
      "G4/0.75 r/0.25 G4/2.25 r/0.25 G4/0.5 r/0.25 E4/1 r/2.75 E4/1.75 D4/0.5 " +
      "r/0.25 C4/0.5 r/5.25 F4/1.5 r/0.25 E4/2.5 r/0.25 D4/1 r/2 B3/1 r/0.5 " +
      "B3/1 r/0.25 A3/0.25 r/0.5 G3/0.5 r/3.5 E4/2.25 r/0.25 B4/0.75 r/0.25 " +
      "C5/0.75 r/0.25 B4/0.75 r/0.75 E4/1.75 r/0.75 E4/0.75 r/0.25 F4/1.25 " +
      "G4/0.5 r/0.25 C4/1 r/3.5 F4/2.25 r/0.5 E4/0.75 r/0.5 E4/0.75 r/0.25 D4/1 " +
      "r/1 C4/0.5 B3/2 r/0.5 G3/0.75 r/3.75 D4/0.75 F4/1 r/0.5 C4/1 r/1.5 F4/1 " +
      "r/0.5 C4/1.25 D4/0.5 r/0.5 B3/1.25 r/6.75 F4/1 r/0.5 C4/1.25 r/1.25 F4/1 " +
      "r/0.25 C4/2 D4/4 r/3 G4/1.25 A4/1 C5/0.75 r/0.25 D5/0.75 r/0.25 G4/1 " +
      "r/0.5 C5/0.75 r/0.25 D5/1 r/1.5 A4/0.75 r/0.25 C5/0.75 r/0.25 D5/0.75 " +
      "r/0.25 G4/0.75 r/0.5 C5/0.75 r/0.25 D5/1.5 r/5.25 C5/3.25 r/0.25 G4/1.5",
    recording: {
      file: "already-there",
      offset: 2.46,
      artist: JW,
      license: "CC BY 4.0",
      url: `${PAGE}158`,
      lyrics: [
        { at: 2.05, text: "I spent so long just wandering" },
        { at: 5.7, text: "For years I was adrift" },
        { at: 9.4, text: "Directionless and wayward lost" },
        { at: 12.75, text: "Like a swallow on a cliff" },
        { at: 16.6, text: "But slowly I found purpose" },
        { at: 19.55, text: "And my life became more clear" },
        { at: 23.9, text: "I found my destination" },
        { at: 27.3, text: "But now, where to go from here?" },
        { at: 30.75, text: "Cuz I'm already there," },
        { at: 33, text: "I'm already everywhere" },
        { at: 38.45, text: "I've got a wife, two kids and a picket fence" },
        { at: 45.25, text: "Everything was hazy, now it's making sense" },
        { at: 55.25, text: "Alright, I made it, so now what?" },
      ],
    },
  },
  {
    id: "morning-blue",
    title: "Morning Blue",
    credit: "Josh Woodward, 2002",
    composer: JW,
    year: 2002,
    genre: "rock",
    bpm: 89,
    key: { tonic: 9, minor: false },
    melody:
      "E4/0.75 r/0.25 C#4/0.25 r/0.25 F#4/2.5 r/0.5 G#4/2.25 E4/0.25 r/0.25 " +
      "A4/0.5 r/3 E4/1 A4/0.5 r/0.25 B4/0.5 r/0.25 C#5/0.5 r/0.75 A4/0.5 r/0.5 " +
      "D5/0.5 C#5/0.5 A4/2.75 r/3.25 A4/1.25 B4/0.5 r/0.25 C5/0.25 r/0.5 A4/0.5 " +
      "r/0.5 C#5/1 A4/1 r/0.75 C#5/1 A4/0.5 r/1 E4/1.75 r/0.25 C#4/0.5 r/0.25 " +
      "F#4/0.75 A4/0.75 r/0.25 E4/1 r/0.25 D5/0.5 r/0.5 A4/1 r/0.25 A4/3 r/1.75 " +
      "A4/0.5 r/0.25 D5/1 A4/0.75 r/0.25 B4/0.5 C#5/1 A4/1.75 r/0.25 C#5/1 " +
      "A4/0.5 r/0.25 A4/0.25 r/0.5 A4/0.75 B4/1.5 r/0.5 A4/1 r/0.25 E4/0.5 " +
      "r/0.25 A4/0.5 r/0.25 D5/1 C#5/0.5 A4/2 r/2 A4/0.75 r/0.25 A4/0.5 A3/0.5 " +
      "r/0.25 B3/0.75 C4/0.75 B3/0.75 A3/1.5",
    recording: {
      file: "morning-blue",
      offset: 2.45,
      artist: JW,
      license: "CC BY 4.0",
      url: `${PAGE}11`,
      lyrics: [
        { at: 2, text: "I woke up this morning on the wrong side of the bed" },
        { at: 9.5, text: "The hazy sunrise wraps a veil around my head" },
        {
          at: 16.8,
          text: "I can't get motivated, the swimming thoughts are drowning in my head",
        },
        {
          at: 22.55,
          text: "And if by some coincidence I do just what they said",
        },
        { at: 28, text: "And the morning blue is warning you" },
        { at: 31.85, text: "This avalanche is storming through" },
        { at: 36.15, text: "In the dawn of the morning blue" },
        { at: 40.7, text: "Just take me away" },
      ],
    },
  },
];
