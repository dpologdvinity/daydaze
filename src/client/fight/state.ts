// Shared fight state read by the scene and the lazily loaded fight controls.
import { useSyncExternalStore } from "react";
import type { RoomId } from "../../game/core/roomTypes.ts";
import type {
  Fight,
  FighterIndex,
  FightMove,
} from "../../game/fight/combat.ts";
import { createStore } from "../rooms/shared/store.ts";
import type { Challenge } from "../../game/fight/consent.ts";

export type Opponent =
  | { kind: "npc"; index: number; x: number; z: number }
  | { kind: "peer"; id: string };
/** A move queued by one fighter; `inRange` is judged when it was issued. */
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
  /** A move sent to the peer but not yet confirmed. */
  pending: Command | null;
  /** Sequence counters for outgoing and incoming peer messages. */
  send: number;
  receive: number;
  /** Clock time (ms) at which the NPC picks its next move. */
  nextNpc: number;
};
/** What the fight HUD shows: open challenge, live bout, note, nearby NPC. */
export const fightHud = createStore<{
  challenge: Challenge | null;
  bout: Bout | null;
  note: string;
  near: number | null;
}>({ challenge: null, bout: null, note: "", near: null });
/** Whether the player is mid-fight, and against which NPC (if any). */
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

/** Per-frame player position for fight proximity checks; `venue` notifies
 * React subscribers when changed. */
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
/** Speech bubble from a bystander who saw the fight. */
export const fightWitness = createStore<{
  bubble: { x: number; z: number; text: string } | null;
}>({ bubble: null });
