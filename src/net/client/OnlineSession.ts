// The browser's online session: joins a room copy, sends movement at 12 Hz,
// interpolates remote players 100 ms in the past and reports its status.
// Framework-free: the HUD and room code subscribe via on(). Sits on top of
// ./api.ts (HTTP), ./WebSocketTransport.ts (socket) and ../networkProtocol.ts
// (message schemas).
import type { ClubAction } from "../clubs.ts";
import { syncServerClock } from "../../game/core/clock.ts";
import { validateLook, type Look } from "../../game/avatar/look.ts";
import { ROOMS, type RoomId } from "../../game/rooms.ts";
import type { ActivityCommand, ActivityState } from "../activityProtocol.ts";
import type { Identity } from "../identity.ts";
import {
  CLOSE_CODES,
  decodeServerMessage,
  encodeClientMessage,
  type ClientMessage,
  type EntityDelta,
  type HomeShape,
  type VoteMark,
} from "../networkProtocol.ts";
import {
  interpolateEntityState,
  type NetworkTransport,
} from "../roomNetworkSync.ts";
import type { Api, ApiResult, Report, RoomCopies, RoomCopy } from "./api.ts";
import type { SaveV1 } from "../../game/save.ts";
import type { Schedule, TransportStatus } from "./WebSocketTransport.ts";

/** 12 Hz stays under the server's 15/s movement bucket. */
export const MOVE_INTERVAL_MS = 1000 / 12;
/** Remote players render this far in the past, between two received states. */
export const INTERPOLATION_DELAY_MS = 100;
/**
 * A standing player resends her pose this often, so one update lost to a
 * dropped or half-dead socket cannot leave the server (and friends' venue
 * lists) on an old position for good (#1426).
 */
export const HEARTBEAT_MS = 5000;
/** Highest room copy number the server hosts; join candidates above it are skipped. */
const MAX_COPY = 99;

/** Session state: "idle" before start(), "offline" if no identity could be had, "ready" signed in but in no room, else the transport's status. */
export type SessionStatus = "idle" | "offline" | "ready" | TransportStatus;
/** A NetworkTransport that also reports status and close codes (WebSocketTransport). */
export type RoomTransport = NetworkTransport & {
  onStatus(handler: (status: TransportStatus) => void): void;
  onCloseCode(handler: (code: number) => void): void;
};
/** Another player in the room copy; `prev`/`next` are the two latest states used for interpolation. */
export type RemotePlayer = {
  id: string;
  /** Null until the player's profile arrives. */
  name: string | null;
  look: Look | null;
  /** Timestamps are local receive times, so they share our clock. */
  prev: EntityDelta | null;
  next: EntityDelta | null;
};
/** The result of joining a room: the copy joined, or why not. */
export type JoinOutcome =
  | { ok: true; copy: number }
  | {
      ok: false;
      reason:
        | "offline"
        | "network"
        | "full"
        | "banned"
        | "invalid"
        /** An apartment that's locked, or with nobody home. */
        | "locked"
        | "closed";
    };
/** Event name to payload, for on(). `closeCode` carries every server close code. */
export type SessionEvents = {
  status: SessionStatus;
  snapshot: { roomId: RoomId; copy: number };
  profile: RemotePlayer;
  delta: RemotePlayer;
  leave: string;
  chat: { id: string; name: string | null; text: string };
  emote: { id: string; emote: string };
  game: { from: string; data: string };
  activity: ActivityState;
  /** Another player's hit on the street (a street note, validated by the game layer). */
  street: { id: string; data: string };
  /** A visible player opened or closed a runway walk. */
  walk: { id: string; on: boolean; walk: number };
  /** Running aggregate counts for an open runway walk (`slay`/`cute` omitted when `voters < 2`). */
  tally: {
    id: string;
    walk: number;
    voters: number;
    slay?: number;
    cute?: number;
  };
  /** Final vote verdict when a runway walk closes. */
  verdict: {
    id: string;
    walk: number;
    slay: number;
    cute: number;
    voters: number;
  };
  /** In an apartment: its owner's layout (validated by the game layer). */
  home: HomeShape;
  /** In an apartment: the piece keys of the lights and screens switched off. */
  pieces: readonly string[];
  occupancy: number;
  closeCode: number;
};
/** Everything injected into a session so tests need no network or clock. */
export type OnlineSessionOptions = {
  api: Api;
  /** For example `wss://daydaze.example`, or `ws://localhost:5173` behind the Vite proxy. */
  wsBaseUrl: string;
  openTransport: (url: string) => RoomTransport;
  now?: () => number;
  schedule?: Schedule;
};

/** The local player's last pose; `action` is the animation name. */
type Pose = { x: number; z: number; yaw: number; action: string };
/** One listener set per event. */
type Listeners = {
  [K in keyof SessionEvents]: Set<(payload: SessionEvents[K]) => void>;
};
/** How one connection attempt ended; anything but "joined" or "full" stops the copy search. */
type Attempt = "joined" | "full" | "banned" | "invalid" | "locked" | "closed";

/** setTimeout-backed Schedule used outside tests. */
const defaultSchedule: Schedule = (callback, delayMs) => {
  const handle = setTimeout(callback, delayMs);
  return () => clearTimeout(handle);
};

/** Framework-free online play: session, room copy, remote players and sends. */
export class OnlineSession {
  /** Everyone else in the room copy, by player id. */
  readonly remotePlayers: ReadonlyMap<string, RemotePlayer>;
  private readonly players = new Map<string, RemotePlayer>();
  /** Piece keys of the apartment lights and screens switched off. */
  private off: readonly string[] = [];
  private readonly api: Api;
  private readonly wsBaseUrl: string;
  private readonly openTransport: (url: string) => RoomTransport;
  private readonly now: () => number;
  private readonly schedule: Schedule;
  private readonly listeners: Listeners = {
    status: new Set(),
    snapshot: new Set(),
    profile: new Set(),
    delta: new Set(),
    leave: new Set(),
    chat: new Set(),
    emote: new Set(),
    game: new Set(),
    activity: new Set(),
    street: new Set(),
    walk: new Set(),
    tally: new Set(),
    verdict: new Set(),
    home: new Set(),
    pieces: new Set(),
    occupancy: new Set(),
    closeCode: new Set(),
  };
  /** Current status; changes go through setStatus so listeners hear them. */
  private state: SessionStatus = "idle";
  /** Who we are per the server; null before start() or when offline. */
  private self: Identity | null = null;
  /** The live room socket; null when in no room. Stale callbacks compare against it. */
  private transport: RoomTransport | null = null;
  /** The room copy joined (or being joined). */
  private current: { roomId: RoomId; copy: number } | null = null;
  /** While in an apartment: whose. */
  private homeOwner: string | null = null;
  /** Our look, sent with every join. */
  private look: Look | null = null;
  /** Latest local pose; the next move or join sends it. */
  private pose: Pose = { x: 0, z: 0, yaw: 0, action: "idle" };
  /** Local time of the last move sent, for the 12 Hz throttle. */
  private lastMoveAt = -Infinity;
  /** Cancels the deferred move that will send the latest pose. */
  private cancelMove: (() => void) | null = null;
  /** Cancels the pending heartbeat resend. */
  private cancelBeat: (() => void) | null = null;
  /** Active sessions resync after hibernation even when the player stays put. */
  private activityState: ActivityState | null = null;
  private cancelActivitySync: (() => void) | null = null;

  constructor(options: OnlineSessionOptions) {
    this.api = options.api;
    this.wsBaseUrl = options.wsBaseUrl;
    this.openTransport = options.openTransport;
    this.now = options.now ?? Date.now;
    this.schedule = options.schedule ?? defaultSchedule;
    this.remotePlayers = this.players;
  }

  /** Subscribes to an event; the returned function unsubscribes. */
  on<K extends keyof SessionEvents>(
    event: K,
    listener: (payload: SessionEvents[K]) => void,
  ): () => void {
    const listeners: Set<(payload: SessionEvents[K]) => void> =
      this.listeners[event];
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  /** The current session status. */
  status(): SessionStatus {
    return this.state;
  }
  /** Who we are, or null when offline. */
  identity(): Identity | null {
    return this.self;
  }
  /** The room copy we are in, or null. */
  room(): { roomId: RoomId; copy: number } | null {
    return this.current;
  }

  /** Resumes the cookie session or becomes a guest; null means play offline. */
  async start(): Promise<Identity | null> {
    const me = await this.api.me();
    const identity = me.ok ? me : await this.api.guest();
    if (!identity.ok) {
      this.self = null;
      this.setStatus("offline");
      return null;
    }
    this.self = identity.value;
    this.setStatus("ready");
    return identity.value;
  }

  /**
   * The copy of `roomId` a join would try first (the server's pick), or null
   * when the listing can't be fetched. A party leader asks before leaving, so
   * the members can be told where to follow.
   */
  async pickCopy(roomId: RoomId): Promise<number | null> {
    const listing = await this.api.rooms(roomId);
    return listing.ok ? listing.value.pick : null;
  }

  /**
   * Joins the least-full copy, moving on to the next one while copies are
   * full. `copy` asks for that copy first (a friend's), if it has room.
   */
  joinRoom(roomId: RoomId, look: Look, copy?: number): Promise<JoinOutcome> {
    const { position, yaw } = ROOMS[roomId].spawn;
    return this.enter(
      roomId,
      look,
      { x: position[0], z: position[1], yaw, action: "idle" },
      copy,
    );
  }

  /** Signs up or logs in; on success, rejoins as that account. */
  async signIn(
    kind: "signup" | "login",
    username: string,
    password: string,
  ): Promise<ApiResult<Identity>> {
    const result = await this.api[kind](username, password);
    if (result.ok) await this.adoptIdentity();
    return result;
  }

  /** Logs out and carries on as a fresh guest. */
  async signOut(): Promise<void> {
    await this.api.logout();
    await this.adoptIdentity();
  }

  /** The signed-in account's save (a fresh one if it has none yet). */
  cloudSave(fallbackName: string): Promise<ApiResult<SaveV1>> {
    return this.api.getSave(fallbackName);
  }

  /** Uploads the save; `hobbiesOnly` limits the write to hobby claims (PUT ?hobbies=1). */
  storeSave(
    save: SaveV1,
    hobbiesOnly = false,
    keepalive = false,
  ): Promise<ApiResult<SaveV1>> {
    return this.api.putSave(save, hobbiesOnly, keepalive);
  }

  /** The account's server-owned progress calls (accounts only; guests get a
   * 403), and the weekly boards, which anyone may read. */
  get progress(): Pick<
    Api,
    | "progress"
    | "submitScore"
    | "visit"
    | "joinCityEvent"
    | "joinEventNight"
    | "finishShift"
    | "lift"
    | "startCourier"
    | "settleCourier"
    | "setTitle"
    | "scoreBoard"
    | "ladderBoard"
  > {
    return this.api;
  }

  /**
   * Call after login, signup or logout: re-reads the cookie session (or becomes
   * a guest) and rejoins the current room copy, in place, as that identity.
   */
  async adoptIdentity(): Promise<{
    identity: Identity | null;
    join: JoinOutcome | null;
  }> {
    const room = this.current;
    const look = this.look;
    const pose = this.pose;
    const previous = this.self?.id;
    // leaveRoom() clears homeOwner, so read it first.
    const home = this.homeOwner;
    // The old socket still speaks for the old identity: drop it first.
    this.leaveRoom();
    const identity = await this.start();
    if (!identity || !room || !look) return { identity, join: null };
    // at home, a new identity is a new owner: go to your own place again
    if (home !== null)
      return {
        identity,
        join: await this.enterHome(
          home === previous ? identity.id : home,
          look,
          pose,
        ),
      };
    return {
      identity,
      join: await this.enter(room.roomId, look, pose, room.copy),
    };
  }

  /**
   * Joins an apartment: your own (`ownerId` your id) or a friend's, which
   * the server lets you into only while they're home and unlocked.
   */
  async enterHome(
    ownerId: string,
    look: Look,
    pose: Pose = this.pose,
  ): Promise<JoinOutcome> {
    if (!this.self) return { ok: false, reason: "offline" };
    this.leaveRoom();
    this.look = { ...look };
    this.pose = pose;
    this.homeOwner = ownerId;
    const attempt = await this.connect(
      "apartment",
      1,
      `/ws/home/${encodeURIComponent(ownerId)}`,
    );
    if (attempt === "joined") return { ok: true, copy: 1 };
    this.homeOwner = null;
    return {
      ok: false,
      reason: attempt === "full" ? "closed" : attempt,
    };
  }

  /** The room copy you're in, naming its owner when it's an apartment. */
  private where() {
    if (!this.current) return null;
    return this.homeOwner === null
      ? this.current
      : { ...this.current, owner: this.homeOwner };
  }

  /** Sends your home layout (door and furniture) to your own apartment. */
  sendHome(home: HomeShape): boolean {
    return this.send({ type: "home", home });
  }

  /** The lights and screens switched off in the apartment you are in, by
   * piece key; empty (all on) elsewhere. Read it on arrival: the change
   * event may have fired before the room was drawn. */
  get piecesOff(): readonly string[] {
    return this.off;
  }

  /** Flips a light or screen in the apartment you are in, by piece key. The
   * server checks it and tells everyone inside. */
  sendUse(key: string): boolean {
    return this.send({ type: "use", key });
  }

  /**
   * Leaves the current room and joins `roomId`: tries the preferred copy, the
   * server's pick, open copies, then a new one, stopping at the first that
   * joins or fails for a reason other than "full".
   */
  private async enter(
    roomId: RoomId,
    look: Look,
    pose: Pose,
    preferredCopy?: number,
  ): Promise<JoinOutcome> {
    if (!this.self) return { ok: false, reason: "offline" };
    this.leaveRoom();
    this.look = { ...look };
    this.pose = pose;
    const listing = await this.api.rooms(roomId);
    if (!listing.ok) return { ok: false, reason: "network" };
    const { pick, copies } = listing.value;
    const open = copies.filter((copy) => !copy.full).map(({ copy }) => copy);
    const highest = Math.max(pick, ...copies.map(({ copy }) => copy));
    const candidates = [
      ...new Set([preferredCopy ?? pick, pick, ...open, highest + 1]),
    ].filter((copy) => copy <= MAX_COPY);
    for (const copy of candidates) {
      const attempt = await this.connect(roomId, copy);
      if (attempt === "joined") return { ok: true, copy };
      if (attempt !== "full") return { ok: false, reason: attempt };
    }
    return { ok: false, reason: "full" };
  }

  /** Closes the room socket and forgets remote players; stays signed in. */
  leaveRoom(): void {
    const transport = this.transport;
    this.transport = null;
    this.current = null;
    this.homeOwner = null;
    this.cancelMove?.();
    this.cancelMove = null;
    this.cancelBeat?.();
    this.cancelBeat = null;
    this.players.clear();
    this.clearActivity();
    this.off = [];
    transport?.close();
    if (this.self) this.setStatus("ready");
  }

  /** Throttled to MOVE_INTERVAL_MS; the latest pose always goes out last. */
  sendMove(x: number, z: number, yaw: number, action: string): boolean {
    const pose = { x, z, yaw, action };
    if (!this.entity(pose)) return false;
    this.pose = pose;
    if (this.cancelMove) return true;
    const wait = this.lastMoveAt + MOVE_INTERVAL_MS - this.now();
    if (wait <= 0) this.flushMove();
    else
      this.cancelMove = this.schedule(() => {
        this.cancelMove = null;
        this.flushMove();
      }, wait);
    return true;
  }

  /** Changes the look and re-sends the join so others see it; false if invalid. */
  setLook(look: unknown): boolean {
    if (!validateLook(look)) return false;
    this.look = { ...look };
    this.sendJoin();
    return true;
  }

  /** Sends chat text; false when not connected or the text is invalid. */
  sendChat(text: string): boolean {
    return this.send({ type: "chat", text });
  }

  /** Plays an emote for everyone who sees you. */
  sendEmote(emote: string): boolean {
    return this.send({ type: "emote", emote });
  }

  /** Request server-owned activity state or send a lobby command. */
  sendActivity(command: ActivityCommand): boolean {
    return this.send({ type: "activity", command });
  }

  /** A move in a game with one other player in this room copy. */
  sendGame(to: string, data: string): boolean {
    return this.send({ type: "game", to, data });
  }

  /** Tells everyone who sees you of a hit on the street (a street note). */
  sendStreet(data: string): boolean {
    return this.send({ type: "street", data });
  }

  /** Opens or closes your runway walk in the current room copy. */
  sendWalk(on: boolean): boolean {
    return this.send({ type: "walk", on });
  }

  /** Votes on an open runway walk for `id`. */
  sendVote(id: string, walk: number, mark: VoteMark): boolean {
    return this.send({ type: "vote", id, walk, mark });
  }

  /** Reports a player in this room copy to the moderators. False when
   * there's no room or the server refused it. */
  async report(targetId: string, reason: string): Promise<boolean> {
    const room = this.where();
    if (!room) return false;
    const r = await this.api.report({ ...room, targetId, reason });
    return r.ok;
  }

  /** Blocks a player: the server stops passing their chat and moves to you
   * in this copy at once, and in every room after. They leave your view. */
  async block(targetId: string): Promise<boolean> {
    const r = await this.api.block(targetId, this.where() ?? undefined);
    if (r.ok && this.players.delete(targetId)) this.emit("leave", targetId);
    return r.ok;
  }

  /** The copies of the room you're in, with how many are in each. */
  async copies(): Promise<
    (RoomCopy & { copies: RoomCopies["copies"] }) | null
  > {
    const room = this.current;
    if (!room) return null;
    const listing = await this.api.rooms(room.roomId);
    return listing.ok ? { ...room, copies: listing.value.copies } : null;
  }

  /** Moves to another copy of this room (a friend's), staying put. */
  async switchCopy(copy: number): Promise<JoinOutcome> {
    const room = this.current;
    const look = this.look;
    if (!room || !look) return { ok: false, reason: "offline" };
    if (room.copy === copy) return { ok: true, copy };
    return this.enter(room.roomId, look, this.pose, copy);
  }

  /** Your friends, where they are, and requests either way. */
  friends() {
    return this.api.friends();
  }
  /** Account-backed interest groups, independent of the current room copy. */
  clubs() {
    return this.api.clubs();
  }
  clubAction(action: ClubAction) {
    return this.api.clubAction(action);
  }
  /** Admin-only club reports. */
  clubReports() {
    return this.api.clubReports();
  }
  /** Admins only; the server checks. Null when it says no. */
  async reports(): Promise<Report[] | null> {
    const r = await this.api.reports();
    return r.ok ? r.value : null;
  }

  /** Admins only; the server checks. */
  async ban(targetId: string, reason: string): Promise<boolean> {
    return (await this.api.ban(targetId, reason)).ok;
  }

  /** Asks to be friends, or accepts their request. */
  async friend(targetId: string): Promise<boolean> {
    return (await this.api.friend(targetId)).ok;
  }
  /** Ends a friendship, or turns down or takes back a request. */
  async unfriend(targetId: string): Promise<boolean> {
    return (await this.api.unfriend(targetId)).ok;
  }

  /** Where to draw a remote player now, rendered INTERPOLATION_DELAY_MS behind. */
  sample(id: string, at = this.now()): EntityDelta | null {
    const player = this.players.get(id);
    if (!player?.next) return null;
    // Never extrapolate: a player who stopped must not overshoot.
    const target = Math.min(at - INTERPOLATION_DELAY_MS, player.next.timestamp);
    return interpolateEntityState(
      player.prev ?? player.next,
      player.next,
      target,
    );
  }

  /**
   * Opens one socket and resolves once it receives a snapshot ("joined") or
   * closes; the close code decides the failure kind. Callbacks from a replaced
   * transport are ignored via live().
   */
  private connect(
    roomId: RoomId,
    copy: number,
    path = `/ws/room/${roomId}/${copy}`,
  ): Promise<Attempt> {
    return new Promise((resolve) => {
      const look = encodeURIComponent(JSON.stringify(this.look));
      const transport = this.openTransport(
        `${this.wsBaseUrl}${path}?look=${look}`,
      );
      this.transport = transport;
      this.current = { roomId, copy };
      this.setStatus("connecting");
      let lastCode: number = CLOSE_CODES.left;
      let settled = false;
      const settle = (attempt: Attempt) => {
        if (!settled) resolve(attempt);
        settled = true;
      };
      const live = () => this.transport === transport;
      transport.onStatus((status) => {
        if (!live()) return;
        this.setStatus(status);
        // Every (re)connect is a fresh join on the server.
        if (status === "open") this.sendJoin();
      });
      transport.onCloseCode((code) => {
        lastCode = code;
        if (live()) this.emit("closeCode", code);
      });
      transport.onMessage((raw) => {
        if (live() && this.receive(raw, roomId, copy)) settle("joined");
      });
      transport.onClose(() => {
        if (live()) {
          this.transport = null;
          this.players.clear();
        }
        settle(
          lastCode === CLOSE_CODES.full
            ? "full"
            : lastCode === CLOSE_CODES.banned
              ? "banned"
              : lastCode === CLOSE_CODES.invalid
                ? "invalid"
                : lastCode === CLOSE_CODES.closed
                  ? "locked"
                  : "closed",
        );
      });
    });
  }

  /** Applies one server frame; true for a snapshot. */
  private receive(raw: string, roomId: RoomId, copy: number): boolean {
    const message = decodeServerMessage(raw);
    if (!message) return false;
    const selfId = this.self?.id;
    switch (message.type) {
      case "snapshot":
        this.clearActivity();
        // the server's clock: the city's lights, walkers and traffic run on it
        if (message.time !== undefined)
          syncServerClock(message.time, this.now());
        this.players.clear();
        for (const entity of message.entities)
          if (entity.id !== selfId)
            this.players.set(entity.id, {
              id: entity.id,
              name: null,
              look: null,
              prev: null,
              next: this.stamp(entity),
            });
        this.emit("snapshot", { roomId, copy });
        return true;
      case "home":
        this.emit("home", message.home);
        return false;
      case "pieces":
        this.off = message.off;
        this.emit("pieces", message.off);
        return false;
      case "profile": {
        if (message.id === selfId) return false;
        const player = this.player(message.id);
        player.name = message.name;
        player.look = validateLook(message.look) ? { ...message.look } : null;
        this.emit("profile", player);
        return false;
      }
      case "delta": {
        if (message.entity.id === selfId) return false;
        const player = this.player(message.entity.id);
        player.prev = player.next;
        player.next = this.stamp(message.entity);
        this.emit("delta", player);
        return false;
      }
      case "entity-leave":
        this.players.delete(message.id);
        this.emit("leave", message.id);
        return false;
      case "chat":
        this.emit("chat", {
          id: message.id,
          name: this.players.get(message.id)?.name ?? null,
          text: message.text,
        });
        return false;
      case "emote":
        this.emit("emote", { id: message.id, emote: message.emote });
        return false;
      case "activity-state":
        this.receiveActivity({
          epoch: message.epoch,
          session: message.session,
          invite: message.invite,
        });
        return false;
      case "game":
        this.emit("game", { from: message.from, data: message.data });
        return false;
      case "street":
        this.emit("street", { id: message.id, data: message.data });
        return false;
      case "walk":
        this.emit("walk", {
          id: message.id,
          on: message.on,
          walk: message.walk,
        });
        return false;
      case "tally":
        this.emit(
          "tally",
          message.slay !== undefined && message.cute !== undefined
            ? {
                id: message.id,
                walk: message.walk,
                voters: message.voters,
                slay: message.slay,
                cute: message.cute,
              }
            : { id: message.id, walk: message.walk, voters: message.voters },
        );
        return false;
      case "verdict":
        this.emit("verdict", {
          id: message.id,
          walk: message.walk,
          slay: message.slay,
          cute: message.cute,
          voters: message.voters,
        });
        return false;
      case "battle-state":
      case "battle-react":
      case "battle-verdict":
        return false;
      case "occupancy":
        this.emit("occupancy", message.count);
        return false;
    }
  }

  /** Resync only while an invitation or session is active. A new room epoch
   * answers with empty state, so hibernation cannot leave a stale lobby. */
  private receiveActivity(state: ActivityState): void {
    this.activityState = state.session || state.invite ? state : null;
    this.cancelActivitySync?.();
    this.cancelActivitySync = this.activityState
      ? this.schedule(() => {
          this.cancelActivitySync = null;
          this.sendActivity({ action: "sync" });
        }, HEARTBEAT_MS)
      : null;
    this.emit("activity", state);
  }

  private clearActivity(): void {
    if (this.activityState)
      this.receiveActivity({
        epoch: this.activityState.epoch,
        session: null,
        invite: null,
      });
  }

  /** The remote player record for `id`, created on first sight. */
  private player(id: string): RemotePlayer {
    let player = this.players.get(id);
    if (!player) {
      player = { id, name: null, look: null, prev: null, next: null };
      this.players.set(id, player);
    }
    return player;
  }

  /** Tags a received state with the local receive time (the interpolation clock). */
  private stamp(entity: EntityDelta): EntityDelta {
    return { ...entity, timestamp: this.now() };
  }

  /** Builds the entity for a pose; null if it would not encode (NaN, out of range). */
  private entity(pose: Pose): EntityDelta | null {
    const id = this.self?.id ?? "offline";
    const entity = { id, ...pose, timestamp: Math.max(0, this.now()) };
    try {
      encodeClientMessage({ type: "update", entity });
      return entity;
    } catch {
      return null;
    }
  }

  /** Sends the latest pose now and restarts the heartbeat. */
  private flushMove(): void {
    this.lastMoveAt = this.now();
    this.cancelBeat?.();
    this.cancelBeat = this.schedule(() => this.flushMove(), HEARTBEAT_MS);
    const entity = this.entity(this.pose);
    if (entity) this.send({ type: "update", entity });
  }

  /** Sends the join message (name, look, pose); runs on every (re)connect. */
  private sendJoin(): void {
    const entity = this.entity(this.pose);
    if (!this.self || !this.current || !this.look || !entity) return;
    this.send({
      type: "join",
      roomId: this.current.roomId,
      name: this.self.name,
      look: this.look,
      entity,
    });
  }

  /** Encodes and sends; false when disconnected or the message is invalid. */
  private send(message: ClientMessage): boolean {
    if (!this.transport?.isConnected()) return false;
    let raw: string;
    try {
      raw = encodeClientMessage(message);
    } catch {
      return false;
    }
    this.transport.send(raw);
    return true;
  }

  /** Calls every listener of `event`. */
  private emit<K extends keyof SessionEvents>(
    event: K,
    payload: SessionEvents[K],
  ): void {
    const listeners: Set<(payload: SessionEvents[K]) => void> =
      this.listeners[event];
    for (const listener of listeners) listener(payload);
  }

  /** Updates the status, announcing only real changes. */
  private setStatus(status: SessionStatus): void {
    if (this.state === status) return;
    this.state = status;
    this.emit("status", status);
  }
}
