// Lyrics timing and the credit line for the karaoke songs that play a real
// Creative Commons recording (see Recording in karaokeTypes.ts). Pure: the
// panel feeds it the seconds into the recording and shows what it returns.

import type { LyricLine, Recording } from "./karaokeTypes.ts";

/** The line being sung at `t` seconds into the recording (the last one whose
 * time has come, so it stays up through any instrumental break) and the one
 * after it. `lines` is in time order. */
export function lyricsAt(
  lines: readonly LyricLine[],
  t: number,
): { current: string | null; next: string | null } {
  const upcoming = lines.findIndex((line) => line.at > t);
  const index = upcoming === -1 ? lines.length : upcoming;
  return {
    current: lines[index - 1]?.text ?? null,
    next: lines[index]?.text ?? null,
  };
}

/** What the karaoke screen shows while the recording plays: the licenses ask
 * for the artist and the license each session. */
export const creditLine = (r: Pick<Recording, "artist" | "license">): string =>
  `Song by ${r.artist}, ${r.license}`;
