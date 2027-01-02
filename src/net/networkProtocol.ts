// The wire protocol between room clients and the server: message types,
// size limits, and decoders that validate every untrusted packet (decode*
// returns null on anything off) plus the encoders that refuse invalid
// messages. Shared by the Worker (server/), the in-memory server in
// ./roomNetworkSync.ts and the browser client in ./client/. Pure; no I/O.
// Frames are JSON text of at most MAX_PACKET_BYTES; entities travel as compact
// tuples [id, x, z, yaw, action, timestamp].
import {
  decodeActivityCommand,
  decodeActivityState,
  type ActivityCommand,
  type ActivityState,
} from "./activityProtocol.ts";
import {
  copySharedBouquet,
  validateBouquet,
  type Bouquet,
} from "../game/venues/dining/florist.ts";
import { MAX_WEAR_CODE } from "../game/avatar/wardrobe.ts";
import { cleanAquascape, type Aquascape } from "../game/home/aquascape.ts";

/** World-space limits also bound untrusted local/remote transport inputs. */
/** Largest |x| or |z| accepted, in meters. */
export const MAX_COORDINATE = 100_000;
/** Most entities (players) in one room copy; also the cap on any head count. */
export const MAX_ROOM_ENTITIES = 512;
/** Longest chat line, in characters. */
export const MAX_CHAT_LENGTH = 120;
/** Longest display name, in characters. */
const MAX_NAME_LENGTH = 32;
/** Largest frame accepted, in characters and in UTF-8 bytes. */
const MAX_PACKET_BYTES = 65_536;
/** The latest time a `Date` holds, ms: the bound for a server clock stamp. */
const MAX_SERVER_TIME = 8.64e15;

/**
 * WebSocket close codes for room sockets (4xxx are application codes). The
 * client treats most as final (no reconnect); see WebSocketTransport.ts.
 */
export const CLOSE_CODES = {
  left: 1000,
  invalid: 4000,
  full: 4001,
  kicked: 4002,
  banned: 4003,
  "invalid-messages": 4004,
  "send-failed": 4005,
  /** An apartment you can't come in to: locked, or nobody home. */
  closed: 4006,
  replaced: 4009,
} as const;

/** Floor position in meters on the XZ plane; yaw in radians within (-π, π]. */
export type EntityDelta = {
  id: string;
  x: number;
  z: number;
  yaw: number;
  action: string;
  timestamp: number;
};
/** Opaque here; the game layer's `validateLook` decides catalog validity. */
export type LookShape = Record<string, string>;
/** Client: enter a room with a name, look and starting pose. */
export type JoinRoomMessage = {
  type: "join";
  roomId: string;
  /** Untrusted: the server replaces it with the session's name. */
  name: string;
  look: LookShape;
  entity: EntityDelta;
};
/** Client: leave the current room, staying connected. */
export type LeaveRoomMessage = { type: "leave" };
/** Client: the sender's new pose. */
export type EntityUpdateMessage = { type: "update"; entity: EntityDelta };
/** Client: a chat line (1 to MAX_CHAT_LENGTH characters). */
export type ChatMessage = { type: "chat"; text: string };
/** Furniture in a home layout, at most this many pieces. */
export const MAX_HOME_ITEMS = 200;
/**
 * A home layout as it travels: the door and the furniture. Opaque here; the
 * game layer's `validateHome` decides what's really in it.
 */
export type HomeShape = {
  locked: boolean;
  /** What visiting friends may do: look only, or also use things. */
  guests: "look" | "use";
  furniture: Record<string, unknown>[];
  aquascape?: Aquascape;
  sharedBouquet?: Bouquet;
};
/** The owner's home layout, sent to their own apartment copy. */
export type HomeMessage = { type: "home"; home: HomeShape };
/**
 * Using a light or screen in an apartment, named by its piece key
 * (src/game/home/pieceUses.ts). The server checks it against the owner's
 * layout and their guest setting, then flips it for everyone inside.
 */
export type UseMessage = { type: "use"; key: string };
/** Longest piece key: a catalog id, `@`, and a cell. */
export const MAX_PIECE_KEY = 64;
/** An emote name (up to 24 characters), shown over the sender. */
export type EmoteMessage = { type: "emote"; emote: string };
/** A move in a game between two players, passed on to `to` only. */
export type GameMessage = { type: "game"; to: string; data: string };
/** Longest `data` payload of a game or street message, in characters. */
export const MAX_GAME_DATA = 200;
/**
 * A hit on the city's street (a walker knocked down, a car stopped), for
 * everyone who sees the sender. `data` is a street note
 * (src/game/city/traffic/streetNote.ts), which the game layer validates.
 */
export type StreetMessage = { type: "street"; data: string };
/** A positive-only fashion show vote mark. */
export type VoteMark = "slay" | "cute";
/** Announces opening or closing a runway walk in the current room copy. */
export type WalkMessage = { type: "walk"; on: boolean };
/** Casts one positive vote for an open walk's walker. */
export type VoteMessage = {
  type: "vote";
  id: string;
  walk: number;
  mark: VoteMark;
};
/** Dance battle mode: 1v1 competitive battle or co-op mirror duet. */
export type BattleMode = "battle" | "duet";
/** Positive-only dance battle vote pick. */
export type BattlePick = "a" | "b";
/** Positive-only crowd reaction pop during a dance battle. */
export type BattleReaction = "fire" | "slay" | "encore";
/** Starts a dance battle or duet with `opponentId` in Pulse or the Roller Disco. */
export type BattleStartMessage = {
  type: "battle-start";
  opponentId: string;
  mode: BattleMode;
};
/** Casts one vote for battler A or B in an active dance battle. */
export type BattleVoteMessage = {
  type: "battle-vote";
  battleId: number;
  pick: BattlePick;
};
/** Sends a crowd cheer reaction pop during an active dance battle. */
export type BattleReactMessage = {
  type: "battle-react";
  battleId: number;
  kind: BattleReaction;
};
/** Reports a battler's finished performance score (0-100 int) at buzzer. */
export type BattleEndMessage = {
  type: "battle-end";
  battleId: number;
  perf: number;
};
/** Every message a client may send. */
export type ClientMessage =
  | { type: "activity"; command: ActivityCommand }
  | JoinRoomMessage
  | LeaveRoomMessage
  | EntityUpdateMessage
  | ChatMessage
  | EmoteMessage
  | GameMessage
  | StreetMessage
  | WalkMessage
  | VoteMessage
  | BattleStartMessage
  | BattleVoteMessage
  | BattleReactMessage
  | BattleEndMessage
  | HomeMessage
  | UseMessage;
/** Server: everyone already in the room, sent to a client right after it joins. */
export type RoomSnapshotMessage = {
  type: "snapshot";
  roomId: string;
  entities: EntityDelta[];
  /** The server's clock (epoch ms) when it sent this: the shared city clock
   * (src/game/core/clock.ts). Absent from an older server. */
  time?: number;
};
/** Server: one entity's new state, relayed to the others in the room. */
export type EntityDeltaBroadcast = {
  type: "delta";
  roomId: string;
  entity: EntityDelta;
};
/** Server: an entity left the room. */
export type EntityLeaveBroadcast = {
  type: "entity-leave";
  roomId: string;
  id: string;
};
/** Server: a chat line relayed with the sender's id. */
export type ChatBroadcast = ChatMessage & { roomId: string; id: string };
/** Server: an emote relayed with the sender's id. */
export type EmoteBroadcast = EmoteMessage & { roomId: string; id: string };
/** Server: a game move passed from `from` to its one recipient. */
export type GameRelay = {
  type: "game";
  roomId: string;
  from: string;
  data: string;
};
/** Server: a street note relayed to players who can see the sender. */
export type StreetBroadcast = StreetMessage & { roomId: string; id: string };
/** Broadcast when a visible player opens or closes a runway walk. */
export type WalkBroadcast = {
  type: "walk";
  roomId: string;
  id: string;
  on: boolean;
  walk: number;
};
/** Running aggregate counts for an open walk; `slay` and `cute` are omitted
 * when fewer than two eligible voters exist so a sole voter stays private. */
export type TallyBroadcast = {
  type: "tally";
  roomId: string;
  id: string;
  walk: number;
  voters: number;
  slay?: number;
  cute?: number;
};
/** Final vote verdict sent when a runway walk closes. */
export type VerdictMessage = {
  type: "verdict";
  roomId: string;
  id: string;
  walk: number;
  slay: number;
  cute: number;
  voters: number;
};
/** Broadcast when a dance battle starts in Pulse or the Roller Disco. */
export type BattleStateBroadcast = {
  type: "battle-state";
  roomId: string;
  battleId: number;
  a: string;
  b: string;
  mode: BattleMode;
  startedAt: number;
  eligibleCount: number;
};
/** Broadcast when a spectator sends a reaction pop during a dance battle. */
export type BattleReactBroadcast = {
  type: "battle-react";
  roomId: string;
  battleId: number;
  kind: BattleReaction;
};
/** Final vote verdict broadcast when a dance battle closes. */
export type BattleVerdictMessage = {
  type: "battle-verdict";
  roomId: string;
  battleId: number;
  votesA: number;
  votesB: number;
  voters: number;
  reactions: number;
};
/** Server: the room's head count, sent on every join and leave. */
export type RoomOccupancyMessage = {
  type: "occupancy";
  roomId: string;
  count: number;
};
/** Server: a player's name and look (the server's name, not the client's claim). */
export type ProfileMessage = {
  type: "profile";
  roomId: string;
  id: string;
  name: string;
  look: LookShape;
};
/** The owner's home layout, as a visitor's client draws it. */
export type HomeBroadcast = HomeMessage & { roomId: string };
/** The piece keys switched off in an apartment, for everyone inside. */
export type PiecesBroadcast = {
  type: "pieces";
  roomId: string;
  off: string[];
};
/** Every message the server may send. */
export type ServerMessage =
  | ({ type: "activity-state"; roomId: string } & ActivityState)
  | HomeBroadcast
  | PiecesBroadcast
  | RoomSnapshotMessage
  | EntityDeltaBroadcast
  | EntityLeaveBroadcast
  | ChatBroadcast
  | EmoteBroadcast
  | GameRelay
  | StreetBroadcast
  | WalkBroadcast
  | TallyBroadcast
  | VerdictMessage
  | BattleStateBroadcast
  | BattleReactBroadcast
  | BattleVerdictMessage
  | RoomOccupancyMessage
  | ProfileMessage;

/** Parses a text frame (size-capped, may throw on bad JSON); non-strings pass through as already-decoded values. */
function parse(raw: unknown): unknown {
  if (typeof raw !== "string") return raw;
  return raw.length <= MAX_PACKET_BYTES &&
    new TextEncoder().encode(raw).length <= MAX_PACKET_BYTES
    ? JSON.parse(raw)
    : null;
}
/** A plain non-array object. */
function record(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}
/** A non-blank string of 1 to `max` characters. */
function text(value: unknown, max: number): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= max &&
    value.trim().length > 0
  );
}
/** A player or entity id: non-blank text of at most 32 characters. */
export function isNetworkId(value: unknown): value is string {
  return text(value, 32);
}
/** A runway walk serial: a non-negative safe integer. */
function isWalkNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
/** A head count or vote tally: an integer from 0 to MAX_ROOM_ENTITIES. */
function isCount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_ROOM_ENTITIES
  );
}
/** One of the two vote marks. */
function isVoteMark(value: unknown): value is VoteMark {
  return value === "slay" || value === "cute";
}
function isBattleMode(value: unknown): value is BattleMode {
  return value === "battle" || value === "duet";
}
function isBattlePick(value: unknown): value is BattlePick {
  return value === "a" || value === "b";
}
function isBattleReaction(value: unknown): value is BattleReaction {
  return value === "fire" || value === "slay" || value === "encore";
}
function isPerf(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 100
  );
}
/** A finite number within +-MAX_COORDINATE. */
function coordinate(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= MAX_COORDINATE
  );
}
/** Maps any finite angle into (-π, π]. */
export function normalizeYaw(yaw: number): number {
  return yaw - 2 * Math.PI * Math.ceil((yaw - Math.PI) / (2 * Math.PI));
}
/** Longest value of the `makeup` field: a wide code ("!" then two base-36
 * digits for each of 35 catalogs) plus four `|#rrggbb` RGB colors (blush,
 * highlight, liner, lashes) is 103; the limit leaves room for a few more
 * catalogs. */
export const MAX_MAKEUP_CODE = 112;
/** Longest value of the `jewelry` field: 30 base chars plus up to 15 custom
 * `<slot>#rrggbb:#rrggbb` entries separated by commas (285 chars total). */
const MAX_JEWELRY_CODE = 352;
/** Longest `face` code: 12 preset and slider digits, `~` and 20 fine letters,
 * a `^` pattern index (3), then two `|#rrggbb` iris colors is 52. */
export const MAX_FACE_CODE = 64;
/** A plain object with at most 24 string entries, keys up to 32 characters,
 * and values up to 48 (wear up to 400, jewelry up to 352, makeup up to 112,
 * face up to 64). Each limit matches what validateLook accepts, so no valid
 * look is refused on the wire. */
export function isLookShape(value: unknown): value is LookShape {
  if (!record(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return false;
  const entries = Object.entries(value);
  return (
    entries.length <= 24 &&
    entries.every(
      ([key, item]) =>
        key.length <= 32 &&
        typeof item === "string" &&
        item.length <=
          (key === "jewelry"
            ? MAX_JEWELRY_CODE
            : key === "makeup"
              ? MAX_MAKEUP_CODE
              : key === "face"
                ? MAX_FACE_CODE
                : key === "wear"
                  ? MAX_WEAR_CODE
                  : 48),
    )
  );
}
/**
 * Validates a home layout: boolean lock, guest mode, at most MAX_HOME_ITEMS
 * furniture records (deep-copied), and optional aquascape and shared bouquet,
 * which must be valid when present.
 */
function homeShape(value: unknown): HomeShape | null {
  if (!record(value) || typeof value.locked !== "boolean") return null;
  const guests = value.guests;
  if (guests !== "look" && guests !== "use") return null;
  const items = value.furniture;
  if (
    !Array.isArray(items) ||
    items.length > MAX_HOME_ITEMS ||
    !items.every(record)
  )
    return null;
  // detached from the caller's objects, like every other decoded packet
  const copy: unknown = JSON.parse(JSON.stringify(items));
  const furniture = Array.isArray(copy) ? copy.filter(record) : [];
  const aquascape = cleanAquascape(value.aquascape);
  if ("aquascape" in value && !aquascape) return null;
  const bouquet = value.sharedBouquet;
  const sharedBouquet = validateBouquet(bouquet)
    ? copySharedBouquet(bouquet)
    : undefined;
  if ("sharedBouquet" in value && !sharedBouquet) return null;
  return {
    locked: value.locked,
    guests,
    furniture,
    ...(aquascape ? { aquascape } : {}),
    ...(sharedBouquet ? { sharedBouquet } : {}),
  };
}
/** A copy of a valid look, or null. */
function look(value: unknown): LookShape | null {
  return isLookShape(value) ? Object.fromEntries(Object.entries(value)) : null;
}
/** Decodes an entity from a tuple or object: id, finite coordinates, finite yaw (normalized), action up to 24 characters, non-negative timestamp (ms). */
function entity(raw: unknown): EntityDelta | null {
  const value = parse(raw);
  let id: unknown, x: unknown, z: unknown;
  let yaw: unknown, action: unknown, timestamp: unknown;
  if (Array.isArray(value)) {
    if (value.length !== 6) return null;
    const tuple: unknown[] = value;
    [id, x, z, yaw, action, timestamp] = tuple;
  } else if (record(value)) {
    ({ id, x, z, yaw, action, timestamp } = value);
  } else return null;
  if (
    !isNetworkId(id) ||
    !coordinate(x) ||
    !coordinate(z) ||
    typeof yaw !== "number" ||
    !Number.isFinite(yaw) ||
    !text(action, 24) ||
    typeof timestamp !== "number" ||
    !Number.isFinite(timestamp) ||
    timestamp < 0
  )
    return null;
  return { id, x, z, yaw: normalizeYaw(yaw), action, timestamp };
}

/** Accept a compact tuple/string or a domain object; never retain input references. */
export function decodeEntityDelta(raw: unknown): EntityDelta | null {
  try {
    return entity(raw);
  } catch {
    return null;
  }
}
/** Rounds to 1/scale (100 gives centimeters) to shrink the encoded frame. */
function round(value: number, scale: number): number {
  return Math.round(value * scale) / scale;
}
/** The compact wire form of an entity: x and z to 1 cm, yaw to 0.001 rad. */
function tuple(
  delta: EntityDelta,
): [string, number, number, number, string, number] {
  return [
    delta.id,
    round(delta.x, 100),
    round(delta.z, 100),
    round(delta.yaw, 1000),
    delta.action,
    delta.timestamp,
  ];
}
/** <48 UTF-8 bytes for standard short IDs/actions; longer validated IDs cost more. */
export function encodeEntityDelta(delta: EntityDelta): string {
  const valid = decodeEntityDelta(delta);
  if (!valid) throw new TypeError("Invalid entity delta");
  return JSON.stringify(tuple(valid));
}

/** Validates a frame from a client; null for anything invalid, unknown or oversized. Never throws. */
export function decodeClientMessage(raw: unknown): ClientMessage | null {
  try {
    const value = parse(raw);
    if (!record(value)) return null;
    switch (value.type) {
      case "join": {
        const { roomId, name } = value;
        const delta = entity(value.entity);
        const shape = look(value.look);
        return text(roomId, 64) && text(name, MAX_NAME_LENGTH) && shape && delta
          ? { type: "join", roomId, name, look: shape, entity: delta }
          : null;
      }
      case "leave":
        return { type: "leave" };
      case "update": {
        const delta = entity(value.entity);
        return delta ? { type: "update", entity: delta } : null;
      }
      case "chat": {
        const content = value.text;
        return text(content, MAX_CHAT_LENGTH)
          ? { type: "chat", text: content }
          : null;
      }
      case "emote": {
        const emote = value.emote;
        return text(emote, 24) ? { type: "emote", emote } : null;
      }
      case "activity": {
        const command = decodeActivityCommand(value.command);
        return command ? { type: "activity", command } : null;
      }
      case "game": {
        const { to, data } = value;
        return isNetworkId(to) && text(data, MAX_GAME_DATA)
          ? { type: "game", to, data }
          : null;
      }
      case "street":
        return text(value.data, MAX_GAME_DATA)
          ? { type: "street", data: value.data }
          : null;
      case "walk":
        return typeof value.on === "boolean"
          ? { type: "walk", on: value.on }
          : null;
      case "vote": {
        const { id, walk, mark } = value;
        return isNetworkId(id) && isWalkNumber(walk) && isVoteMark(mark)
          ? { type: "vote", id, walk, mark }
          : null;
      }
      case "battle-start": {
        const { opponentId, mode } = value;
        return isNetworkId(opponentId) && isBattleMode(mode)
          ? { type: "battle-start", opponentId, mode }
          : null;
      }
      case "battle-vote": {
        const { battleId, pick } = value;
        return isWalkNumber(battleId) && isBattlePick(pick)
          ? { type: "battle-vote", battleId, pick }
          : null;
      }
      case "battle-react": {
        const { battleId, kind } = value;
        return isWalkNumber(battleId) && isBattleReaction(kind)
          ? { type: "battle-react", battleId, kind }
          : null;
      }
      case "battle-end": {
        const { battleId, perf } = value;
        return isWalkNumber(battleId) && isPerf(perf)
          ? { type: "battle-end", battleId, perf }
          : null;
      }
      case "home": {
        const home = homeShape(value.home);
        return home ? { type: "home", home } : null;
      }
      case "use":
        return text(value.key, MAX_PIECE_KEY)
          ? { type: "use", key: value.key }
          : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/**
 * Validates a frame from the server; null for anything invalid. Never throws.
 * Every server message names a room. Tallies hide per-mark counts below two
 * voters; snapshots drop an implausible `time` rather than refusing.
 */
export function decodeServerMessage(raw: unknown): ServerMessage | null {
  try {
    const value = parse(raw);
    if (!record(value)) return null;
    const roomId = value.roomId;
    if (!text(roomId, 64)) return null;
    switch (value.type) {
      case "snapshot": {
        const entries = value.entities;
        if (!Array.isArray(entries) || entries.length > MAX_ROOM_ENTITIES)
          return null;
        const entities: EntityDelta[] = [];
        const ids = new Set<string>();
        for (const entry of entries) {
          const delta = entity(entry);
          if (!delta || ids.has(delta.id)) return null;
          ids.add(delta.id);
          entities.push(delta);
        }
        // a time that is not a plausible date is dropped, never trusted
        const time = value.time;
        return typeof time === "number" &&
          Number.isInteger(time) &&
          time >= 0 &&
          time <= MAX_SERVER_TIME
          ? { type: "snapshot", roomId, entities, time }
          : { type: "snapshot", roomId, entities };
      }
      case "delta": {
        const delta = entity(value.entity);
        return delta ? { type: "delta", roomId, entity: delta } : null;
      }
      case "entity-leave": {
        const id = value.id;
        return isNetworkId(id) ? { type: "entity-leave", roomId, id } : null;
      }
      case "chat": {
        const id = value.id,
          content = value.text;
        return isNetworkId(id) && text(content, MAX_CHAT_LENGTH)
          ? { type: "chat", roomId, id, text: content }
          : null;
      }
      case "emote": {
        const id = value.id,
          emote = value.emote;
        return isNetworkId(id) && text(emote, 24)
          ? { type: "emote", roomId, id, emote }
          : null;
      }
      case "activity-state": {
        const state = decodeActivityState(value);
        return state ? { type: "activity-state", roomId, ...state } : null;
      }
      case "game": {
        const { from, data } = value;
        return isNetworkId(from) && text(data, MAX_GAME_DATA)
          ? { type: "game", roomId, from, data }
          : null;
      }
      case "street": {
        const { id, data } = value;
        return isNetworkId(id) && text(data, MAX_GAME_DATA)
          ? { type: "street", roomId, id, data }
          : null;
      }
      case "walk": {
        const { id, on, walk } = value;
        return isNetworkId(id) && typeof on === "boolean" && isWalkNumber(walk)
          ? { type: "walk", roomId, id, on, walk }
          : null;
      }
      case "tally": {
        const { id, walk, voters, slay, cute } = value;
        if (!isNetworkId(id) || !isWalkNumber(walk) || !isCount(voters))
          return null;
        if (voters < 2)
          return slay === undefined && cute === undefined
            ? { type: "tally", roomId, id, walk, voters }
            : null;
        return isCount(slay) && isCount(cute) && slay + cute <= voters
          ? { type: "tally", roomId, id, walk, voters, slay, cute }
          : null;
      }
      case "verdict": {
        const { id, walk, slay, cute, voters } = value;
        return isNetworkId(id) &&
          isWalkNumber(walk) &&
          isCount(slay) &&
          isCount(cute) &&
          isCount(voters) &&
          slay + cute <= voters
          ? { type: "verdict", roomId, id, walk, slay, cute, voters }
          : null;
      }
      case "battle-state": {
        const { battleId, a, b, mode, startedAt, eligibleCount } = value;
        return isWalkNumber(battleId) &&
          isNetworkId(a) &&
          isNetworkId(b) &&
          isBattleMode(mode) &&
          typeof startedAt === "number" &&
          Number.isSafeInteger(startedAt) &&
          startedAt >= 0 &&
          isCount(eligibleCount)
          ? {
              type: "battle-state",
              roomId,
              battleId,
              a,
              b,
              mode,
              startedAt,
              eligibleCount,
            }
          : null;
      }
      case "battle-react": {
        const { battleId, kind } = value;
        return isWalkNumber(battleId) && isBattleReaction(kind)
          ? { type: "battle-react", roomId, battleId, kind }
          : null;
      }
      case "battle-verdict": {
        const { battleId, votesA, votesB, voters, reactions } = value;
        return isWalkNumber(battleId) &&
          isCount(votesA) &&
          isCount(votesB) &&
          isCount(voters) &&
          isCount(reactions) &&
          votesA + votesB <= voters
          ? {
              type: "battle-verdict",
              roomId,
              battleId,
              votesA,
              votesB,
              voters,
              reactions,
            }
          : null;
      }
      case "home": {
        const home = homeShape(value.home);
        return home ? { type: "home", roomId, home } : null;
      }
      case "pieces": {
        const off = value.off;
        return Array.isArray(off) &&
          off.length <= MAX_HOME_ITEMS &&
          off.every((key): key is string => text(key, MAX_PIECE_KEY))
          ? { type: "pieces", roomId, off: [...off] }
          : null;
      }
      case "occupancy": {
        const count = value.count;
        return typeof count === "number" &&
          Number.isInteger(count) &&
          count >= 0 &&
          count <= MAX_ROOM_ENTITIES
          ? { type: "occupancy", roomId, count }
          : null;
      }
      case "profile": {
        const { id, name } = value;
        const shape = look(value.look);
        return isNetworkId(id) && text(name, MAX_NAME_LENGTH) && shape
          ? { type: "profile", roomId, id, name, look: shape }
          : null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

/** Encodes a client message; throws a TypeError if the message fails the same
 * field validation `decodeClientMessage` applies. The serialized frame's size
 * (MAX_PACKET_BYTES) is only checked when decoding, not here. */
export function encodeClientMessage(message: ClientMessage): string {
  const valid = decodeClientMessage(message);
  if (!valid) throw new TypeError("Invalid client message");
  return JSON.stringify(
    valid.type === "join" || valid.type === "update"
      ? { ...valid, entity: tuple(valid.entity) }
      : valid,
  );
}
/** Encodes a server message; throws a TypeError if the message fails the same
 * field validation `decodeServerMessage` applies. The serialized frame's size
 * (MAX_PACKET_BYTES) is only checked when decoding, not here. */
export function encodeServerMessage(message: ServerMessage): string {
  const valid = decodeServerMessage(message);
  if (!valid) throw new TypeError("Invalid server message");
  if (valid.type === "snapshot")
    return JSON.stringify({ ...valid, entities: valid.entities.map(tuple) });
  return JSON.stringify(
    valid.type === "delta" ? { ...valid, entity: tuple(valid.entity) } : valid,
  );
}
