// Trivia night's teams and scoreboard. Everyone in the room is on one of four
// teams, picked from their player id so every screen agrees without a word
// sent. A finished hosted round sends its points to the room over the game
// relay; each player's best round of the night counts, and a team's total is
// its players' bests. The board is the room's, kept in memory for the night:
// nothing here touches the save or the server. Pure.

import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";

/** The four teams, in tie-break order; `color` is the scoreboard swatch. */
export const TEAMS = [
  { id: "flip", name: "The Flip Phones", color: "#e0489a" },
  { id: "dialup", name: "Dial-Up Dreamers", color: "#3a86d8" },
  { id: "mixtape", name: "Mixtape Mob", color: "#e8a02e" },
  { id: "pixel", name: "Pixel Pals", color: "#4fb06a" },
] as const;

/** The most points a hosted round can score: nine one-pointers and a double final. */
export const MAX_POINTS = 11;

/** The team a player is on: a stable hash of their id. */
export function teamOf(playerId: string): (typeof TEAMS)[number] {
  // FNV-1a over the id's UTF-16 units (offset basis 2166136261, prime 16777619)
  let h = 2166136261;
  for (const ch of playerId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return TEAMS[(h >>> 0) % TEAMS.length] ?? TEAMS[0];
}

/** One player's best round tonight. */
export type Entry = { id: string; name: string; points: number };
/** The room's scoreboard: player id to their entry. */
export type Board = ReadonlyMap<string, Entry>;

/** The board with `entry` in it, keeping the player's better round. */
export function record(board: Board, entry: Entry): Board {
  const had = board.get(entry.id);
  if (had && had.points >= entry.points) return board;
  return new Map(board).set(entry.id, entry);
}

/** The board without a player who left the room, so everyone's board matches
 * what a newcomer rebuilds from the players still there. */
export function drop(board: Board, id: string): Board {
  return keep(board, (other) => other !== id);
}

/** The board with only the players `wanted` keeps (the same board when none
 * go): who's still in the room after a reconnect, or who isn't muted. */
export function keep(board: Board, wanted: (id: string) => boolean): Board {
  const gone = [...board.keys()].filter((id) => !wanted(id));
  if (gone.length === 0) return board;
  const next = new Map(board);
  for (const id of gone) next.delete(id);
  return next;
}

/** One scoreboard row. */
export type Standing = {
  team: (typeof TEAMS)[number];
  /** Sum of its players' best rounds. */
  total: number;
  /** How many of its players have scored. */
  players: number;
  /** Their best player, when anyone has played. */
  star: Entry | null;
};

/** All four teams, best first (ties by team order); teams nobody played for show zero. */
export function standings(board: Board): Standing[] {
  const rows = TEAMS.map((team): Standing => {
    const members = [...board.values()]
      .filter((e) => teamOf(e.id).id === team.id)
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
    return {
      team,
      total: members.reduce((sum, e) => sum + e.points, 0),
      players: members.length,
      star: members[0] ?? null,
    };
  });
  return rows
    .map((row, order) => ({ row, order }))
    .sort((a, b) => b.row.total - a.row.total || a.order - b.order)
    .map(({ row }) => row);
}

/** What rides the game relay: a finished round's points, or a hello asking
 * everyone to send theirs again (for someone who just came in). */
export type TriviaMessage = { k: "tv-score"; points: number } | { k: "tv-hi" };

/** Serializes a message for the game relay. */
export const encodeTrivia = (m: TriviaMessage) => JSON.stringify(m);

/** A relayed message, if it's one of ours and well formed. */
export function parseTrivia(data: string): TriviaMessage | null {
  if (data.length > MAX_GAME_DATA) return null;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const k: unknown = Reflect.get(value, "k");
  if (k === "tv-hi") return { k };
  const points: unknown = Reflect.get(value, "points");
  return k === "tv-score" &&
    typeof points === "number" &&
    Number.isInteger(points) &&
    points >= 0 &&
    points <= MAX_POINTS
    ? { k, points }
    : null;
}
