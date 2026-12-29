// Shared fight state read by the scene and the lazily loaded fight controls.
// Written by `./session.ts` (and `FightPanel`, `PlayerController`), read by
// `FightOpponent`, `npcPose.ts` and the panel. The rules are in `src/game/fight/`.
import { useSyncExternalStore } from "react";
import type { RoomId } from "../../game/core/roomTypes.ts";
import type {
  Fight,
  FighterIndex,
  FightMove,
} from "../../game/fight/combat.ts";
import { createStore } from "../rooms/shared/store.ts";
import type { Challenge } from "../../game/fight/consent.ts";

/** Who she fights: an NPC (`index` into the pedestrian list, or -1 for the
 * gym trainer and -2 for the bar patron; `x`, `z` are room-local or city
 * coordinates where it stands) or a peer by id. */
export type Opponent =
  | { kind: "npc"; index: number; x: number; z: number }
  | { kind: "peer"; id: string };
/** A move queued by one fighter; `at` is the shared wall-clock time in ms the
 * move takes effect, and `inRange` is judged when it was issued (a peer's
 * judgment is trusted for a peer's move). */
type Command = {
  who: FighterIndex;
  move: FightMove;
  at: number;
  inRange: boolean;
};
/** One live fight: the engine state plus the net/NPC plumbing around it. */
export type Bout = {
  fight: Fight;
  opponent: Opponent;
  self: FighterIndex;
  venue: RoomId;
  /** Moves waiting to be applied, oldest first. */
  queue: Command[];
  /** A move sent to the peer but not yet confirmed by their `fight-commit`. */
  pending: Command | null;
  /** The next outgoing move number sent to the peer (0 for an NPC bout). */
  send: number;
  /** How many peer moves have been accepted so far; the next must carry this number. */
  receive: number;
  /** Wall-clock time (ms, `clock()` in `session.ts`) at which an NPC picks its next move. */
  nextNpc: number;
};
/** What the fight HUD shows: the open peer challenge, the live bout, a status
 * note, and `near`, the NPC she could provoke (pedestrian index, -1 gym
 * trainer, -2 bar patron, null none). Replaced wholesale on every tick of a bout. */
export const fightHud = createStore<{
  challenge: Challenge | null;
  bout: Bout | null;
  note: string;
  near: number | null;
}>({ challenge: null, bout: null, note: "", near: null });
/** Whether the player is mid-fight, and against which NPC (if any); `sparring`
 * marks a safe bout (no crime, no witnesses). Read by the NPC dolls and the controller. */
export const fighting = createStore<{
  active: boolean;
  npc: number | null;
  sparring: boolean;
}>({ active: false, npc: null, sparring: false });
let currentFightVenue: RoomId = "city";
const fightVenueListeners = new Set<() => void>();

/** Subscribe to changes in `fightPosition.venue`. */
export function subscribeFightVenue(listener: () => void): () => void {
  fightVenueListeners.add(listener);
  return () => {
    fightVenueListeners.delete(listener);
  };
}

/** Reactive reader for `fightPosition.venue`. */
export function useFightVenue(): RoomId {
  return useSyncExternalStore(
    subscribeFightVenue,
    () => currentFightVenue,
    () => currentFightVenue,
  );
}

/** Plain mutable fight context: `eligible` is rewritten each frame by
 * `PlayerController` (on foot, grounded, free to act), `venue` by `FightPanel`
 * (setting it notifies `useFightVenue` subscribers when it changes), and `x`,
 * `z` track the current opponent while a bout runs. */
export const fightPosition: {
  eligible: boolean;
  venue: RoomId;
  x: number;
  z: number;
} = {
  eligible: false,
  get venue(): RoomId {
    return currentFightVenue;
  },
  set venue(next: RoomId) {
    if (currentFightVenue === next) return;
    currentFightVenue = next;
    for (const listener of fightVenueListeners) listener();
  },
  x: 0,
  z: 0,
};
/** Speech bubble from a bystander who saw the fight, positioned at the bystander's x, z. */
export const fightWitness = createStore<{
  bubble: { x: number; z: number; text: string } | null;
}>({ bubble: null });
