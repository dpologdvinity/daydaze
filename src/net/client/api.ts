// Typed client for the Worker's /api routes (guest, accounts, saves, room
// copies, friends, blocks, reports, admin, progress and weekly boards). Every
// response body is parsed and validated before use; a call never throws and
// resolves to an ApiResult instead. Requests send cookies (credentials:
// include) for the session. Sits above ../progress.ts, ../friends.ts and
// ../identity.ts (the validators) and below the HUD and OnlineSession.

import { isRoomId, type RoomId } from "../../game/rooms.ts";
import { loadSave, serializeSave, type SaveV1 } from "../../game/save.ts";
import { parseFriends } from "../friends.ts";
import { isPublicHotspot } from "../hotspotVenue.ts";
import { parseIdentity, type Identity } from "../identity.ts";
import type { CityAttendanceKind } from "../../game/city/events/cityEventKinds.ts";
import type { CourierResult } from "../../game/city/events/courier.ts";
import type { PrizeGame } from "../../game/economy/prizes.ts";
import type { Job } from "../../game/economy/shifts.ts";
import type { Ladder } from "../../game/progression/progression.ts";
import {
  PROGRESS_REV_HEADER,
  parseBoard,
  parseCourierClaim,
  parseProgress,
  parseProgressRev,
  parseScoreOutcome,
  parseVisitOutcome,
} from "../progress.ts";

/**
 * The fetch function the API calls through; injected so tests and the browser
 * can supply their own.
 */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/** `status` 0 means the server could not be reached at all. */
export type ApiFailure = { ok: false; status: number; error: string };
/**
 * A call's outcome: the parsed value, or a failure with the HTTP status and the
 * server's short error code.
 */
export type ApiResult<T> =
  { ok: true; value: T; progressRev?: number } | ApiFailure;
/** One copy (shard) of a room, numbered from 1. */
export type RoomCopy = {
  roomId: RoomId;
  copy: number;
  /** An apartment copy's owner, so reports and blocks reach that home. */
  owner?: string;
};
/**
 * `GET /api/rooms/:id`: every open copy with its head count and whether it is
 * full, plus the copy the server suggests joining (`pick`).
 */
export type RoomCopies = {
  copies: {
    copy: number;
    count: number;
    full: boolean;
    /** How many are inside each walk-in venue; absent when none are. */
    venues?: Partial<Record<RoomId, number>>;
  }[];
  pick: number;
};

/** JSON.parse that returns null instead of throwing. */
function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
/** An object's entries as a Map (empty for non-objects). */
function fields(value: unknown): Map<string, unknown> {
  return new Map(
    typeof value === "object" && value !== null ? Object.entries(value) : [],
  );
}
/** A room copy number: an integer 1-99 (the server's shard limit). */
function isCopy(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 99;
}
/** A copy's per-venue counts: undefined when absent, null when malformed. */
function parseVenues(
  value: unknown,
): Partial<Record<RoomId, number>> | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  const out: Partial<Record<RoomId, number>> = {};
  for (const [venue, n] of Object.entries(value)) {
    if (!isRoomId(venue) || !Number.isInteger(n) || Number(n) < 1) return null;
    out[venue] = Number(n);
  }
  return out;
}
/** Validates a `GET /api/rooms/:id` body; null if any part is malformed. */
function parseRoomCopies(text: string): RoomCopies | null {
  const f = fields(parseJson(text));
  const pick = f.get("pick");
  const entries = f.get("copies");
  if (!isCopy(pick) || !Array.isArray(entries)) return null;
  const copies: RoomCopies["copies"] = [];
  for (const entry of entries) {
    const e = fields(entry);
    const copy = e.get("copy");
    const count = e.get("count");
    const full = e.get("full");
    if (
      !isCopy(copy) ||
      !Number.isInteger(count) ||
      Number(count) < 0 ||
      typeof full !== "boolean"
    )
      return null;
    const venues = parseVenues(e.get("venues"));
    if (venues === null) return null;
    copies.push({
      copy,
      count: Number(count),
      full,
      ...(venues && { venues }),
    });
  }
  return { copies, pick };
}
/** Maximum number of occupied public destinations accepted from `/api/hotspots`. */
export const MAX_HOTSPOTS = 12;

/** One occupied public destination returned by `GET /api/hotspots`. */
export type HotspotVenue = {
  roomId: RoomId;
  hostRoom: RoomId;
  count: number;
  copy: number;
  full: boolean;
};

/** `GET /api/hotspots`: bounded aggregate counts across public rooms. */
export type HotspotsListing = {
  updatedAt: number;
  total: number;
  venues: HotspotVenue[];
};

/** Validates a `GET /api/hotspots` body; null if any part is malformed. */
export function parseHotspots(text: string): HotspotsListing | null {
  const f = fields(parseJson(text));
  const updatedAt = f.get("updatedAt");
  const total = f.get("total");
  const entries = f.get("venues");
  if (
    typeof updatedAt !== "number" ||
    !Number.isFinite(updatedAt) ||
    updatedAt < 0 ||
    !int(total) ||
    !Array.isArray(entries) ||
    entries.length > MAX_HOTSPOTS
  )
    return null;
  const venues: HotspotVenue[] = [];
  const seen = new Set<RoomId>();
  for (const entry of entries) {
    const e = fields(entry);
    const roomId = e.get("roomId");
    const hostRoom = e.get("hostRoom");
    const count = e.get("count");
    const copy = e.get("copy");
    const full = e.get("full");
    if (
      !isRoomId(roomId) ||
      !isRoomId(hostRoom) ||
      !isPublicHotspot(roomId, hostRoom) ||
      seen.has(roomId) ||
      !int(count) ||
      count < 1 ||
      count > total ||
      !isCopy(copy) ||
      typeof full !== "boolean"
    )
      return null;
    seen.add(roomId);
    venues.push({
      roomId,
      hostRoom,
      count,
      copy,
      full,
    });
  }
  return { updatedAt, total, venues };
}

/** Body parser for replies that carry an Identity. */
const identity = (text: string) => parseIdentity(parseJson(text));
/** Body parser for routes whose reply body is ignored (2xx is enough). */
const accepted = () => true as const;

/** A report as the admin viewer shows it: the chat is the room's last lines
 * before it was made, unfiltered. */
export type Report = {
  id: number;
  reporterId: string;
  targetId: string;
  reason: string;
  roomId: RoomId;
  copy: number;
  chat: { name: string; text: string }[];
  at: number;
};

/** A string no longer than `max` characters. */
const str = (v: unknown, max = 200): v is string =>
  typeof v === "string" && v.length <= max;
/** A non-negative integer. */
const int = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0;

/** The report's stored chat (a JSON string); bad lines drop, bad JSON gives []. */
function parseChat(raw: unknown): Report["chat"] {
  const list = typeof raw === "string" ? parseJson(raw) : null;
  if (!Array.isArray(list)) return [];
  return list.flatMap((line) => {
    const f = fields(line);
    const name = f.get("name");
    const text = f.get("text");
    return str(name, 64) && str(text, 500) ? [{ name, text }] : [];
  });
}

/** `GET /api/admin/reports`, row by row: a malformed row is dropped. */
export function parseReports(text: string): Report[] | null {
  const rows = fields(parseJson(text)).get("reports");
  if (!Array.isArray(rows)) return null;
  return rows.flatMap((row): Report[] => {
    const f = fields(row);
    const id = f.get("id");
    const reporterId = f.get("reporter_id");
    const targetId = f.get("target_id");
    const reason = f.get("reason");
    const roomId = f.get("room_id");
    const copy = f.get("copy");
    const at = f.get("created_at");
    return int(id) &&
      str(reporterId, 64) &&
      str(targetId, 64) &&
      str(reason) &&
      isRoomId(roomId) &&
      int(copy) &&
      int(at)
      ? [
          {
            id,
            reporterId,
            targetId,
            reason,
            roomId,
            copy,
            chat: parseChat(f.get("chat")),
            at,
          },
        ]
      : [];
  });
}

/** Typed wrappers for the Worker's /api routes; nothing from the wire is trusted. */
export function createApi({
  fetch,
  baseUrl = "",
}: {
  fetch: Fetch;
  baseUrl?: string;
}) {
  /**
   * One request. Never throws: network errors become status 0, non-2xx
   * replies carry the server's short error code (or `http-<status>`), and an
   * unparseable 2xx body becomes `invalid-response`. A progress revision
   * header, when present, rides along as `progressRev`.
   */
  async function call<T>(
    method: string,
    path: string,
    body: string | undefined,
    parse: (text: string) => T | null,
    keepalive = false,
  ): Promise<ApiResult<T>> {
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        credentials: "include",
        // keepalive lets a pagehide upload finish; browsers cap it near 64 KB
        ...(keepalive && body !== undefined && body.length <= 60_000
          ? { keepalive: true }
          : {}),
        ...(body !== undefined && {
          headers: { "Content-Type": "application/json" },
          body,
        }),
      });
      text = await response.text();
    } catch {
      return { ok: false, status: 0, error: "network" };
    }
    if (!response.ok) {
      const error = fields(parseJson(text)).get("error");
      return {
        ok: false,
        status: response.status,
        error:
          typeof error === "string" && error.length <= 64
            ? error
            : `http-${response.status}`,
      };
    }
    const value = parse(text);
    if (value === null)
      return { ok: false, status: response.status, error: "invalid-response" };
    const progressRev = parseProgressRev(
      response.headers.get(PROGRESS_REV_HEADER),
    );
    return progressRev !== undefined
      ? { ok: true, value, progressRev }
      : { ok: true, value };
  }
  /** JSON body for signup and login. */
  const credentials = (username: string, password: string) =>
    JSON.stringify({ username, password });

  return {
    guest: (): Promise<ApiResult<Identity>> =>
      call("POST", "/api/guest", undefined, identity),
    signup: (username: string, password: string) =>
      call("POST", "/api/signup", credentials(username, password), identity),
    login: (username: string, password: string) =>
      call("POST", "/api/login", credentials(username, password), identity),
    logout: () => call("POST", "/api/logout", undefined, accepted),
    me: () => call("GET", "/api/me", undefined, identity),
    /** Salvaged with the same loadSave rules as localStorage. */
    getSave: (fallbackName: string): Promise<ApiResult<SaveV1>> =>
      call("GET", "/api/save", undefined, (text) =>
        loadSave(text, fallbackName),
      ),
    putSave: (
      save: SaveV1,
      hobbiesOnly = false,
      keepalive = false,
    ): Promise<ApiResult<SaveV1>> =>
      call(
        "PUT",
        hobbiesOnly ? "/api/save?hobbies=1" : "/api/save",
        serializeSave(save),
        (text) => loadSave(text, save.name),
        keepalive,
      ),
    rooms: (roomId: RoomId) =>
      call("GET", `/api/rooms/${roomId}`, undefined, parseRoomCopies),
    /** Identity-free aggregate counts for active public rooms and venues. */
    hotspots: () => call("GET", "/api/hotspots", undefined, parseHotspots),
    report: (report: RoomCopy & { targetId: string; reason: string }) =>
      call("POST", "/api/report", JSON.stringify(report), accepted),
    /** Pass the shared room copy so the block applies there at once. */
    block: (targetId: string, room?: RoomCopy) =>
      call(
        "POST",
        "/api/block",
        JSON.stringify({ targetId, ...room }),
        accepted,
      ),
    /** Admins only: the latest reports. */
    reports: () => call("GET", "/api/admin/reports", undefined, parseReports),
    /** Admins only: bans a player (and a guest's last address). */
    ban: (targetId: string, reason: string) =>
      call(
        "POST",
        "/api/admin/ban",
        JSON.stringify({ targetId, reason }),
        accepted,
      ),
    /** Asks to be friends, or says yes to their request. */
    friend: (targetId: string) =>
      call("POST", "/api/friend", JSON.stringify({ targetId }), accepted),
    /** Ends a friendship, or turns down or takes back a request. */
    unfriend: (targetId: string) =>
      call("POST", "/api/unfriend", JSON.stringify({ targetId }), accepted),
    friends: () =>
      call("GET", "/api/friends", undefined, (text) =>
        parseFriends(parseJson(text)),
      ),
    /** Accounts only (guests' progress stays local): the server's XP and title. */
    progress: () =>
      call("GET", "/api/progress", undefined, (text) =>
        parseProgress(parseJson(text)),
      ),
    /** A finished minigame: the server grades the score and pays XP itself. */
    submitScore: (game: PrizeGame, score: number) =>
      call(
        "POST",
        "/api/progress/score",
        JSON.stringify({ game, score }),
        (text) => parseScoreOutcome(parseJson(text)),
      ),
    /** Entering a place: its first-visit XP, once. */
    visit: (roomId: RoomId) =>
      call("POST", "/api/progress/visit", JSON.stringify({ roomId }), (text) =>
        parseVisitOutcome(parseJson(text)),
      ),
    /** Joining a live city event: its ladder XP (Street or Fame), once per occurrence. */
    joinCityEvent: (kind: CityAttendanceKind, slot: number) =>
      call(
        "POST",
        "/api/progress/city-event",
        JSON.stringify({ kind, slot }),
        (text) => parseVisitOutcome(parseJson(text)),
      ),
    /** Being at a club on one of its nights: its Fame XP, once per night. */
    joinEventNight: (roomId: RoomId) =>
      call(
        "POST",
        "/api/progress/event-night",
        JSON.stringify({ roomId }),
        (text) => parseVisitOutcome(parseJson(text)),
      ),
    /** A finished order-station shift: the server pays its job-ladder XP. */
    finishShift: (
      job: Job,
      right: number,
      tips: number,
      settlementId?: string,
    ) =>
      call(
        "POST",
        "/api/progress/shift",
        JSON.stringify(
          settlementId !== undefined
            ? { job, right, tips, settlementId }
            : { job, right, tips },
        ),
        (text) => parseVisitOutcome(parseJson(text)),
      ),
    /** An item lifted from a shop counter: the server pays its Street XP once. */
    lift: (item: string, store: string) =>
      call(
        "POST",
        "/api/progress/lift",
        JSON.stringify({ item, store }),
        (text) => parseVisitOutcome(parseJson(text)),
      ),
    /** Requests a server-issued unique contract id for a courier run. */
    startCourier: (pickup: number, drop: number) =>
      call(
        "POST",
        "/api/progress/courier/start",
        JSON.stringify({ pickup, drop }),
        (text) => parseCourierClaim(parseJson(text)),
      ),
    /** Settles a server-issued courier contract for Street XP once. */
    settleCourier: (claimId: string, outcome: CourierResult, health: number) =>
      call(
        "POST",
        "/api/progress/courier/settle",
        JSON.stringify({ claimId, outcome, health }),
        (text) => parseVisitOutcome(parseJson(text)),
      ),
    /** Shows an earned title ("<ladder>:<rank>") on the name tag; null clears. */
    setTitle: (title: string | null) =>
      call("POST", "/api/progress/title", JSON.stringify({ title }), (text) =>
        parseProgress(parseJson(text)),
      ),
    /** This week's best scores in one minigame. */
    scoreBoard: (game: PrizeGame) =>
      call("GET", `/api/leaderboard/score/${game}`, undefined, (text) =>
        parseBoard(parseJson(text)),
      ),
    /** This week's XP earned on one ladder. */
    ladderBoard: (ladder: Ladder) =>
      call("GET", `/api/leaderboard/ladder/${ladder}`, undefined, (text) =>
        parseBoard(parseJson(text)),
      ),
  };
}

/** The API object createApi returns. */
export type Api = ReturnType<typeof createApi>;
