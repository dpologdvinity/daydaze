// Shared fight state read by the scene and the lazily loaded fight controls.
import type { RoomId } from "../../game/roomTypes.ts";
import type {
  Fight,
  FighterIndex,
  FightMove,
} from "../../game/fight/combat.ts";
import { createStore } from "../rooms/shared/store.ts";

export type Opponent = { kind: "npc"; index: number; x: number; z: number };
type Command = { who: FighterIndex; move: FightMove; at: number };
export type Bout = {
  fight: Fight;
  opponent: Opponent;
  self: FighterIndex;
  venue: RoomId;
  queue: Command[];
  nextNpc: number;
};
export const fightHud = createStore<{
  bout: Bout | null;
  note: string;
  near: number | null;
}>({ bout: null, note: "", near: null });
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
