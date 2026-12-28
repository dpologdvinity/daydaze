// Shared fight state read by the scene and the lazily loaded fight controls.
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
type Command = {
  who: FighterIndex;
  move: FightMove;
  at: number;
  inRange: boolean;
};
export type Bout = {
  fight: Fight;
  opponent: Opponent;
  self: FighterIndex;
  venue: RoomId;
  queue: Command[];
  pending: Command | null;
  send: number;
  receive: number;
  nextNpc: number;
};
export const fightHud = createStore<{
  challenge: Challenge | null;
  bout: Bout | null;
  note: string;
  near: number | null;
}>({ challenge: null, bout: null, note: "", near: null });
export const fighting = createStore<{
  active: boolean;
  npc: number | null;
  sparring: boolean;
}>({ active: false, npc: null, sparring: false });
export const fightPosition: {
  eligible: boolean;
  venue: RoomId;
  x: number;
  z: number;
} = { eligible: false, venue: "city", x: 0, z: 0 };
export const fightWitness = createStore<{
  bubble: { x: number; z: number; text: string } | null;
}>({ bubble: null });
