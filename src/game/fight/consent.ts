// The room relay carries a challenge handshake and numbered fight moves.
// Consent belongs to a particular player and fresh bout, never to the room.
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { isRecord } from "../typed.ts";
import { isFightMove, type FightMove } from "./combat.ts";

export type Challenge = {
  peer: string;
  bout: string;
  phase: "invited" | "asked" | "active";
};

export type FightMessage =
  | { k: "fight-invite" | "fight-accept" | "fight-stop"; bout: string }
  | {
      k: "fight-move";
      bout: string;
      n: number;
      at: number;
      move: FightMove;
      inRange: boolean;
    };

export function parseFightMessage(data: string): FightMessage | null {
  if (data.length > MAX_GAME_DATA) return null;
  let value: unknown;
  try {
    value = JSON.parse(data);
  } catch {
    return null;
  }
  if (!isRecord(value)) return null;
  const { k, bout, n, at, move, inRange } = value;
  if (typeof bout !== "string" || !/^[a-z0-9-]{1,48}$/.test(bout)) return null;
  if (k === "fight-invite" || k === "fight-accept" || k === "fight-stop")
    return { k, bout };
  if (
    k !== "fight-move" ||
    typeof n !== "number" ||
    !Number.isSafeInteger(n) ||
    n < 0 ||
    typeof at !== "number" ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    !isFightMove(move) ||
    typeof inRange !== "boolean"
  )
    return null;
  return { k, bout, n, at, move, inRange };
}

export function receiveChallenge(
  current: Challenge | null,
  from: string,
  message: FightMessage,
  allowed: boolean,
): Challenge | null {
  if (message.k === "fight-invite") {
    if (current || !allowed) return current;
    return { peer: from, bout: message.bout, phase: "invited" };
  }
  if (!current || current.peer !== from || current.bout !== message.bout)
    return current;
  if (message.k === "fight-stop") return null;
  if (message.k === "fight-accept" && current.phase === "asked")
    return allowed ? { ...current, phase: "active" } : null;
  return current;
}

export function acceptsFightMove(
  challenge: Challenge | null,
  from: string,
  message: FightMessage,
  next: number,
): boolean {
  return (
    challenge?.phase === "active" &&
    challenge.peer === from &&
    challenge.bout === message.bout &&
    message.k === "fight-move" &&
    message.n === next
  );
}

/** Only process moves inside the buffered window on the synchronized clock. */
export function validFightMoveTime(
  at: number,
  simulated: number,
  serverNow: number,
  delay: number,
): boolean {
  return at >= simulated && at <= serverNow + 250 && at >= serverNow - delay;
}
