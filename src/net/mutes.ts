// Players you've muted: their chat bubbles stay hidden on your screen. Kept
// in this browser only (the server's blocks are the stronger tool). Pure list
// helpers; the caller persists the list in localStorage under MUTES_KEY.
import { isNetworkId } from "./networkProtocol.ts";

/** localStorage key for the mute list (JSON array of network ids; v1 schema). */
export const MUTES_KEY = "daydaze-muted-v1";
/** The most mutes kept; the oldest go first. */
const MAX = 200;

/** A stored mute list: known-shaped ids only, each once, newest kept. */
export function cleanMutes(value: unknown): string[] {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return [...new Set(parsed.filter(isNetworkId))].slice(-MAX);
}

/** Adds the id to the mute list, or removes it if already muted. */
export function toggleMute(mutes: readonly string[], id: string): string[] {
  return mutes.includes(id)
    ? mutes.filter((m) => m !== id)
    : cleanMutes([...mutes, id]);
}
