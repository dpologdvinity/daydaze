// Types and genre definitions for the karaoke songbook.

export const GENRES = [
  "classical",
  "folk",
  "country",
  "gospel",
  "jazz",
  "ragtime",
  "tin-pan-alley",
  "latin",
  "tango",
  "world",
  "holiday",
  "party",
  "blues",
  "music-hall",
  "shanty",
  "lullaby",
  "opera",
  "school",
  "patriotic",
  "celtic",
  "pop",
  "rock",
] as const;

export type Genre = (typeof GENRES)[number];

/** One line of a recorded song's lyrics: when it starts, in seconds into the
 * recording, and its words (the artist's published lyrics, as written). */
export type LyricLine = { at: number; text: string };

/**
 * A modern song that plays a real Creative Commons recording instead of the
 * game's own band. The file is the artist's instrumental, trimmed and
 * re-encoded (public/audio/<file>.ogg, loaded on demand); the song's melody
 * string is a short transcription of the sung line for the scoring lanes.
 */
export type Recording = {
  /** The file's name under public/audio/, without the extension. */
  file: string;
  /** Seconds into the file where the melody's first beat falls. */
  offset: number;
  /** The artist, as the license wants them credited. */
  artist: string;
  /** The exact license: "CC0 1.0", "CC BY 4.0" or "CC BY-SA 4.0" (never NC
   * or ND), checked on the song's own page. */
  license: string;
  /** The song's own page, which states the license. */
  url: string;
  /** Timed lyrics, in order. */
  lyrics: readonly LyricLine[];
};

export type KaraokeSong = {
  id: string;
  title: string;
  /** Composer or source, and the year (or "trad."): what the picker shows. */
  credit: string;
  /** Who wrote it ("Traditional" for a folk tune). */
  composer: string;
  /** The year it was published; for a traditional tune, a year by which it
   * was certainly in print. 1929 or earlier unless the song has a
   * `recording`. */
  year: number;
  genre: Genre;
  /** Beats a minute: the beat is the unit the melody's lengths count in. */
  bpm: number;
  /** Beats a bar (default 4); the band changes chord once a bar. */
  meter?: number;
  /** Beats before the first downbeat (a pickup), default 0. */
  pickup?: number;
  /** The key, for a tune whose written melody stops off its home note
   * (otherwise the last note is taken as home): tonic pitch class (0 = C). */
  key?: { tonic: number; minor: boolean };
  melody: string;
  /** Set on the Creative Commons songs; absent on the public-domain ones. */
  recording?: Recording;
};
