// The rules of one room copy, independent of the socket host: joining and
// capacity, area-of-interest visibility (120 m in the city), position clamping,
// rate-limited chat, emotes and game relays, blocks, kicks and bans, and the
// recent chat kept for reports. Blocks and bans last only as long as the copy;
// the gateway re-applies stored ones. Pure: sockets, storage and time are
// injected, so Node tests drive it directly; worker/roomInstance.ts is the
// Durable Object adapter. Wire formats are in src/net/networkProtocol.ts.

import { validateHome, type HomeSave } from "../../src/game/home/home.ts";
import {
  mayUse,
  pruneOff,
  switchable,
  toggled,
} from "../../src/game/home/pieceUses.ts";
import { BODY_RADIUS, isBlocked } from "../../src/game/area.ts";
import { validateLook, type Look } from "../../src/game/avatar/look.ts";
import {
  walkInAt,
  localPoint,
  walkInVenueAt,
} from "../../src/game/city/buildings/walkIns.ts";
import { CITY_AREA } from "../../src/game/city/layout.ts";
import { isRoomId, ROOMS, type RoomId } from "../../src/game/rooms.ts";
import { isValidDisplayName } from "../../src/game/save.ts";
import {
  clampToWalkable,
  pointInPolygon,
  type Vec2,
} from "../../src/game/core/walk.ts";
import {
  CLOSE_CODES,
  decodeClientMessage,
  decodeEntityDelta,
  encodeServerMessage,
  isNetworkId,
  MAX_CHAT_LENGTH,
  MAX_ROOM_ENTITIES,
  type BattleMode,
  type EntityDelta,
  type ProfileMessage,
  type ServerMessage,
} from "../../src/net/networkProtocol.ts";
import {
  encodeStreet,
  parseStreet,
} from "../../src/game/city/traffic/streetNote.ts";
import { requiredGameVenue } from "../../src/game/social/sharedVenue.ts";
import { RoomActivities } from "./roomActivities.ts";
import { filterChat } from "./chatFilter.ts";
import { chatDistort, shownBuzz } from "../../src/game/effects/buzz.ts";
import {
  ACCOUNT_CHAT_LIMIT,
  BATTLE_LIMIT,
  BATTLE_REACT_LIMIT,
  BATTLE_VOTE_LIMIT,
  createRateLimiter,
  EMOTE_LIMIT,
  GAME_LIMIT,
  STREET_LIMIT,
  USE_LIMIT,
  VOTE_LIMIT,
  WALK_LIMIT,
  GUEST_CHAT_LIMIT,
  MOVEMENT_LIMIT,
} from "./rateLimit.ts";

// Re-exported so the host maps every CloseReason to its WebSocket close code.
export { CLOSE_CODES };
/** Most players one room copy holds. */
export const ROOM_CAPACITY = 60;
/** Malformed messages a socket may send before it is closed. */
export const MAX_INVALID_MESSAGES = 10;
/** Chat lines the copy keeps for reports, unfiltered. */
export const REPORT_CHAT_LINES = 20;
/**
 * Players see (and hear) only those within this many meters. Rooms are
 * smaller, so it only bites in the city; once out of range a player gets an
 * entity-leave, and back in range their profile and position again.
 */
export const INTEREST_RADIUS = 120;
/** Leaving takes a little further than arriving, so the edge doesn't flicker. */
const INTEREST_SLACK = 10;
/**
 * Maximum city travel speed (m/s) accepted by the server: slightly above the
 * fastest road car (95 m/s), matching streetNote.ts.
 */
export const MAX_CITY_SPEED = 100;
/** Bounded burst credit (m) for packet jitter and exiting a car. */
export const CITY_STEP_SLACK = 4;
/** Hard cap (m) on a single city update even after an idle gap. */
export const MAX_CITY_STEP = 100;
/**
 * How long (ms) after leaving the city a player's last server-accepted
 * position stays trusted for reconnecting inside a walk-in.
 */
export const CITY_RECONNECT_GRACE_MS = 60_000;
/**
 * How long a departed player's rate-limit buckets are kept (ms). A reconnect
 * inside it continues the same budgets instead of starting full ones; it
 * outlasts the slowest refill (a walk token is 20 s, a full bucket 40 s).
 */
export const RATE_LIMIT_GRACE_MS = 60_000;
/** How long (ms) an open runway walk stays open before expiring lazily. */
export const WALK_TTL_MS = 30_000;
/** How long (ms) an active dance battle stays open before expiring lazily (45 s + 5 s slack). */
export const BATTLE_TTL_MS = 50_000;
/** Maximum total reaction pops counted per battle so counts stay bounded. */
const MAX_BATTLE_REACTIONS = 60;

/**
 * Who is joining, as the gateway vouched for them; `look` is validated on join.
 */
export type RoomPlayer = {
  id: string;
  name: string;
  isGuest: boolean;
  isAdmin: boolean;
  look: unknown;
};
/** Whether a join was let in, and why not. */
export type JoinResult =
  | { ok: true }
  | { ok: false; reason: "full" | "banned" | "invalid" | "closed" };
/** Passed to the socket's close callback; the player is already removed. */
export type CloseReason =
  "kicked" | "banned" | "invalid-messages" | "left" | "send-failed" | "closed";
// Every reason RoomCore can close or refuse with needs a code.
CLOSE_CODES satisfies Record<
  CloseReason | Exclude<JoinResult, { ok: true }>["reason"],
  number
>;
/** One chat line as typed, with when it was said (ms). */
export type ChatLine = { id: string; name: string; text: string; at: number };
/**
 * Which room this copy is, its capacity (1 to MAX_ROOM_ENTITIES) and the clock
 * in ms.
 */
export type RoomCoreOptions = {
  roomId: string;
  capacity?: number;
  now: () => number;
  /**
   * An apartment copy: its owner's id. Others (friends, checked by the
   * gateway) come in only while the owner is home with the door unlocked;
   * locking up or leaving sends them out.
   */
  owner?: string;
};

/** A runway walk in progress: who may vote, who has, and the running tally. */
type OpenWalk = {
  walk: number;
  openedAt: number;
  eligible: Set<string>;
  voted: Set<string>;
  slay: number;
  cute: number;
};

/** One active dance battle in Pulse or the Roller Disco. */
type ActiveBattle = {
  battleId: number;
  a: string;
  b: string;
  mode: BattleMode;
  startedAt: number;
  eligible: Set<string>;
  voted: Set<string>;
  ended: Set<string>;
  votesA: number;
  votesB: number;
  reactions: number;
};

/** One connected player in the copy, with their socket callbacks and state. */
type Occupant = {
  id: string;
  name: string;
  look: Look;
  isGuest: boolean;
  isAdmin: boolean;
  send: (message: string) => void;
  close: (reason: CloseReason) => void;
  entity: EntityDelta | null;
  /** Server clock (ms) when `entity` was last accepted. */
  lastMoveAt: number | null;
  /** Remaining burst credit (m) for accumulated city speed validation. */
  cityBudget: number;
  /** The venue the accepted position is in (see RoomCore.venues). */
  venue: RoomId;
  /** Malformed messages so far; the socket closes at MAX_INVALID_MESSAGES. */
  invalid: number;
  /** Who this occupant's client knows about: sent a profile, no leave since. */
  seen: Set<string>;
};

/** One room copy's state and rules, independent of the socket host. */
export class RoomCore {
  private readonly roomId: RoomId;
  private readonly capacity: number;
  private readonly walkable: readonly Vec2[];
  private readonly now: () => number;
  private readonly occupants = new Map<string, Occupant>();
  /** Counts venue changes (and restores); the host reports it to the Directory. */
  private venueChanges = 0;
  // shortcut: blocks and bans live as long as the room copy; the gateway re-applies stored ones on join.
  private readonly blocked = new Set<string>();
  private readonly banned = new Set<string>();
  /**
   * Recently departed occupants' last server-accepted city positions, so a
   * reconnect inside a walk-in can resume safely without allowing untrusted
   * direct interior teleports.
   */
  private readonly lastTrustedCity = new Map<
    string,
    { pos: Vec2; at: number }
  >();
  private readonly chatLog: ChatLine[] = [];
  private readonly movement = createRateLimiter(MOVEMENT_LIMIT);
  private readonly accountChat = createRateLimiter(ACCOUNT_CHAT_LIMIT);
  private readonly guestChat = createRateLimiter(GUEST_CHAT_LIMIT);
  private readonly emotes = createRateLimiter(EMOTE_LIMIT);
  private readonly games = createRateLimiter(GAME_LIMIT);
  private readonly streets = createRateLimiter(STREET_LIMIT);
  private readonly uses = createRateLimiter(USE_LIMIT);
  private readonly walks = createRateLimiter(WALK_LIMIT);
  private readonly votes = createRateLimiter(VOTE_LIMIT);
  private readonly battles = createRateLimiter(BATTLE_LIMIT);
  private readonly battleVotes = createRateLimiter(BATTLE_VOTE_LIMIT);
  private readonly battleReacts = createRateLimiter(BATTLE_REACT_LIMIT);
  private readonly limiters = [
    this.movement,
    this.accountChat,
    this.guestChat,
    this.emotes,
    this.games,
    this.streets,
    this.uses,
    this.walks,
    this.votes,
    this.battles,
    this.battleVotes,
    this.battleReacts,
  ];
  /** Departures in time order, so expired buckets can be pruned from the front. */
  private readonly departed = new Map<string, number>();
  /** Id for the next runway walk opened here. */
  private nextWalk = 1;
  /** Open walks by host player id; expire lazily after WALK_TTL_MS. */
  private readonly openWalks = new Map<string, OpenWalk>();
  /** Id for the next dance battle opened here. */
  private nextBattle = 1;
  /** The one active dance battle in Pulse or the Roller Disco, if any. */
  private activeBattle: ActiveBattle | null = null;
  private readonly owner: string | null;
  private readonly activities: RoomActivities;
  /** The owner's home layout, while they're home. */
  private home: HomeSave | null = null;
  /** Piece keys of the lights and screens switched off, shared by everyone
   * in the apartment; empty (all on) whenever the owner isn't home. */
  private off: string[] = [];

  constructor({
    roomId,
    capacity = ROOM_CAPACITY,
    now,
    owner,
  }: RoomCoreOptions) {
    if (!isRoomId(roomId)) throw new TypeError("Unknown room");
    if (
      !Number.isInteger(capacity) ||
      capacity < 1 ||
      capacity > MAX_ROOM_ENTITIES
    )
      throw new TypeError("Invalid capacity");
    this.roomId = roomId;
    this.capacity = capacity;
    this.walkable = ROOMS[roomId].walkable;
    this.now = now;
    this.owner = owner ?? null;
    this.activities = new RoomActivities(
      now,
      (id) => this.activityLocation(id),
      (a, b) => !this.blocked.has(pairKey(a, b)),
      (id, state) => {
        const occupant = this.occupants.get(id);
        if (occupant)
          this.sendTo(occupant, {
            type: "activity-state",
            roomId: this.roomId,
            ...state,
          });
      },
    );
  }

  /**
   * Admits a player: checks ban, capacity and (for apartments) that the owner
   * is home and unlocked, then sends the snapshot and profiles of everyone
   * they can see and tells those players about them.
   */
  join(
    player: RoomPlayer,
    send: (message: string) => void,
    close: (reason: CloseReason) => void,
  ): JoinResult {
    const occupant = this.admit(player, send, close);
    if (!occupant) return { ok: false, reason: "invalid" };
    if (this.banned.has(player.id)) return { ok: false, reason: "banned" };
    if (this.occupants.size >= this.capacity)
      return { ok: false, reason: "full" };
    // an apartment: a visitor only while its owner is home and unlocked
    if (
      this.owner !== null &&
      player.id !== this.owner &&
      (!this.occupants.has(this.owner) || !this.home || this.home.locked)
    )
      return { ok: false, reason: "closed" };

    this.pruneDeparted(this.now());
    this.departed.delete(player.id);
    this.activities.depart(player.id);
    this.occupants.set(player.id, occupant);
    // City newcomers start with an empty view until their first accepted move.
    const others = [...this.occupants.values()].filter(
      (other) => other !== occupant && this.visible(other, occupant),
    );
    this.sendTo(occupant, {
      type: "snapshot",
      roomId: this.roomId,
      entities: others.flatMap((other) => (other.entity ? [other.entity] : [])),
      // the shared city clock: clients run their lights, walkers and traffic on it
      time: this.now(),
    });
    for (const other of others) {
      occupant.seen.add(other.id);
      this.sendTo(occupant, this.profile(other));
    }
    if (this.occupants.get(player.id) !== occupant) return { ok: true };
    for (const other of others) {
      other.seen.add(occupant.id);
      this.sendTo(other, this.profile(occupant));
    }
    this.broadcastOccupancy();
    // a visitor sees the owner's home as it is
    if (this.home && player.id !== this.owner)
      this.sendTo(occupant, {
        type: "home",
        roomId: this.roomId,
        home: this.home,
      });
    // everyone who joins an apartment, the owner too, is told which lights
    // are off, even when none are: a client that reconnects holding an old
    // list replaces it
    if (this.owner !== null)
      this.sendTo(occupant, {
        type: "pieces",
        roomId: this.roomId,
        off: this.off,
      });
    return { ok: true };
  }

  /**
   * Re-registers a socket that outlived the room's memory (hibernation)
   * without sending anything; when a valid matching `entity` is provided it is
   * clamped and restored so late visitors see stationary occupants at once.
   */
  restore(
    player: RoomPlayer,
    send: (message: string) => void,
    close: (reason: CloseReason) => void,
    entity?: EntityDelta,
  ): boolean {
    const occupant = this.admit(player, send, close);
    if (!occupant) return false;
    const beforeVenue = this.venueChanges;
    if (entity !== undefined) {
      const valid = decodeEntityDelta(entity);
      if (valid && valid.id === player.id) {
        const pos = this.restorePosition(valid.x, valid.z);
        if (pos) {
          const [x, z] = pos;
          occupant.entity = { ...valid, id: player.id, x, z };
          occupant.lastMoveAt = this.now();
          this.enter(occupant, x, z);
        }
      }
    }
    this.occupants.set(player.id, occupant);
    // Always bump venueRevision if enter() didn't, so a stale directory venue
    // from before hibernation is refreshed even without a venue transition.
    if (this.venueChanges === beforeVenue) this.venueChanges++;
    // Rebuild symmetrical visibility from restored positions. City occupants
    // without an accepted position remain hidden, matching join().
    for (const other of this.occupants.values())
      if (other !== occupant && this.visible(other, occupant)) {
        other.seen.add(occupant.id);
        occupant.seen.add(other.id);
      }
    return true;
  }

  /**
   * Removes a player: closes their walk, remembers a city position for
   * reconnects, closes an apartment when its owner leaves, and tells everyone
   * still in range. A no-op for unknown ids.
   */
  leave(id: string): void {
    const occupant = this.occupants.get(id);
    if (!occupant) return;
    const now = this.now();
    this.pruneWalks(now);
    this.pruneBattles(now);
    this.pruneTrustedCity(now);
    if (this.openWalks.has(id)) this.closeWalk(id, false);
    if (
      this.activeBattle &&
      (this.activeBattle.a === id || this.activeBattle.b === id)
    ) {
      this.closeBattle();
    }
    if (this.roomId === "city" && occupant.entity && !this.banned.has(id)) {
      this.lastTrustedCity.set(id, {
        pos: [occupant.entity.x, occupant.entity.z],
        at: now,
      });
    }
    this.occupants.delete(id);
    this.activities.depart(id);
    // the owner going out closes up: visitors go home too
    if (id === this.owner) {
      this.home = null;
      this.off = [];
      this.closeVisitors();
    }
    this.pruneDeparted(now);
    this.departed.set(id, now);
    this.broadcast(occupant, { type: "entity-leave", roomId: this.roomId, id });
    for (const other of this.occupants.values()) other.seen.delete(id);
    this.broadcastOccupancy();
  }

  /**
   * Handles one raw client message. Everything is untrusted: it is decoded and
   * validated, and malformed ones count toward closing the socket.
   */
  handle(id: string, raw: string): void {
    const occupant = this.occupants.get(id);
    if (!occupant) return;
    const message = decodeClientMessage(raw);
    if (!message || (message.type === "join" && !validateLook(message.look))) {
      this.refuse(occupant);
      return;
    }
    // City traffic requires a server-accepted origin. A positionless socket
    // can still establish its position or leave.
    if (
      this.roomId === "city" &&
      !occupant.entity &&
      message.type !== "join" &&
      message.type !== "update" &&
      message.type !== "leave"
    )
      return;
    const now = this.now();
    this.pruneWalks(now);
    this.pruneBattles(now);
    this.pruneDeparted(now);
    this.activities.tick();
    switch (message.type) {
      case "join":
      case "update": {
        const current = occupant.entity;
        // Out-of-order packets are dropped silently.
        if (current && message.entity.timestamp < current.timestamp) return;
        // Over-budget movement is ignored, not punished (jitter bunches packets).
        if (!this.movement.take(id, now)) return;
        // The socket already fixes the room copy, so join's roomId and name are ignored.
        if (
          message.type === "join" &&
          validateLook(message.look) &&
          JSON.stringify(message.look) !== JSON.stringify(occupant.look)
        ) {
          occupant.look = { ...message.look };
          this.broadcast(occupant, this.profile(occupant));
        }
        const pos = this.acceptPosition(
          occupant,
          message.entity.x,
          message.entity.z,
          now,
        );
        if (!pos) {
          // Send back the server's authoritative entity so the client can
          // resync after a rejected sweep, wall clip, or post-gap jump.
          if (occupant.entity) {
            this.sendTo(occupant, {
              type: "delta",
              roomId: this.roomId,
              entity: occupant.entity,
            });
          }
          return;
        }
        const [x, z] = pos;
        occupant.entity = { ...message.entity, id, x, z };
        occupant.lastMoveAt = now;
        this.enter(occupant, x, z);
        this.activities.observe(id);
        // Recompute who sees whom (entering range sends a profile plus the
        // delta); those just shown already got the delta from `sync`.
        const shown = new Set<Occupant>();
        for (const other of this.occupants.values()) {
          if (other === occupant) continue;
          if (this.sync(other, occupant)) shown.add(other);
          this.sync(occupant, other);
        }
        const raw = encodeServerMessage({
          type: "delta",
          roomId: this.roomId,
          entity: occupant.entity,
        });
        for (const other of this.occupants.values())
          if (other.seen.has(id) && !shown.has(other)) this.deliver(other, raw);
        return;
      }
      case "chat": {
        // Guests get the stricter chat budget; over-budget lines are dropped.
        const limiter = occupant.isGuest ? this.guestChat : this.accountChat;
        if (!limiter.take(id, now)) return;
        // Reports need what was typed, so the log keeps the unfiltered text.
        this.chatLog.push({
          id,
          name: occupant.name,
          text: message.text,
          at: now,
        });
        if (this.chatLog.length > REPORT_CHAT_LINES) this.chatLog.shift();
        this.broadcast(occupant, {
          type: "chat",
          roomId: this.roomId,
          id,
          // a few drinks in, vowels stretch, by the tier their moves show
          text: chatDistort(
            filterChat(message.text, { strict: false }),
            shownBuzz(occupant.entity?.action ?? ""),
            now,
            MAX_CHAT_LENGTH,
          ),
        });
        return;
      }
      case "emote":
        // Emote names were validated by decodeClientMessage.
        if (!this.emotes.take(id, now)) return;
        this.broadcast(occupant, {
          type: "emote",
          roomId: this.roomId,
          id,
          emote: message.emote,
        });
        return;
      case "activity":
        if (this.games.take(id, now))
          this.activities.handle(id, message.command);
        return;
      case "game": {
        // only to someone this player can see: never through a block
        const target = this.occupants.get(message.to);
        if (!target || !target.seen.has(id) || !this.games.take(id, now))
          return;
        const need = requiredGameVenue(message.data);
        if (need && (occupant.venue !== need || target.venue !== need)) return;
        this.sendTo(target, {
          type: "game",
          roomId: this.roomId,
          from: id,
          data: message.data,
        });
        return;
      }
      case "street": {
        // a hit on the street, for everyone who sees this player: only a real
        // note, passed on as the server reads it (nothing extra rides along)
        const note = parseStreet(message.data);
        if (!note) {
          this.refuse(occupant);
          return;
        }
        if (!this.streets.take(id, now)) return;
        this.broadcast(occupant, {
          type: "street",
          roomId: this.roomId,
          id,
          data: encodeStreet(note),
        });
        return;
      }
      case "walk": {
        // Turning a walk off ends it with a verdict; turning it on opens one.
        if (!message.on) {
          if (this.openWalks.has(id)) this.closeWalk(id, true);
          return;
        }
        // One open walk per player, and opening is rate limited.
        // Eligible voters are fixed now: those who can see the walker.
        if (this.openWalks.has(id) || !this.walks.take(id, now)) return;
        const eligible = new Set<string>();
        const walk = this.nextWalk++;
        for (const other of this.occupants.values()) {
          if (other !== occupant && this.visible(other, occupant))
            eligible.add(other.id);
        }
        this.openWalks.set(id, {
          walk,
          openedAt: now,
          eligible,
          voted: new Set(),
          slay: 0,
          cute: 0,
        });
        const notice: ServerMessage = {
          type: "walk",
          roomId: this.roomId,
          id,
          on: true,
          walk,
        };
        const raw = encodeServerMessage(notice);
        for (const eid of eligible) {
          const viewer = this.occupants.get(eid);
          if (viewer) this.deliver(viewer, raw);
        }
        return;
      }
      case "vote": {
        // No self-votes; a vote needs the open walk, the right walk number, an
        // eligible voter who has not voted, and the walker still in sight.
        if (message.id === id) return;
        const entry = this.openWalks.get(message.id);
        if (
          !entry ||
          entry.walk !== message.walk ||
          entry.voted.has(id) ||
          !entry.eligible.has(id)
        )
          return;
        const walker = this.occupants.get(message.id);
        if (!walker || !this.visible(occupant, walker)) return;
        if (!this.votes.take(id, now)) return;
        entry.voted.add(id);
        if (message.mark === "slay") entry.slay++;
        else entry.cute++;
        const voters = entry.eligible.size;
        // Omit live counts when fewer than two eligible voters exist so a sole
        // voter's choice stays private until the final verdict.
        const tally: ServerMessage =
          voters < 2
            ? {
                type: "tally",
                roomId: this.roomId,
                id: message.id,
                walk: entry.walk,
                voters,
              }
            : {
                type: "tally",
                roomId: this.roomId,
                id: message.id,
                walk: entry.walk,
                voters,
                slay: entry.slay,
                cute: entry.cute,
              };
        const raw = encodeServerMessage(tally);
        this.deliver(walker, raw);
        for (const eid of entry.eligible) {
          const viewer = this.occupants.get(eid);
          if (viewer && this.visible(viewer, walker)) this.deliver(viewer, raw);
        }
        return;
      }
      case "battle-start": {
        if (this.roomId !== "pulse" && this.roomId !== "roller-rink") return;
        if (this.activeBattle || message.opponentId === id) return;
        const opponent = this.occupants.get(message.opponentId);
        if (!opponent || !this.visible(occupant, opponent)) return;
        if (!this.battles.take(id, now)) return;
        const eligible = new Set<string>();
        for (const other of this.occupants.values()) {
          if (other === occupant || other === opponent) continue;
          if (this.visible(other, occupant) || this.visible(other, opponent)) {
            eligible.add(other.id);
          }
        }
        const battleId = this.nextBattle++;
        this.activeBattle = {
          battleId,
          a: id,
          b: opponent.id,
          mode: message.mode,
          startedAt: now,
          eligible,
          voted: new Set(),
          ended: new Set(),
          votesA: 0,
          votesB: 0,
          reactions: 0,
        };
        const raw = encodeServerMessage({
          type: "battle-state",
          roomId: this.roomId,
          battleId,
          a: id,
          b: opponent.id,
          mode: message.mode,
          startedAt: now,
          eligibleCount: eligible.size,
        });
        this.deliver(occupant, raw);
        this.deliver(opponent, raw);
        for (const eid of eligible) {
          const viewer = this.occupants.get(eid);
          if (viewer) this.deliver(viewer, raw);
        }
        return;
      }
      case "battle-vote": {
        const battle = this.activeBattle;
        if (
          !battle ||
          battle.battleId !== message.battleId ||
          id === battle.a ||
          id === battle.b ||
          battle.voted.has(id) ||
          !battle.eligible.has(id)
        ) {
          return;
        }
        const aOcc = this.occupants.get(battle.a);
        const bOcc = this.occupants.get(battle.b);
        if (
          (!aOcc || !this.visible(occupant, aOcc)) &&
          (!bOcc || !this.visible(occupant, bOcc))
        ) {
          return;
        }
        if (!this.battleVotes.take(id, now)) return;
        battle.voted.add(id);
        if (message.pick === "a") battle.votesA++;
        else battle.votesB++;
        return;
      }
      case "battle-react": {
        const battle = this.activeBattle;
        if (!battle || battle.battleId !== message.battleId) return;
        if (!this.battleReacts.take(id, now)) return;
        const aOcc = this.occupants.get(battle.a);
        const bOcc = this.occupants.get(battle.b);
        if (
          (!aOcc || !this.visible(occupant, aOcc)) &&
          (!bOcc || !this.visible(occupant, bOcc))
        ) {
          return;
        }
        battle.reactions = Math.min(MAX_BATTLE_REACTIONS, battle.reactions + 1);
        const raw = encodeServerMessage({
          type: "battle-react",
          roomId: this.roomId,
          battleId: battle.battleId,
          kind: message.kind,
        });
        if (aOcc) this.deliver(aOcc, raw);
        if (bOcc) this.deliver(bOcc, raw);
        for (const eid of battle.eligible) {
          const viewer = this.occupants.get(eid);
          if (viewer) this.deliver(viewer, raw);
        }
        return;
      }
      case "battle-end": {
        const battle = this.activeBattle;
        if (
          !battle ||
          battle.battleId !== message.battleId ||
          (id !== battle.a && id !== battle.b)
        ) {
          return;
        }
        battle.ended.add(id);
        if (battle.ended.size >= 2) this.closeBattle();
        return;
      }
      case "home": {
        // only the owner, in their own apartment, and only a real layout
        if (id !== this.owner) return;
        const home = validateHome(message.home);
        // Reject a layout validateHome would have to repair (like save uploads).
        if (JSON.stringify(home) !== JSON.stringify(message.home)) return;
        this.home = home;
        // a light whose piece was removed or moved goes back to on
        const kept = pruneOff(this.off, home.furniture);
        const changed = kept.length !== this.off.length;
        this.off = kept;
        // Locking the door sends visitors out; otherwise they get the new layout.
        if (home.locked) this.closeVisitors();
        else
          for (const other of this.occupants.values())
            if (other.id !== id)
              this.sendTo(other, { type: "home", roomId: this.roomId, home });
        if (changed) this.sendPieces();
        return;
      }
      case "use": {
        // the owner and, if they allow it, their guests flip a light or screen
        // that is really in the layout; everyone inside sees the new state
        const home = this.home;
        if (!home || !mayUse(home, id === this.owner)) return;
        if (!this.uses.take(id, now)) return;
        if (!switchable(home.furniture, message.key)) return;
        this.off = toggled(this.off, message.key);
        this.sendPieces();
        return;
      }
      case "leave":
        // A polite goodbye; the final case, so no fall-through.
        this.disconnect(occupant, "left");
    }
  }

  /** Drops expired buckets on room activity without keeping a hibernating room awake. */
  private pruneDeparted(now: number): void {
    for (const [id, at] of this.departed) {
      if (now - at < RATE_LIMIT_GRACE_MS) break;
      this.departed.delete(id);
      for (const limiter of this.limiters) limiter.forget(id);
    }
  }

  /** Closes any open runway walk that has exceeded WALK_TTL_MS. */
  private pruneWalks(now: number): void {
    for (const [walkerId, entry] of [...this.openWalks.entries()]) {
      if (now - entry.openedAt >= WALK_TTL_MS) this.closeWalk(walkerId, true);
    }
  }

  /** Closes the active dance battle if it has exceeded BATTLE_TTL_MS. */
  private pruneBattles(now: number): void {
    if (this.activeBattle && now - this.activeBattle.startedAt >= BATTLE_TTL_MS)
      this.closeBattle();
  }

  /** Closes the active dance battle and broadcasts its final verdict. */
  private closeBattle(): void {
    const battle = this.activeBattle;
    if (!battle) return;
    this.activeBattle = null;
    const raw = encodeServerMessage({
      type: "battle-verdict",
      roomId: this.roomId,
      battleId: battle.battleId,
      votesA: battle.votesA,
      votesB: battle.votesB,
      voters: battle.eligible.size,
      reactions: battle.reactions,
    });
    const aOcc = this.occupants.get(battle.a);
    const bOcc = this.occupants.get(battle.b);
    if (aOcc) this.deliver(aOcc, raw);
    if (bOcc) this.deliver(bOcc, raw);
    for (const eid of battle.eligible) {
      const viewer = this.occupants.get(eid);
      if (
        viewer &&
        ((aOcc && this.visible(viewer, aOcc)) ||
          (bOcc && this.visible(viewer, bOcc)))
      ) {
        this.deliver(viewer, raw);
      }
    }
  }

  /** Closes an open walk, broadcasting `walk off` and optionally `verdict`. */
  private closeWalk(walkerId: string, sendVerdict: boolean): void {
    const entry = this.openWalks.get(walkerId);
    if (!entry) return;
    this.openWalks.delete(walkerId);
    const walker = this.occupants.get(walkerId);
    const offRaw = encodeServerMessage({
      type: "walk",
      roomId: this.roomId,
      id: walkerId,
      on: false,
      walk: entry.walk,
    });
    for (const other of this.occupants.values()) {
      if (other.id === walkerId) continue;
      if (walker ? this.visible(other, walker) : other.seen.has(walkerId))
        this.deliver(other, offRaw);
    }
    if (!sendVerdict || !walker) return;
    const verdictRaw = encodeServerMessage({
      type: "verdict",
      roomId: this.roomId,
      id: walkerId,
      walk: entry.walk,
      slay: entry.slay,
      cute: entry.cute,
      voters: entry.eligible.size,
    });
    this.deliver(walker, verdictRaw);
    for (const other of this.occupants.values()) {
      if (other !== walker && this.visible(other, walker))
        this.deliver(other, verdictRaw);
    }
  }

  /** Tells everyone in the apartment which lights and screens are off. */
  private sendPieces(): void {
    for (const other of this.occupants.values())
      this.sendTo(other, {
        type: "pieces",
        roomId: this.roomId,
        off: this.off,
      });
  }

  /** Counts a malformed message; too many close the socket. */
  private refuse(occupant: Occupant): void {
    if (++occupant.invalid >= MAX_INVALID_MESSAGES)
      this.disconnect(occupant, "invalid-messages");
  }

  /** Sends everyone but the owner out of the apartment. */
  private closeVisitors(): void {
    for (const other of [...this.occupants.values()])
      if (other.id !== this.owner) this.disconnect(other, "closed");
  }

  /**
   * Hides the pair from each other in both directions, for this copy's life
   * (the gateway re-applies stored blocks on join). Idempotent; self-blocks are
   * ignored; works even when one of the pair is not here yet.
   */
  block(byId: string, targetId: string): void {
    const key = pairKey(byId, targetId);
    if (byId === targetId || this.blocked.has(key)) return;
    this.blocked.add(key);
    this.activities.tick();
    const by = this.occupants.get(byId);
    const target = this.occupants.get(targetId);
    if (!by || !target) return;
    by.seen.delete(targetId);
    target.seen.delete(byId);
    this.sendTo(by, {
      type: "entity-leave",
      roomId: this.roomId,
      id: targetId,
    });
    this.sendTo(target, {
      type: "entity-leave",
      roomId: this.roomId,
      id: byId,
    });
  }

  /** Disconnects a player; only admins may, and never another admin. */
  kick(adminId: string, targetId: string): boolean {
    const target = this.occupants.get(targetId);
    if (!this.isAdmin(adminId, targetId) || !target) return false;
    this.disconnect(target, "kicked");
    return true;
  }

  /** Bans the id from this room copy, present or not. */
  ban(adminId: string, targetId: string): boolean {
    if (!this.isAdmin(adminId, targetId)) return false;
    this.enforceBan(targetId);
    return true;
  }

  /**
   * A ban the gateway already authorized (POST /api/admin/ban). Keeps the id
   * out of this copy; true when they were here and got disconnected.
   */
  enforceBan(targetId: string): boolean {
    this.banned.add(targetId);
    this.lastTrustedCity.delete(targetId);
    const target = this.occupants.get(targetId);
    if (target) this.disconnect(target, "banned");
    return target !== undefined;
  }

  /** A copy of the occupant's validated look, or null if not here. */
  look(id: string): Look | null {
    const look = this.occupants.get(id)?.look;
    return look ? { ...look } : null;
  }

  /** Last accepted (clamped) entity for an occupant, or null if unknown. */
  entity(id: string): EntityDelta | null {
    const ent = this.occupants.get(id)?.entity;
    return ent ? { ...ent } : null;
  }

  /** How many players are in the copy now (what the Directory lists). */
  occupancy(): number {
    return this.occupants.size;
  }

  /**
   * Where each occupant is, as a venue: the room itself, or in the city the
   * walk-in venue the accepted (clamped) position is inside. The server
   * derives it; a client never sends one (#668).
   */
  venues(): Record<string, RoomId> {
    return Object.fromEntries(
      [...this.occupants].map(([id, { venue }]) => [id, venue]),
    );
  }

  /** Counts up whenever an occupant's venue changes, so the host reports it. */
  venueRevision(): number {
    return this.venueChanges;
  }

  /** Who is here, for friends' presence. */
  ids(): string[] {
    return [...this.occupants.keys()];
  }

  /** The last `n` chat lines (at most 20), oldest first, for reports. */
  recentChat(n: number): ChatLine[] {
    return this.chatLog
      .slice(Math.max(0, this.chatLog.length - n))
      .map((line) => ({ ...line }));
  }

  /**
   * Validates a joining or restored player (network id, display name, look,
   * not already present) and builds their occupant; null when invalid.
   */
  private admit(
    { id, name, isGuest, isAdmin, look }: RoomPlayer,
    send: (message: string) => void,
    close: (reason: CloseReason) => void,
  ): Occupant | null {
    if (
      !isNetworkId(id) ||
      !isValidDisplayName(name) ||
      !validateLook(look) ||
      this.occupants.has(id)
    )
      return null;
    return {
      id,
      name,
      look: { ...look },
      isGuest,
      isAdmin,
      send,
      close,
      entity: null,
      lastMoveAt: null,
      cityBudget: CITY_STEP_SLACK,
      venue: this.roomId,
      invalid: 0,
      seen: new Set(),
    };
  }

  /**
   * Validates a proposed city position against walkable surfaces, static
   * blockers, and an accumulated time-based speed budget with bounded burst
   * credit. Non-city rooms clamp to their room polygon. Returns null when a
   * city move is rejected so the occupant keeps their last legal position.
   */
  private acceptPosition(
    occupant: Occupant,
    x: number,
    z: number,
    now: number,
  ): Vec2 | null {
    if (this.roomId !== "city") return clampToWalkable(this.walkable, [x, z]);
    const to: Vec2 = [x, z];
    // First position: either a free city point, or (inside a walk-in) only a
    // short hop from where this player was just before they dropped.
    if (!occupant.entity) {
      const saved = this.lastTrustedCity.get(occupant.id);
      this.lastTrustedCity.delete(occupant.id);
      if (!isValidCityPoint(to)) return null;
      const toVenue = walkInVenueAt(to[0], to[1]);
      if (toVenue === null) return to;
      if (
        saved &&
        now - saved.at <= CITY_RECONNECT_GRACE_MS &&
        walkInVenueAt(saved.pos[0], saved.pos[1]) === toVenue &&
        Math.hypot(to[0] - saved.pos[0], to[1] - saved.pos[1]) <=
          CITY_STEP_SLACK
      )
        return to;
      return null;
    }
    const from: Vec2 = [occupant.entity.x, occupant.entity.z];
    // Speed budget: idle time earns credit at MAX_CITY_SPEED, capped per step;
    // leftover credit never stores more than CITY_STEP_SLACK.
    const dtSeconds =
      occupant.lastMoveAt === null
        ? 0
        : Math.max(0, (now - occupant.lastMoveAt) / 1000);
    const available = Math.min(
      MAX_CITY_STEP,
      occupant.cityBudget + MAX_CITY_SPEED * dtSeconds,
    );
    const cost = cityMoveCost(from, to, available);
    if (cost === null) return null;
    occupant.cityBudget = Math.min(CITY_STEP_SLACK, available - cost);
    return to;
  }

  /** Removes expired reconnect snapshots from `lastTrustedCity`. */
  private pruneTrustedCity(now: number): void {
    for (const [id, entry] of this.lastTrustedCity) {
      if (now - entry.at > CITY_RECONNECT_GRACE_MS)
        this.lastTrustedCity.delete(id);
    }
  }

  /**
   * Restores a hibernated entity position: non-city rooms clamp as before;
   * the city re-checks surface and blockers while allowing an already-entered
   * walk-in interior saved by this room copy before hibernation.
   */
  private restorePosition(x: number, z: number): Vec2 | null {
    if (this.roomId !== "city") return clampToWalkable(this.walkable, [x, z]);
    const p: Vec2 = [x, z];
    return isValidCityPoint(p) ? p : null;
  }

  /** The relay is accessible only on the museum's single ground floor,
   * through the city's server-validated movement path. */
  private activityLocation(id: string): Vec2 | null {
    const entity = this.occupants.get(id)?.entity;
    if (this.roomId !== "city" || !entity) return null;
    const walkIn = walkInAt(entity.x, entity.z);
    return walkIn?.venue === "museum"
      ? localPoint(walkIn.floor, [entity.x, entity.z])
      : null;
  }

  /** Moves an occupant to the venue at an accepted position. */
  private enter(occupant: Occupant, x: number, z: number): void {
    const venue =
      this.roomId === "city" ? (walkInVenueAt(x, z) ?? "city") : this.roomId;
    if (venue === occupant.venue) return;
    occupant.venue = venue;
    this.venueChanges++;
  }

  /** The profile message other clients use to draw this occupant. */
  private profile({ id, name, look }: Occupant): ProfileMessage {
    return { type: "profile", roomId: this.roomId, id, name, look };
  }

  /** Admins may act on others, never on themselves. */
  private isAdmin(adminId: string, targetId: string): boolean {
    return adminId !== targetId && !!this.occupants.get(adminId)?.isAdmin;
  }

  /** Whether `a` should know about `b`: not blocked, and close enough. */
  private visible(a: Occupant, b: Occupant): boolean {
    if (this.blocked.has(pairKey(a.id, b.id))) return false;
    // City visibility starts only once both positions are known. Smaller
    // rooms still exchange profiles as soon as a socket joins.
    if (!a.entity || !b.entity) return this.roomId !== "city";
    // Hysteresis: already-seen occupants stay visible a little farther out.
    const reach = INTEREST_RADIUS + (a.seen.has(b.id) ? INTEREST_SLACK : 0);
    return (
      Math.hypot(a.entity.x - b.entity.x, a.entity.z - b.entity.z) <= reach
    );
  }

  /**
   * Brings what `viewer` knows of `other` in line with `visible`: a profile
   * and position on coming into range, a leave on going out. True when
   * `other` was just shown.
   */
  private sync(viewer: Occupant, other: Occupant): boolean {
    const show = this.visible(viewer, other);
    if (show === viewer.seen.has(other.id)) return false;
    if (!show) {
      viewer.seen.delete(other.id);
      this.sendTo(viewer, {
        type: "entity-leave",
        roomId: this.roomId,
        id: other.id,
      });
      return false;
    }
    viewer.seen.add(other.id);
    this.sendTo(viewer, this.profile(other));
    if (other.entity)
      this.sendTo(viewer, {
        type: "delta",
        roomId: this.roomId,
        entity: other.entity,
      });
    return true;
  }

  /** Removes the player, then closes their socket (which may already be dead). */
  private disconnect(occupant: Occupant, reason: CloseReason): void {
    this.leave(occupant.id);
    try {
      occupant.close(reason);
    } catch {
      // The socket is already gone; the player has been removed either way.
    }
  }

  /** Sends to every occupant who currently sees `origin` (respects range and blocks). */
  private broadcast(origin: Occupant, message: ServerMessage): void {
    const raw = encodeServerMessage(message);
    for (const occupant of this.occupants.values())
      if (occupant.seen.has(origin.id)) this.deliver(occupant, raw);
  }

  /** Sends the headcount to everyone, in range or not. */
  private broadcastOccupancy(): void {
    const raw = encodeServerMessage({
      type: "occupancy",
      roomId: this.roomId,
      count: this.occupants.size,
    });
    for (const occupant of this.occupants.values()) this.deliver(occupant, raw);
  }

  /** Encodes and sends one message to one occupant. */
  private sendTo(occupant: Occupant, message: ServerMessage): void {
    this.deliver(occupant, encodeServerMessage(message));
  }

  /** Sends an already-encoded message; a failing socket is dropped as send-failed. */
  private deliver(occupant: Occupant, raw: string): void {
    if (this.occupants.get(occupant.id) !== occupant) return;
    try {
      occupant.send(raw);
    } catch {
      this.disconnect(occupant, "send-failed");
    }
  }
}

/** Order-independent key for a pair of player ids (JSON-encoded, so ids with separators cannot collide). */
function pairKey(a: string, b: string): string {
  return JSON.stringify(a < b ? [a, b] : [b, a]);
}

/** Whether a point is finite, on a city surface and not inside a blocker. */
function isValidCityPoint(p: Vec2): boolean {
  return (
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    CITY_AREA.surfaces.some((surface) => pointInPolygon(surface, p)) &&
    !isBlocked(CITY_AREA, p)
  );
}

/**
 * Returns true when the straight segment from `from` to `to` stays on valid,
 * unblocked city surfaces at <= BODY_RADIUS intervals (smallest walk-in wall
 * is 0.2 m, expanded by 0.35 m each side).
 */
function isSegmentClear(from: Vec2, to: Vec2): boolean {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / BODY_RADIUS));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!isValidCityPoint([from[0] + dx * t, from[1] + dz * t])) return false;
  }
  return true;
}

/**
 * Checks whether a city move from `from` to `to` fits within `available`
 * distance budget and avoids walls/blockers. If the straight sweep clips an
 * obstacle within the same venue (e.g. a corner turn between updates), checks
 * the two axis-aligned L-paths within the same budget. Returns the distance
 * consumed, or null if the move is illegal.
 */
function cityMoveCost(from: Vec2, to: Vec2, available: number): number | null {
  if (!isValidCityPoint(to)) return null;
  const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (distance > available) return null;
  if (isSegmentClear(from, to)) return distance;
  // Allow same-venue L-path recovery for legitimate turns around blockers,
  // never for crossing between outdoor city and a walk-in interior.
  if (walkInVenueAt(from[0], from[1]) !== walkInVenueAt(to[0], to[1]))
    return null;
  const cornerDist = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
  if (cornerDist > available) return null;
  const corners: Vec2[] = [
    [from[0], to[1]],
    [to[0], from[1]],
  ];
  for (const corner of corners) {
    if (
      isValidCityPoint(corner) &&
      isSegmentClear(from, corner) &&
      isSegmentClear(corner, to)
    )
      return cornerDist;
  }
  return null;
}
