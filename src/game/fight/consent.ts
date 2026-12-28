// The room relay carries a challenge handshake and numbered fight moves.
// Consent belongs to a particular player and fresh bout, never to the room.
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { isRecord } from "../core/typed.ts";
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
    }
  | {
      k: "fight-commit";
      bout: string;
      n: number;
      at: number;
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
    (k !== "fight-move" && k !== "fight-commit") ||
    typeof n !== "number" ||
    !Number.isSafeInteger(n) ||
    n < 0 ||
    typeof at !== "number" ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    typeof inRange !== "boolean"
  )
    return null;
  if (k === "fight-commit") return { k, bout, n, at, inRange };
  return isFightMove(move) ? { k, bout, n, at, move, inRange } : null;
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
  maxFuture = 250,
): boolean {
  return (
    at >= simulated && at <= serverNow + maxFuture && at >= serverNow - delay
  );
}

/**
 * Align a delayed move onto the receiver's clock strictly after already-
 * simulated events when it still falls within the allowed lag window. Returns
 * null if the move or rebased timestamp is out of bounds.
 */
export function rebaseFightMoveTime(
  at: number,
  simulated: number,
  serverNow: number,
  maxLag: number,
  maxFuture = 250,
): number | null {
  const commitAt = at <= simulated ? simulated + 1 : at;
  if (
    at > serverNow + maxFuture ||
    at < serverNow - maxLag ||
    commitAt > serverNow + maxFuture ||
    commitAt > at + maxLag
  )
    return null;
  return commitAt;
}

/** Commit a proposed move only for the active peer and identical input. */
export function acceptsFightCommit(
  challenge: Challenge | null,
  from: string,
  message: FightMessage,
  pending: { at: number; inRange: boolean } | null,
  sequence: number,
  maxRebase = 0,
): boolean {
  return (
    challenge?.phase === "active" &&
    challenge.peer === from &&
    challenge.bout === message.bout &&
    message.k === "fight-commit" &&
    pending !== null &&
    message.n === sequence &&
    message.at >= pending.at &&
    message.at <= pending.at + maxRebase &&
    (!message.inRange || pending.inRange)
  );
}
