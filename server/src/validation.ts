// Validates every request body, socket attachment and query parameter the
// Worker reads, returning typed values or null. Anything from the network
// passes through here before use. This is the Worker's main trust boundary:
// parsers never throw, never trust field order or extra fields, and return
// fresh objects so callers cannot be handed attacker-owned references. The
// schemas themselves live in src/game and src/net; routes.ts validates paths.

import type { ContractAction } from "../../src/game/economy/contractSession.ts";
import {
  CITY_ATTENDANCE_KINDS,
  type CityAttendanceKind,
} from "../../src/game/city/events/cityEventKinds.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  isCourierClaimId,
  isCourierResult,
  type CourierResult,
} from "../../src/game/city/events/courier.ts";
import {
  validateLook,
  DEFAULT_LOOK,
  type Look,
} from "../../src/game/avatar/look.ts";
import { isPrizeGame, type PrizeGame } from "../../src/game/economy/prizes.ts";
import { isRoomId, type RoomId } from "../../src/game/rooms.ts";
import {
  isJob,
  isShiftSettlementId,
  type Job,
  type ShiftResult,
} from "../../src/game/economy/shifts.ts";
import {
  isValidDisplayName,
  loadSave,
  type SaveV1,
} from "../../src/game/save.ts";
import { parseIdentity, type Identity } from "../../src/net/identity.ts";
import {
  decodeEntityDelta,
  isNetworkId,
  type EntityDelta,
} from "../../src/net/networkProtocol.ts";
import { isAllowedUsername } from "./chatFilter.ts";
import { isValidPassword } from "./passwords.ts";
import { parseCopy } from "./routes.ts";

// Re-exported so the Worker imports every parser from one module.
export { parseIdentity, type Identity };

/** One copy of a room, such as Downtown #2, or someone's apartment. */
export type RoomCopy = {
  roomId: RoomId;
  copy: number;
  /** An apartment copy's owner (their player id); absent in other rooms. */
  owner?: string;
};
/**
 * What a hibernating room socket keeps: where it is, who it is, their look,
 * and (when known and within attachment size limits) their last accepted pose.
 */
export type Attachment = RoomCopy & {
  identity: Identity;
  look: Look;
  entity?: EntityDelta;
};

/** Largest save upload accepted, in UTF-8 bytes (512 KiB). */
export const MAX_SAVE_BYTES = 524_288;
/** Longest report or ban reason, in UTF-16 code units. */
const MAX_REASON_LENGTH = 200;

/** Reads any JSON value as a field map; non-objects (and null) read as empty,
 * so every parser below fails closed on a wrong shape. */
function fields(value: unknown): Map<string, unknown> {
  return new Map(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
}

/** A roomId, copy and optional apartment owner from a body or attachment. */
function parseRoomCopy(f: Map<string, unknown>): RoomCopy | null {
  const roomId = f.get("roomId");
  const copy = parseCopy(f.get("copy"));
  const owner = f.get("owner");
  if (!isRoomId(roomId) || !copy) return null;
  if (owner === undefined) return { roomId, copy };
  // a player id, as the home route accepts it
  return typeof owner === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(owner)
    ? { roomId, copy, owner }
    : null;
}

/** What a room socket remembers across hibernation. */
export function parseAttachment(value: unknown): Attachment | null {
  const f = fields(value);
  const identity = parseIdentity(f.get("identity"));
  const look = f.get("look");
  const room = parseRoomCopy(f);
  if (!identity || !validateLook(look) || !room) return null;
  const rawEntity = f.get("entity");
  const entity = rawEntity === undefined ? null : decodeEntityDelta(rawEntity);
  // A stored pose that is not this player's own is dropped, not trusted.
  const matched = entity && entity.id === identity.id ? entity : null;
  return matched
    ? { ...room, identity, look: { ...look }, entity: matched }
    : { ...room, identity, look: { ...look } };
}

/**
 * Username and password from a signup or login body, or null if either is
 * malformed or the username is not allowed.
 */
export function parseCredentials(
  body: unknown,
): { username: string; password: string } | null {
  const f = fields(body);
  const username = f.get("username");
  const password = f.get("password");
  return isValidDisplayName(username) &&
    isAllowedUsername(username) &&
    typeof password === "string" &&
    isValidPassword(password)
    ? { username, password }
    : null;
}

// Sorted keys, so field order never decides whether a save changed.
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "object" && item !== null && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : item,
  );
}

/**
 * The save, when loadSave keeps every field exactly as sent. Anything it would
 * repair is rejected, so a bad upload never overwrites the last good save.
 */
export function parseSave(raw: string, fallbackName: string): SaveV1 | null {
  if (new TextEncoder().encode(raw).length > MAX_SAVE_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const save = loadSave(raw, fallbackName);
  return canonical(parsed) === canonical(save) ? save : null;
}

/**
 * A player report: who, why (1 to 200 characters, not blank) and in which room
 * copy. Null when any part is invalid.
 */
export function parseReport(
  body: unknown,
): (RoomCopy & { targetId: string; reason: string }) | null {
  const f = fields(body);
  const targetId = f.get("targetId");
  const reason = f.get("reason");
  const room = parseRoomCopy(f);
  return isNetworkId(targetId) &&
    typeof reason === "string" &&
    reason.trim() !== "" &&
    reason.length <= MAX_REASON_LENGTH &&
    room
    ? { targetId, reason, ...room }
    : null;
}

/** An admin ban: who and why (1 to 200 characters, not blank), or null. */
export function parseBan(
  body: unknown,
): { targetId: string; reason: string } | null {
  const f = fields(body);
  const targetId = f.get("targetId");
  const reason = f.get("reason");
  return isNetworkId(targetId) &&
    typeof reason === "string" &&
    reason.trim() !== "" &&
    reason.length <= MAX_REASON_LENGTH
    ? { targetId, reason }
    : null;
}

/**
 * A block: who, and optionally the room copy both players share. Sending only
 * one of roomId/copy is invalid (null), not "no room".
 * `room` is where both players are now, so the block applies at once. */
export function parseBlock(
  body: unknown,
): { targetId: string; room: RoomCopy | null } | null {
  const f = fields(body);
  const targetId = f.get("targetId");
  if (!isNetworkId(targetId)) return null;
  if (!f.has("roomId") && !f.has("copy")) return { targetId, room: null };
  const room = parseRoomCopy(f);
  return room ? { targetId, room } : null;
}

/** A friend request or unfriending: just who. */
export function parseTarget(body: unknown): string | null {
  const targetId = fields(body).get("targetId");
  return isNetworkId(targetId) ? targetId : null;
}

/** A bounded offer identifier, validated against the authoritative board at settlement. */
function isContractId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z-]+#[0-9]{1,9}$/.test(value);
}

/** Opening or choosing an offer on the account's board. */
export function parseContractAction(body: unknown): ContractAction | null {
  const f = fields(body);
  const action = f.get("action");
  const id = f.get("id");
  if (action === "open") return { action };
  return (action === "accept" || action === "decline") && isContractId(id)
    ? { action, id }
    : null;
}

/** A finished minigame: which one and the score. The server grades it. */
export function parseScoreSubmission(
  body: unknown,
): { game: PrizeGame; score: number; contractId?: string } | null {
  const f = fields(body);
  const game = f.get("game");
  const score = f.get("score");
  const contractId = f.get("contractId");
  return isPrizeGame(game) &&
    typeof score === "number" &&
    Number.isFinite(score) &&
    (contractId === undefined || isContractId(contractId))
    ? { game, score, ...(contractId === undefined ? {} : { contractId }) }
    : null;
}

/** Entering a place, for its first-visit XP. */
export function parseVisit(body: unknown): { roomId: RoomId } | null {
  const roomId = fields(body).get("roomId");
  return isRoomId(roomId) ? { roomId } : null;
}

/** Joining a city event: its kind and which occurrence (the slot). */
export function parseCityEvent(
  body: unknown,
): { kind: CityAttendanceKind; slot: number } | null {
  const f = fields(body);
  const kind = CITY_ATTENDANCE_KINDS.find((k) => k === f.get("kind"));
  const slot = f.get("slot");
  return kind && Number.isSafeInteger(slot) && Number(slot) >= 0
    ? { kind, slot: Number(slot) }
    : null;
}

/** A finished shift: its job, counts, and optional account-scoped settlement ID.
 * Whether a station could have produced the counts is settleShift's call; this
 * only shapes them and rejects any malformed settlementId. */
export function parseShift(
  body: unknown,
): { job: Job; result: ShiftResult; settlementId?: string } | null {
  const f = fields(body);
  const job = f.get("job");
  const right = f.get("right");
  const tips = f.get("tips");
  if (
    !isJob(job) ||
    !Number.isSafeInteger(right) ||
    !Number.isSafeInteger(tips)
  )
    return null;
  if (!f.has("settlementId"))
    return { job, result: { right: Number(right), tips: Number(tips) } };
  const settlementId = f.get("settlementId");
  return isShiftSettlementId(settlementId)
    ? {
        job,
        result: { right: Number(right), tips: Number(tips) },
        settlementId,
      }
    : null;
}

/** A lift: the item taken and the counter (stealth-profile id) it came from.
 * Whether that counter sells it is `liftable`'s call; this only shapes them. */
export function parseLift(
  body: unknown,
): { item: string; store: string } | null {
  const f = fields(body);
  const item = f.get("item");
  const store = f.get("store");
  // Short non-empty ids only; the catalog lookup happens in `liftable`.
  const ok = (v: unknown): v is string =>
    typeof v === "string" && v.length > 0 && v.length <= 64;
  return ok(item) && ok(store) ? { item, store } : null;
}

/** Starting a courier contract: pickup and drop indices. */
export function parseCourierStart(
  body: unknown,
): { pickup: number; drop: number } | null {
  const f = fields(body);
  const pickup = f.get("pickup");
  const drop = f.get("drop");
  return typeof pickup === "number" &&
    Number.isInteger(pickup) &&
    pickup >= 0 &&
    pickup < COURIER_PICKUPS.length &&
    typeof drop === "number" &&
    Number.isInteger(drop) &&
    drop >= 0 &&
    drop < COURIER_DROPS.length
    ? { pickup, drop }
    : null;
}

/** Settling a courier contract: server-issued claim id, outcome and cargo integrity. */
export function parseCourierSettle(
  body: unknown,
): { claimId: string; outcome: CourierResult; health: number } | null {
  const f = fields(body);
  const claimId = f.get("claimId");
  const outcome = f.get("outcome");
  const health = f.get("health");
  return isCourierClaimId(claimId) &&
    isCourierResult(outcome) &&
    typeof health === "number" &&
    Number.isInteger(health) &&
    health >= 0 &&
    health <= 100
    ? { claimId, outcome, health }
    : null;
}

/** The title to show: "<ladder>:<rank 0-9>", or null to show none. */
export function parseTitleChoice(
  body: unknown,
): { title: string | null } | null {
  const title = fields(body).get("title");
  // null clears the chosen title.
  if (title === null) return { title };
  return typeof title === "string" && /^(street|fame|hustle):[0-9]$/.test(title)
    ? { title }
    : null;
}

/**
 * A look from a JSON query parameter; a missing or invalid one falls back to a
 * copy of DEFAULT_LOOK, never null.
 */
export function parseLookParam(param: string | null): Look {
  try {
    const look: unknown = JSON.parse(param ?? "");
    if (validateLook(look)) return { ...look };
  } catch {
    // Missing or corrupt: fall back below.
  }
  return { ...DEFAULT_LOOK };
}
