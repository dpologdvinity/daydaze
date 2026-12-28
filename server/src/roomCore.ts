// The rules of one room copy, independent of the socket host: joining and
// capacity, area-of-interest visibility (120 m in the city), position clamping,
// rate-limited chat, emotes and game relays, blocks, kicks and bans, and the
// recent chat kept for reports. Blocks and bans last only as long as the copy;
// the gateway re-applies stored ones.

import { validateHome, type HomeSave } from "../../src/game/home/home.ts";
import {
  mayUse,
  pruneOff,
  switchable,
  toggled,
} from "../../src/game/home/pieceUses.ts";
import { BODY_RADIUS, isBlocked } from "../../src/game/area.ts";
import { validateLook, type Look } from "../../src/game/avatar/look.ts";
import { walkInVenueAt } from "../../src/game/city/buildings/walkIns.ts";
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
  type EntityDelta,
  type ProfileMessage,
  type ServerMessage,
} from "../../src/net/networkProtocol.ts";
import {
  encodeStreet,
  parseStreet,
} from "../../src/game/city/traffic/streetNote.ts";
import { filterChat } from "./chatFilter.ts";
import { chatDistort, shownBuzz } from "../../src/game/effects/buzz.ts";
import {
  ACCOUNT_CHAT_LIMIT,
  createRateLimiter,
  EMOTE_LIMIT,
  GAME_LIMIT,
  STREET_LIMIT,
  USE_LIMIT,
  GUEST_CHAT_LIMIT,
  MOVEMENT_LIMIT,
} from "./rateLimit.ts";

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
/** Small per-update distance slack (m) for packet jitter and exiting a car. */
export const CITY_STEP_SLACK = 4;
/** Hard cap (m) on a single city update even after an idle gap. */
export const MAX_CITY_STEP = 100;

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
  /** The venue the accepted position is in (see RoomCore.venues). */
  venue: RoomId;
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
  private venueChanges = 0;
  // shortcut: blocks and bans live as long as the room copy; the gateway re-applies stored ones on join.
  private readonly blocked = new Set<string>();
  private readonly banned = new Set<string>();
  private readonly chatLog: ChatLine[] = [];
  private readonly movement = createRateLimiter(MOVEMENT_LIMIT);
  private readonly accountChat = createRateLimiter(ACCOUNT_CHAT_LIMIT);
  private readonly guestChat = createRateLimiter(GUEST_CHAT_LIMIT);
  private readonly emotes = createRateLimiter(EMOTE_LIMIT);
  private readonly games = createRateLimiter(GAME_LIMIT);
  private readonly streets = createRateLimiter(STREET_LIMIT);
  private readonly uses = createRateLimiter(USE_LIMIT);
  private readonly owner: string | null;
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
  }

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

    this.occupants.set(player.id, occupant);
    // with no position yet the newcomer sees everyone; their first move trims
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
    // Set symmetrical visibility based on restored positions (or everyone when
    // either position is still unknown, matching join()).
    for (const other of this.occupants.values())
      if (other !== occupant && this.visible(other, occupant)) {
        other.seen.add(occupant.id);
        occupant.seen.add(other.id);
      }
    return true;
  }

  leave(id: string): void {
    const occupant = this.occupants.get(id);
    if (!occupant) return;
    this.occupants.delete(id);
    // the owner going out closes up: visitors go home too
    if (id === this.owner) {
      this.home = null;
      this.off = [];
      this.closeVisitors();
    }
    for (const limiter of [
      this.movement,
      this.accountChat,
      this.guestChat,
      this.emotes,
      this.games,
      this.streets,
      this.uses,
    ])
      limiter.forget(id);
    this.broadcast(occupant, { type: "entity-leave", roomId: this.roomId, id });
    for (const other of this.occupants.values()) other.seen.delete(id);
    this.broadcastOccupancy();
  }

  handle(id: string, raw: string): void {
    const occupant = this.occupants.get(id);
    if (!occupant) return;
    const message = decodeClientMessage(raw);
    if (!message || (message.type === "join" && !validateLook(message.look))) {
      this.refuse(occupant);
      return;
    }
    const now = this.now();
    switch (message.type) {
      case "join":
      case "update": {
        const current = occupant.entity;
        if (current && message.entity.timestamp < current.timestamp) return;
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
        if (!pos) return;
        const [x, z] = pos;
        occupant.entity = { ...message.entity, id, x, z };
        occupant.lastMoveAt = now;
        this.enter(occupant, x, z);
        // coming into range sends the delta along with the profile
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
        if (!this.emotes.take(id, now)) return;
        this.broadcast(occupant, {
          type: "emote",
          roomId: this.roomId,
          id,
          emote: message.emote,
        });
        return;
      case "game": {
        // only to someone this player can see: never through a block
        const target = this.occupants.get(message.to);
        if (!target || !target.seen.has(id) || !this.games.take(id, now))
          return;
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
      case "home": {
        // only the owner, in their own apartment, and only a real layout
        if (id !== this.owner) return;
        const home = validateHome(message.home);
        if (JSON.stringify(home) !== JSON.stringify(message.home)) return;
        this.home = home;
        // a light whose piece was removed or moved goes back to on
        const kept = pruneOff(this.off, home.furniture);
        const changed = kept.length !== this.off.length;
        this.off = kept;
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
        this.disconnect(occupant, "left");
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

  /** Hides the pair from each other in both directions. */
  block(byId: string, targetId: string): void {
    const key = pairKey(byId, targetId);
    if (byId === targetId || this.blocked.has(key)) return;
    this.blocked.add(key);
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
    const target = this.occupants.get(targetId);
    if (target) this.disconnect(target, "banned");
    return target !== undefined;
  }

  look(id: string): Look | null {
    const look = this.occupants.get(id)?.look;
    return look ? { ...look } : null;
  }

  /** Last accepted (clamped) entity for an occupant, or null if unknown. */
  entity(id: string): EntityDelta | null {
    const ent = this.occupants.get(id)?.entity;
    return ent ? { ...ent } : null;
  }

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
      venue: this.roomId,
      invalid: 0,
      seen: new Set(),
    };
  }

  /**
   * Validates a proposed city position against walkable surfaces, static
   * blockers, and a bounded swept step check; non-city rooms clamp to their
   * room polygon. Returns null when a city move is rejected so the occupant
   * keeps their last legal position and venue.
   */
  private acceptPosition(
    occupant: Occupant,
    x: number,
    z: number,
    now: number,
  ): Vec2 | null {
    if (this.roomId !== "city") return clampToWalkable(this.walkable, [x, z]);
    const from: Vec2 | null = occupant.entity
      ? [occupant.entity.x, occupant.entity.z]
      : null;
    const dtSeconds =
      occupant.lastMoveAt === null ? 0 : (now - occupant.lastMoveAt) / 1000;
    const to: Vec2 = [x, z];
    return isCityMoveLegal(from, to, dtSeconds) ? to : null;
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

  /** Moves an occupant to the venue at an accepted position. */
  private enter(occupant: Occupant, x: number, z: number): void {
    const venue =
      this.roomId === "city" ? (walkInVenueAt(x, z) ?? "city") : this.roomId;
    if (venue === occupant.venue) return;
    occupant.venue = venue;
    this.venueChanges++;
  }

  private profile({ id, name, look }: Occupant): ProfileMessage {
    return { type: "profile", roomId: this.roomId, id, name, look };
  }

  private isAdmin(adminId: string, targetId: string): boolean {
    return adminId !== targetId && !!this.occupants.get(adminId)?.isAdmin;
  }

  /** Whether `a` should know about `b`: not blocked, and close enough. */
  private visible(a: Occupant, b: Occupant): boolean {
    if (this.blocked.has(pairKey(a.id, b.id))) return false;
    if (!a.entity || !b.entity) return true;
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

  private disconnect(occupant: Occupant, reason: CloseReason): void {
    this.leave(occupant.id);
    try {
      occupant.close(reason);
    } catch {
      // The socket is already gone; the player has been removed either way.
    }
  }

  private broadcast(origin: Occupant, message: ServerMessage): void {
    const raw = encodeServerMessage(message);
    for (const occupant of this.occupants.values())
      if (occupant.seen.has(origin.id)) this.deliver(occupant, raw);
  }

  private broadcastOccupancy(): void {
    const raw = encodeServerMessage({
      type: "occupancy",
      roomId: this.roomId,
      count: this.occupants.size,
    });
    for (const occupant of this.occupants.values()) this.deliver(occupant, raw);
  }

  private sendTo(occupant: Occupant, message: ServerMessage): void {
    this.deliver(occupant, encodeServerMessage(message));
  }

  private deliver(occupant: Occupant, raw: string): void {
    if (this.occupants.get(occupant.id) !== occupant) return;
    try {
      occupant.send(raw);
    } catch {
      this.disconnect(occupant, "send-failed");
    }
  }
}

function pairKey(a: string, b: string): string {
  return JSON.stringify(a < b ? [a, b] : [b, a]);
}

function isValidCityPoint(p: Vec2): boolean {
  return (
    Number.isFinite(p[0]) &&
    Number.isFinite(p[1]) &&
    CITY_AREA.surfaces.some((surface) => pointInPolygon(surface, p)) &&
    !isBlocked(CITY_AREA, p)
  );
}

/**
 * Checks whether a city move from `from` to `to` over `dtSeconds` is legal:
 * destination must be on a walkable surface and unblocked; initial spawns may
 * not land straight inside a walk-in; subsequent moves must stay within the
 * bounded step budget and sweep clear of walls/blockers at <= BODY_RADIUS
 * intervals (smallest walk-in wall is 0.2 m, expanded by 0.35 m each side).
 */
function isCityMoveLegal(
  from: Vec2 | null,
  to: Vec2,
  dtSeconds: number,
): boolean {
  if (!isValidCityPoint(to)) return false;
  if (from === null) return walkInVenueAt(to[0], to[1]) === null;
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const distance = Math.hypot(dx, dz);
  const maxStep = Math.min(
    MAX_CITY_STEP,
    CITY_STEP_SLACK + MAX_CITY_SPEED * Math.max(0, dtSeconds),
  );
  if (distance > maxStep) return false;
  const steps = Math.max(1, Math.ceil(distance / BODY_RADIUS));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!isValidCityPoint([from[0] + dx * t, from[1] + dz * t])) return false;
  }
  return true;
}
