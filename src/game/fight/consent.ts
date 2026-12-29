// The room relay carries a challenge handshake and numbered fight moves.
// Consent belongs to a particular player and fresh bout, never to the room.
// Pure parsing and state transitions; the sockets live in src/net/ and the
// fight rules in ./combat.ts.
import { MAX_GAME_DATA } from "../../net/networkProtocol.ts";
import { isRecord } from "../core/typed.ts";
import { isFightMove, type FightMove } from "./combat.ts";

/** Local view of one pending or running challenge with a single peer. */
export type Challenge = {
  peer: string;
  /** Fresh id per challenge so stale messages from an old bout are ignored. */
  bout: string;
  /** invited: they asked me; asked: I asked them; active: both agreed. */
  phase: "invited" | "asked" | "active";
};

/** The relay messages: invite, accept and stop carry the bout id; a move
 * carries its sequence number `n`, the clock time `at` (ms) it was committed
 * and whether the target was `inRange`; a commit confirms the same input. */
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

/**
 * Validate a raw relay payload. Returns null for anything oversized,
 * malformed or out of range, since peers are untrusted.
 */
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

/**
 * Challenge state after a message from `from`. `allowed` is the local consent
 * policy (e.g. fighting enabled here); an invite is ignored while a challenge
 * is already open. Other messages count only for the same peer and bout; an
 * accept turns "asked" into "active" (or drops the challenge when no longer
 * allowed), and a stop ends it.
 */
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

/** A move is accepted only from the active peer, in order (`n === next`). */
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

/** Only process moves inside the buffered window on the synchronized clock (ms):
 * not before what is already simulated, not more than `maxFuture` ahead of
 * the server clock and not older than `delay` behind it. */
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
// maxRebase: how far (ms) the peer's commit time may sit after our pending one.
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
