// Karaoke duets at the Karaoke Loft: two players sing the same song (the
// asker's pick, sent over the `game` relay), trading lines of DUET_LINE notes
// — the asker leads, singing the first line, the partner the next, and so
// on. Each sings their own lines against their own music, so the two clocks
// never need to agree; each sends their part's score when the song ends, and
// both see the two parts and the total. Pure; the Karaoke Loft room (client)
// sends and receives the messages, and every value from the relay is untrusted,
// so parseDuetMessage validates it.

import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { POINTS, type Song } from "./karaokeGame.ts";
import { MAX_SONG_NOTES, songById } from "./karaokeSongs.ts";

/** Notes per line: the singers trade every this many notes. */
export const DUET_LINE = 4;

/** The asker leads (the first line); the one who said yes follows. */
export type DuetRole = "lead" | "follow";

/** Whose line note `index` is on. */
export const duetTurn = (index: number): DuetRole =>
  Math.floor(index / DUET_LINE) % 2 === 0 ? "lead" : "follow";

/**
 * One singer's part of the song: the points of their own lines (a note scores
 * only if sung on its lane; note `i` of the sung `song` is that note's line).
 */
export const partScore = (song: Song, role: DuetRole) =>
  song.reduce(
    (t, n, i) => t + (duetTurn(i) === role && n.lane ? POINTS[n.swing] : 0),
    0,
  );

/**
 * The most one part can score: half the longest song, all perfect. Exactly
 * half only because MAX_SONG_NOTES (80) is a multiple of two lines; used to
 * reject an implausible `duet-done` score from a peer.
 */
const MAX_PART = Math.ceil(MAX_SONG_NOTES / 2) * POINTS.perfect;

/** The relayed messages of the duet handshake (`k` tags the kind). */
export type DuetMessage =
  /** The song, by its songbook id. */
  | { k: "duet-ask"; song: string }
  | { k: "duet-yes" }
  | { k: "duet-no" }
  /** Your part's score, once the song is over. */
  | { k: "duet-done"; score: number };

/** Serializes a message for the `game` relay. */
export const encodeDuet = (m: DuetMessage) => JSON.stringify(m);

/** An integer in 0..max (rejects NaN, fractions, negatives and huge values from peers). */
const whole = (v: unknown, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max;

/**
 * A relayed message, if it's a duet message and well formed; null for anything
 * else (oversized, bad JSON, unknown `k`, a song id not in the songbook, or a
 * score outside 0..MAX_PART).
 */
export function parseDuetMessage(data: string): DuetMessage | null {
  if (data.length > MAX_GAME_DATA) return null;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const k: unknown = Reflect.get(value, "k");
  if (k === "duet-yes" || k === "duet-no") return { k };
  if (k === "duet-ask") {
    const song: unknown = Reflect.get(value, "song");
    return typeof song === "string" && songById(song) ? { k, song } : null;
  }
  if (k === "duet-done") {
    const score: unknown = Reflect.get(value, "score");
    return whole(score, MAX_PART) ? { k, score } : null;
  }
  return null;
}
