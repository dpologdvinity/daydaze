// The Worker entry: routes /api and /ws requests, checks the Origin on anything
// but plain GETs, reads sessions from D1, and handles guests, accounts, cloud
// saves, friends, blocks, reports and admin bans. Room sockets are forwarded to
// the room copy's Durable Object with an identity header only this gateway
// sets. Every response gets the security headers; error bodies are fixed codes.
// Bindings (see wrangler.jsonc): DB (D1), ROOMS (RoomInstance), DIRECTORY,
// RATE_LIMITER. Trust boundaries: cookies, bodies and query strings are
// untrusted and pass through ../validation.ts; progress is graded server-side
// by ../progressCore.ts. Pure parts of this logic live in the sibling modules
// so they can be Node-tested; this file is the thin runtime glue.

import { dayOf } from "../../../src/game/economy/challenges.ts";
import type { RoomId } from "../../../src/game/rooms.ts";
import {
  createDefaultSave,
  generateGuestName,
  loadSave,
  serializeSave,
} from "../../../src/game/save.ts";
import {
  clearSessionCookie,
  readSessionToken,
  SESSION_MAX_AGE_SECONDS,
  sessionCookie,
} from "../cookies.ts";
import type { AuthAction, LimitScope } from "../authLimits.ts";
import { checkLogin, hashPassword } from "../passwords.ts";
import {
  applyScore,
  applyTitle,
  applyCityEvent,
  applyEventNight,
  applyLift,
  applyShift,
  applyVisit,
  cityEventReachable,
  parkedCarMeetReachable,
  courierPickupReachable,
  visitVerified,
  DAILY_XP_CAP,
  progressionOf,
  type ObservedCourierMilestones,
  type ProgressState,
} from "../progressCore.ts";
import { matchRoute, needsOriginCheck, type Route } from "../routes.ts";
import {
  applySecurityHeaders,
  isAllowedOrigin,
  parseAllowedOrigins,
} from "../security.ts";
import {
  hashToken,
  newPlayerId,
  newSessionToken,
  randomUnit,
} from "../sessions.ts";
import {
  MAX_SAVE_BYTES,
  parseBan,
  parseBlock,
  parseCredentials,
  parseIdentity,
  parseReport,
  parseSave,
  parseScoreSubmission,
  parseTarget,
  parseTitleChoice,
  parseCityEvent,
  parseCourierSettle,
  parseCourierStart,
  parseShift,
  parseLift,
  parseVisit,
  type Identity,
  type RoomCopy,
} from "../validation.ts";
import { friendLists, type FriendRoom } from "../../../src/net/friends.ts";
import { apartmentHostIds } from "../directoryCore.ts";
import {
  DIRECTORY_NAME,
  IDENTITY_HEADER,
  roomObjectName,
  homeObjectName,
} from "./roomInstance.ts";

import {
  COURIER_NOT_AT_PICKUP,
  COURIER_ROUTE_INCOMPLETE,
  PROGRESS_REV_HEADER,
  SHIFT_COOLDOWN,
} from "../../../src/net/progress.ts";
import {
  issueCourierContract,
  ladderBoard,
  loadProgress,
  persistAccountSaveWithRev,
  scoreBoard,
  settleCourierContract,
  settleShiftResult,
  updateProgress,
} from "../progressStore.ts";

// Durable Object classes must be exported from the entry module for wrangler.
export { Directory } from "./directory.ts";
export { RateLimiter } from "./rateLimiter.ts";
export { RoomInstance } from "./roomInstance.ts";

/** Largest JSON request body accepted (saves have their own, larger limit). */
const MAX_JSON_BYTES = 4096;

/** A signed-in or guest player, plus the digest of their session token. */
type Session = Identity & { tokenHash: string };

/** A JSON response with an optional status and extra headers. */
function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(body, { status, ...(headers && { headers }) });
}
/** Error bodies are fixed codes only: never request input or internals. */
function error(status: number, code: string, headers?: HeadersInit): Response {
  return json({ error: code }, status, headers);
}

/**
 * A 429 when this IP address, or the given player, is over its budget for
 * `action`; otherwise null.
 */
async function rateLimited(
  env: Env,
  request: Request,
  action: AuthAction,
  key = "",
  playerId?: string,
): Promise<Response | null> {
  // Always counted per address; also per player when the caller is signed in.
  const scopes: [string, LimitScope][] = [
    [clientIp(request) ?? "unknown", "address"],
  ];
  if (playerId) scopes.push([`player:${playerId}`, "player"]);
  for (const [name, scope] of scopes) {
    const retryAfter = await env.RATE_LIMITER.getByName(name).take(
      action,
      key,
      scope,
    );
    if (retryAfter > 0)
      return error(429, "rate-limited", { "Retry-After": String(retryAfter) });
  }
  return null;
}

/** The RoomInstance Durable Object for one room copy. */
function roomStub(env: Env, roomId: RoomId, copy: number) {
  return env.ROOMS.getByName(roomObjectName(roomId, copy));
}

/** The caller's address as Cloudflare saw it; null outside Cloudflare (local dev). */
function clientIp(request: Request): string | null {
  return request.headers.get("CF-Connecting-IP");
}

/** Reads a body up to `limit` UTF-8 bytes; null when larger. */
async function readText(
  request: Request,
  limit: number,
): Promise<string | null> {
  if (Number(request.headers.get("Content-Length") ?? 0) > limit) return null;
  const text = await request.text();
  return new TextEncoder().encode(text).length <= limit ? text : null;
}

/** A small JSON body, or null when oversized, missing or malformed. */
async function readJson(request: Request): Promise<unknown> {
  const text = await readText(request, MAX_JSON_BYTES);
  try {
    return JSON.parse(text ?? "null");
  } catch {
    return null;
  }
}

/**
 * The session behind the request's cookie, or null when absent, expired or
 * unreadable. Only the token's SHA-256 digest is looked up in D1.
 */
async function currentSession(
  request: Request,
  env: Env,
): Promise<Session | null> {
  const token = readSessionToken(request.headers.get("Cookie"));
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const row = await env.DB.prepare(
    `SELECT s.player_id AS id,
            COALESCE(u.username, s.guest_name) AS name,
            s.user_id IS NULL AS isGuest,
            COALESCE(u.is_admin, 0) AS isAdmin
       FROM sessions s LEFT JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(tokenHash, Date.now())
    .first();
  // SQLite returns 0/1 for booleans.
  const identity = parseIdentity(
    row && { ...row, isGuest: row.isGuest === 1, isAdmin: row.isAdmin === 1 },
  );
  return identity && { ...identity, tokenHash };
}

/** Whether a player id or an address is on the ban list. */
async function isBanned(
  env: Env,
  playerId: string | null,
  ip: string | null,
): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT 1 FROM bans WHERE player_id = ? OR ip = ? LIMIT 1",
  )
    .bind(playerId, ip)
    .first();
  return row !== null;
}

/** Stores a new session and returns its Set-Cookie header. */
async function startSession(
  env: Env,
  request: Request,
  playerId: string,
  account: { userId: string } | { guestName: string },
): Promise<string> {
  const token = newSessionToken();
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO sessions
       (token_hash, player_id, user_id, guest_name, ip, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      await hashToken(token),
      playerId,
      "userId" in account ? account.userId : null,
      "guestName" in account ? account.guestName : null,
      clientIp(request),
      now,
      now + SESSION_MAX_AGE_SECONDS * 1000,
    )
    .run();
  return sessionCookie(token);
}

/** Ends a friendship, or turns down or takes back a request. */
async function unfriend(env: Env, a: string, b: string): Promise<void> {
  await env.DB.prepare(
    `DELETE FROM friend_requests
     WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1)`,
  )
    .bind(a, b)
    .run();
}

/** The Durable Object of a room copy: an apartment's by its owner, or a
 * numbered copy's. */
function stubFor(env: Env, room: RoomCopy) {
  return room.owner
    ? env.ROOMS.getByName(homeObjectName(room.owner))
    : roomStub(env, room.roomId, room.copy);
}

/** Whether two players are friends (each asked the other) and neither has
 * blocked the other. */
async function areFriends(env: Env, a: string, b: string): Promise<boolean> {
  const row = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM friend_requests
        WHERE (from_id = ?1 AND to_id = ?2) OR (from_id = ?2 AND to_id = ?1))
       AS asks,
       (SELECT COUNT(*) FROM blocks
        WHERE (blocker_id = ?1 AND blocked_id = ?2)
           OR (blocker_id = ?2 AND blocked_id = ?1)) AS blocks`,
  )
    .bind(a, b)
    .first();
  return row?.asks === 2 && row?.blocks === 0;
}

/**
 * Disconnects a banned player from every apartment they could be in. Apartment
 * copies are never in the Directory, so ask their own and each mutual friend's
 * (see `apartmentHostIds`); returns how many had them.
 */
async function kickFromApartments(env: Env, targetId: string): Promise<number> {
  const ids = async (sql: string) =>
    (await env.DB.prepare(sql).bind(targetId).all()).results.flatMap((row) =>
      typeof row.other === "string" ? [row.other] : [],
    );
  const hosts = apartmentHostIds(
    targetId,
    await ids(
      "SELECT to_id AS other FROM friend_requests WHERE from_id = ? LIMIT 1000",
    ),
    await ids(
      "SELECT from_id AS other FROM friend_requests WHERE to_id = ? LIMIT 1000",
    ),
  );
  // one unreachable apartment must not leave the others connected
  const results = await Promise.allSettled(
    hosts.map((host) =>
      env.ROOMS.getByName(homeObjectName(host)).enforceBan(targetId),
    ),
  );
  return results.filter((r) => r.status === "fulfilled" && r.value).length;
}

/**
 * A player's sent and received friend requests with names, plus where mutual
 * friends are (from the Directory). Requests are rows; a friendship is two.
 */
async function friendsOf(env: Env, id: string) {
  const ids = async (sql: string) =>
    (await env.DB.prepare(sql).bind(id).all()).results.flatMap((row) =>
      typeof row.other === "string" ? [row.other] : [],
    );
  const sentTo = await ids(
    "SELECT to_id AS other FROM friend_requests WHERE from_id = ? LIMIT 1000",
  );
  const receivedFrom = await ids(
    "SELECT from_id AS other FROM friend_requests WHERE to_id = ? LIMIT 1000",
  );
  const everyone = JSON.stringify([...new Set([...sentTo, ...receivedFrom])]);
  // an account's username, or a guest's name while their session lasts
  const { results } = await env.DB.prepare(
    `SELECT id, username AS name FROM users
     WHERE id IN (SELECT value FROM json_each(?1))
     UNION ALL
     SELECT player_id AS id, guest_name AS name FROM sessions
     WHERE player_id IN (SELECT value FROM json_each(?1))
       AND guest_name IS NOT NULL AND expires_at > ?2`,
  )
    .bind(everyone, Date.now())
    .all();
  const names = new Map<string, string>();
  for (const { id: other, name } of results)
    if (typeof other === "string" && typeof name === "string")
      names.set(other, name);
  // only mutual friends see where each other are
  const received = new Set(receivedFrom);
  const mutual = sentTo.filter((other) => received.has(other));
  const rooms = new Map<string, FriendRoom>(
    (await env.DIRECTORY.getByName(DIRECTORY_NAME).where(mutual)).map(
      ({ id: other, roomId, copy, venue }) => [
        other,
        // the venue only when it is a place inside the room (the city's walk-ins)
        venue === roomId ? { roomId, copy } : { roomId, copy, venue },
      ],
    ),
  );
  return friendLists(sentTo, receivedFrom, names, rooms);
}

/** What the client needs of a state: totals, title, today's headroom and revision. */
function progressBody(state: ProgressState, now: number, rev: number) {
  const today = state.day === dayOf(now) ? state.dayXp : 0;
  return {
    xp: state.xp,
    title: state.title,
    dailyXpLeft: Math.max(0, DAILY_XP_CAP - today),
    rev,
  };
}

/** Just the fields safe to show a client (drops the session token digest). */
function publicIdentity({ id, name, isGuest, isAdmin }: Identity): Identity {
  return { id, name, isGuest, isAdmin };
}

/**
 * Runs one matched route. The first switch holds routes that work without a
 * session; everything after it requires one (401 `no-session`). Handlers
 * validate input, apply rate limits, then act; errors are fixed codes.
 */
async function handle(
  route: Route,
  request: Request,
  env: Env,
  url: URL,
): Promise<Response> {
  const session = await currentSession(request, env);
  switch (route.kind) {
    case "guest": {
      // An existing guest session is reused, so reloads keep the same identity.
      if (session?.isGuest) return json(publicIdentity(session));
      const limited = await rateLimited(env, request, "guest");
      if (limited) return limited;
      if (await isBanned(env, null, clientIp(request)))
        return error(403, "banned");
      const identity: Identity = {
        id: newPlayerId("g"),
        name: generateGuestName(randomUnit),
        isGuest: true,
        isAdmin: false,
      };
      const cookie = await startSession(env, request, identity.id, {
        guestName: identity.name,
      });
      return json(identity, 201, { "Set-Cookie": cookie });
    }
    case "signup": {
      // Validate before spending a rate-limit token on garbage.
      const credentials = parseCredentials(await readJson(request));
      if (!credentials) return error(400, "invalid-credentials");
      const limited = await rateLimited(env, request, "signup");
      if (limited) return limited;
      if (await isBanned(env, null, clientIp(request)))
        return error(403, "banned");
      const { username, password } = credentials;
      // Hash before the lookup so a taken name answers no faster than a free one.
      const passwordHash = await hashPassword(password);
      const taken = await env.DB.prepare(
        "SELECT 1 FROM users WHERE username_key = ?",
      )
        .bind(username.toLowerCase())
        .first();
      if (taken) return error(409, "username-taken");
      const identity: Identity = {
        id: newPlayerId("u"),
        name: username,
        isGuest: false,
        isAdmin: false,
      };
      try {
        await env.DB.prepare(
          `INSERT INTO users (id, username, username_key, password_hash, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
          .bind(
            identity.id,
            username,
            username.toLowerCase(),
            passwordHash,
            Date.now(),
          )
          .run();
      } catch (err) {
        // A concurrent signup won the race for the same name (username_key is unique).
        if (err instanceof Error && /UNIQUE/i.test(err.message))
          return error(409, "username-taken");
        throw err;
      }
      // Upgrading a guest ends the guest session; the client uploads its save next.
      if (session?.isGuest)
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
          .bind(session.tokenHash)
          .run();
      const cookie = await startSession(env, request, identity.id, {
        userId: identity.id,
      });
      return json(identity, 201, { "Set-Cookie": cookie });
    }
    case "login": {
      const credentials = parseCredentials(await readJson(request));
      // Malformed credentials answer like wrong ones, revealing nothing.
      if (!credentials) return error(401, "wrong-credentials");
      const limited = await rateLimited(
        env,
        request,
        "login",
        credentials.username.toLowerCase(),
      );
      if (limited) return limited;
      const user = await env.DB.prepare(
        "SELECT id, username, password_hash, is_admin FROM users WHERE username_key = ?",
      )
        .bind(credentials.username.toLowerCase())
        .first();
      const identity = parseIdentity(
        user && {
          id: user.id,
          name: user.username,
          isGuest: false,
          isAdmin: user.is_admin === 1,
        },
      );
      const stored =
        identity && typeof user?.password_hash === "string"
          ? user.password_hash
          : null;
      // Unknown users cost a full hash too, and get the same answer.
      if (!(await checkLogin(credentials.password, stored)) || !identity)
        return error(401, "wrong-credentials");
      if (await isBanned(env, identity.id, clientIp(request)))
        return error(403, "banned");
      const cookie = await startSession(env, request, identity.id, {
        userId: identity.id,
      });
      return json(identity, 200, { "Set-Cookie": cookie });
    }
    case "logout":
      if (session)
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?")
          .bind(session.tokenHash)
          .run();
      return new Response(null, {
        status: 204,
        headers: { "Set-Cookie": clearSessionCookie() },
      });
    // Public: the lobby lists copies before anyone signs in.
    case "rooms":
      return json(
        await env.DIRECTORY.getByName(DIRECTORY_NAME).list(route.roomId),
      );
  }

  if (!session) return error(401, "no-session");
  switch (route.kind) {
    case "me":
      return json(publicIdentity(session));
    case "save-get": {
      if (session.isGuest) return error(403, "guest-saves-are-local");
      const row = await env.DB.prepare(
        "SELECT data FROM saves WHERE user_id = ?",
      )
        .bind(session.id)
        .first();
      const data = typeof row?.data === "string" ? row.data : null;
      const stored = data
        ? loadSave(data, session.name)
        : createDefaultSave(session.name);
      // XP and the title are the server's; the stored copy only carries them.
      // The revision header lets the client detect progress changed meanwhile.
      const { state, rev } = await loadProgress(
        env.DB,
        session.id,
        session.name,
      );
      const save = {
        ...stored,
        hobbyCoins: stored.hobbyCoins ?? 0,
        progression: progressionOf(state),
      };
      return new Response(serializeSave(save), {
        headers: {
          "Content-Type": "application/json",
          [PROGRESS_REV_HEADER]: String(rev),
        },
      });
    }
    case "save-put": {
      if (session.isGuest) return error(403, "guest-saves-are-local");
      const raw = await readText(request, MAX_SAVE_BYTES);
      const save = raw === null ? null : parseSave(raw, session.name);
      // A save is accepted only unrepaired (parseSave) and under this account's name.
      if (!save || save.name !== session.name)
        return error(400, "invalid-save");
      // ?hobbies=1: a lightweight upload that may only add hobby records.
      const hobbiesOnly =
        new URL(request.url).searchParams.get("hobbies") === "1";
      const owned = await persistAccountSaveWithRev(
        env.DB,
        session.id,
        session.name,
        save,
        Date.now(),
        hobbiesOnly,
      );
      return owned === "busy"
        ? error(409, "busy")
        : new Response(JSON.stringify(owned.save), {
            headers: {
              "Content-Type": "application/json",
              [PROGRESS_REV_HEADER]: String(owned.rev),
            },
          });
    }
    case "progress":
    case "progress-score":
    case "progress-visit":
    case "progress-city-event":
    case "progress-event-night":
    case "progress-shift":
    case "progress-lift":
    case "progress-courier-start":
    case "progress-courier-settle":
    case "progress-title": {
      // guests keep progress on the device; only accounts have a server row
      if (session.isGuest) return error(403, "guest-progress-is-local");
      const now = Date.now();
      if (route.kind === "progress") {
        const { state, rev } = await loadProgress(
          env.DB,
          session.id,
          session.name,
        );
        return json(progressBody(state, now, rev));
      }
      // Exactly one parser matches the route; the rest read `false`. Anything
      // that parses to nothing is refused before spending a rate-limit token.
      const body = await readJson(request);
      const score =
        route.kind === "progress-score" && parseScoreSubmission(body);
      const visit = route.kind === "progress-visit" && parseVisit(body);
      const cityEvent =
        route.kind === "progress-city-event" && parseCityEvent(body);
      const eventNight =
        route.kind === "progress-event-night" && parseVisit(body);
      const shift = route.kind === "progress-shift" && parseShift(body);
      const lift = route.kind === "progress-lift" && parseLift(body);
      const courierStart =
        route.kind === "progress-courier-start" && parseCourierStart(body);
      const courierSettle =
        route.kind === "progress-courier-settle" && parseCourierSettle(body);
      const title = route.kind === "progress-title" && parseTitleChoice(body);
      if (
        !score &&
        !visit &&
        !cityEvent &&
        !eventNight &&
        !shift &&
        !lift &&
        !courierStart &&
        !courierSettle &&
        !title
      )
        return error(400, "invalid-progress");
      const limited = await rateLimited(
        env,
        request,
        "progress",
        "",
        session.id,
      );
      if (limited) return limited;
      // Starting a courier run: the server must have seen the player at the
      // pickup (position from their room copy), so it is not client-claimed.
      if (courierStart) {
        const [at] = await env.DIRECTORY.getByName(DIRECTORY_NAME).where([
          session.id,
        ]);
        const seen =
          at?.roomId === "city"
            ? await roomStub(env, at.roomId, at.copy).positionOf(session.id)
            : null;
        const position: [number, number] | null = seen
          ? [seen.x, seen.z]
          : null;
        if (!courierPickupReachable(courierStart.pickup, position))
          return error(409, COURIER_NOT_AT_PICKUP);
        const claim = await issueCourierContract(
          env.DB,
          session.id,
          courierStart.pickup,
          courierStart.drop,
          now,
          now,
        );
        if (!claim) return error(422, "refused");
        if (at?.roomId === "city") {
          try {
            await roomStub(env, at.roomId, at.copy).trackCourier(session.id, {
              id: claim.id,
              userId: session.id,
              pickup: courierStart.pickup,
              drop: courierStart.drop,
              endsAt: claim.endsAt,
              pickupObservedAt: now,
              dropObservedAt: null,
            });
          } catch (err) {
            // RoomInstance also hydrates active contracts on wake/join/settle.
            console.error("trackCourier failed", err);
          }
        }
        return json(claim, 201);
      }
      // Settling: for a delivery, ask the room copy for the milestones it
      // observed (best effort; settlement merges what D1 already has).
      if (courierSettle) {
        let observed: Partial<ObservedCourierMilestones> | undefined;
        if (courierSettle.outcome === "delivered") {
          const [at] = await env.DIRECTORY.getByName(DIRECTORY_NAME).where([
            session.id,
          ]);
          if (at?.roomId === "city") {
            try {
              observed =
                (await roomStub(env, at.roomId, at.copy).observeCourier(
                  session.id,
                  courierSettle.claimId,
                  now,
                )) ?? undefined;
            } catch (err) {
              console.error("observeCourier failed", err);
            }
          }
        }
        const settled = await settleCourierContract(
          env.DB,
          session.id,
          session.name,
          courierSettle.claimId,
          courierSettle.outcome,
          courierSettle.health,
          now,
          observed,
        );
        if (settled === "busy") return error(409, "busy");
        if (settled && "incomplete" in settled)
          return error(409, COURIER_ROUTE_INCOMPLETE);
        if (!settled) return error(422, "refused");
        return json({
          ...settled.result,
          ...progressBody(settled.state, now, settled.rev),
        });
      }
      // Shifts with a settlement id are idempotent (receipts); ones without
      // fall through to the older updateProgress path below.
      if (shift && shift.settlementId !== undefined) {
        const settled = await settleShiftResult(
          env.DB,
          session.id,
          session.name,
          shift.job,
          shift.result,
          shift.settlementId,
          now,
        );
        if (settled === "busy") return error(409, "busy");
        if (!settled) return error(422, "refused");
        if ("cooldown" in settled)
          return error(409, SHIFT_COOLDOWN, {
            "Retry-After": String(
              Math.max(1, Math.ceil(settled.retryAfterMs / 1000)),
            ),
          });
        return json({
          ...settled.result,
          ...progressBody(settled.state, now, settled.rev),
        });
      }
      // a walk-in venue's visit or event-night claim needs the server to have
      // seen her go in; the client keeps it queued (or retries) on this 409
      const claim = visit || eventNight;
      if (claim) {
        const [at] = await env.DIRECTORY.getByName(DIRECTORY_NAME).where([
          session.id,
        ]);
        if (!visitVerified(claim.roomId, at?.venue))
          return error(409, "not-in-venue");
      }
      if (cityEvent) {
        // the server pays only a player it has seen near the action (#950);
        // position is null when the player is not in a city copy
        const [at] = await env.DIRECTORY.getByName(DIRECTORY_NAME).where([
          session.id,
        ]);
        const seen =
          at?.roomId === "city"
            ? await roomStub(env, at.roomId, at.copy).positionOf(session.id)
            : null;
        const position: [number, number] | null = seen
          ? [seen.x, seen.z]
          : null;
        if (cityEvent.kind === "car-meet") {
          const row = await env.DB.prepare(
            "SELECT data FROM saves WHERE user_id = ?",
          )
            .bind(session.id)
            .first();
          const car =
            typeof row?.data === "string"
              ? loadSave(row.data, session.name).car
              : null;
          if (!parkedCarMeetReachable(cityEvent.slot, now, seen, car))
            return error(409, "not-at-event");
        } else if (
          !cityEventReachable(cityEvent.kind, cityEvent.slot, now, position)
        )
          return error(409, "not-at-event");
      }
      // The remaining claims share one optimistic read-decide-write loop: each
      // branch below returns the next state, its weekly-board effects and the
      // result body, or null to refuse (422).
      const outcome = await updateProgress(
        env.DB,
        session.id,
        session.name,
        now,
        (state) => {
          if (score) {
            // These games are graded elsewhere (hobby journals, saves), so a bare
            // score from the client never pays here.
            if (
              score.game === "pet-show" ||
              score.game === "home-cooking" ||
              score.game === "crafting"
            )
              return null;
            const r = applyScore(state, score.game, score.score, now);
            return (
              r && {
                state: r.state,
                effects: {
                  score: { game: score.game, value: score.score },
                  xp: { ladder: r.ladder, amount: r.xp },
                },
                result: {
                  grade: r.grade,
                  ladder: r.ladder,
                  gained: r.xp,
                  best: r.best,
                  capped: r.capped,
                },
              }
            );
          }
          if (visit) {
            const r = applyVisit(state, visit.roomId);
            return {
              state: r.state,
              effects: { xp: { ladder: r.ladder, amount: r.xp } },
              result: { ladder: r.ladder, gained: r.xp },
            };
          }
          if (cityEvent) {
            const r = applyCityEvent(
              state,
              cityEvent.kind,
              cityEvent.slot,
              now,
            );
            return {
              state: r.state,
              effects: { xp: { ladder: r.ladder, amount: r.xp } },
              result: { ladder: r.ladder, gained: r.xp },
            };
          }
          if (eventNight) {
            const r = applyEventNight(state, eventNight.roomId, now);
            return {
              state: r.state,
              effects: { xp: { ladder: r.ladder, amount: r.xp } },
              result: { ladder: r.ladder, gained: r.xp },
            };
          }
          if (shift) {
            const r = applyShift(state, shift.job, shift.result, now);
            return (
              r && {
                state: r.state,
                effects: { xp: { ladder: r.ladder, amount: r.xp } },
                result: { ladder: r.ladder, gained: r.xp },
              }
            );
          }
          if (lift) {
            const r = applyLift(state, lift.item, lift.store, now);
            return (
              r && {
                state: r.state,
                effects: { xp: { ladder: r.ladder, amount: r.xp } },
                result: { ladder: r.ladder, gained: r.xp },
              }
            );
          }
          // Last remaining kind: a title choice (null when not earned).
          const next = title ? applyTitle(state, title.title) : null;
          return next && { state: next, effects: {}, result: {} };
        },
      );
      if (outcome === "busy") return error(409, "busy");
      if (!outcome) return error(422, "refused");
      return json({
        ...outcome.result,
        ...progressBody(outcome.state, now, outcome.rev),
      });
    }
    // Boards show usernames only and hide banned and blocked players.
    case "board-score":
      return json(await scoreBoard(env.DB, route.game, session.id, Date.now()));
    case "board-ladder":
      return json(
        await ladderBoard(env.DB, route.ladder, session.id, Date.now()),
      );
    case "report": {
      const report = parseReport(await readJson(request));
      if (!report) return error(400, "invalid-report");
      const limited = await rateLimited(env, request, "report", "", session.id);
      if (limited) return limited;
      // Attach the room copy's recent (unfiltered) chat as evidence.
      const chat = await stubFor(env, report).recentChat();
      await env.DB.prepare(
        `INSERT INTO reports
           (reporter_id, target_id, reason, room_id, copy, chat, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
        .bind(
          session.id,
          report.targetId,
          report.reason,
          report.roomId,
          report.copy,
          JSON.stringify(chat),
          Date.now(),
        )
        .run();
      return new Response(null, { status: 201 });
    }
    // Admin routes check the flag from the session row, never from the client.
    case "admin-reports": {
      if (!session.isAdmin) return error(403, "forbidden");
      const { results } = await env.DB.prepare(
        `SELECT id, reporter_id, target_id, reason, room_id, copy, chat, created_at
         FROM reports ORDER BY created_at DESC LIMIT 50`,
      ).all();
      return json({ reports: results });
    }
    case "admin-ban": {
      if (!session.isAdmin) return error(403, "forbidden");
      const ban = parseBan(await readJson(request));
      if (!ban || ban.targetId === session.id) return error(400, "invalid-ban");
      // A guest id dies with its session, so a guest ban also covers their
      // last address; accounts are banned by id only.
      const last = ban.targetId.startsWith("g_")
        ? await env.DB.prepare(
            `SELECT ip FROM sessions WHERE player_id = ? AND ip IS NOT NULL
             ORDER BY created_at DESC LIMIT 1`,
          )
            .bind(ban.targetId)
            .first()
        : null;
      const ip = typeof last?.ip === "string" ? last.ip : null;
      await env.DB.batch([
        env.DB.prepare(
          "INSERT INTO bans (player_id, ip, reason, created_at) VALUES (?, ?, ?, ?)",
        ).bind(ban.targetId, ip, ban.reason, Date.now()),
        // Signed out everywhere; login and new guest sessions check bans.
        env.DB.prepare("DELETE FROM sessions WHERE player_id = ?").bind(
          ban.targetId,
        ),
      ]);
      const kicked =
        (await env.DIRECTORY.getByName(DIRECTORY_NAME).kickEverywhere(
          ban.targetId,
        )) + (await kickFromApartments(env, ban.targetId));
      return json({ banned: ban.targetId, addressBanned: ip !== null, kicked });
    }
    case "block": {
      const block = parseBlock(await readJson(request));
      if (!block || block.targetId === session.id)
        return error(400, "invalid-block");
      const limited = await rateLimited(env, request, "block", "", session.id);
      if (limited) return limited;
      await env.DB.prepare(
        `INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at)
         VALUES (?, ?, ?)`,
      )
        .bind(session.id, block.targetId, Date.now())
        .run();
      // Blocking also ends any friendship or pending request, both ways.
      await unfriend(env, session.id, block.targetId);
      if (block.room)
        await stubFor(env, block.room).block(session.id, block.targetId);
      return new Response(null, { status: 204 });
    }
    case "friend": {
      const targetId = parseTarget(await readJson(request));
      if (!targetId || targetId === session.id)
        return error(400, "invalid-friend");
      const limited = await rateLimited(env, request, "friend", "", session.id);
      if (limited) return limited;
      // blocked either way, the request quietly goes nowhere
      await env.DB.prepare(
        `INSERT OR IGNORE INTO friend_requests (from_id, to_id, created_at)
         SELECT ?1, ?2, ?3 WHERE NOT EXISTS (
           SELECT 1 FROM blocks
           WHERE (blocker_id = ?1 AND blocked_id = ?2)
              OR (blocker_id = ?2 AND blocked_id = ?1))`,
      )
        .bind(session.id, targetId, Date.now())
        .run();
      return new Response(null, { status: 204 });
    }
    case "unfriend": {
      const targetId = parseTarget(await readJson(request));
      if (!targetId) return error(400, "invalid-friend");
      await unfriend(env, session.id, targetId);
      return new Response(null, { status: 204 });
    }
    case "friends":
      return json(await friendsOf(env, session.id));
    case "ws": {
      if (request.headers.get("Upgrade") !== "websocket")
        return error(426, "expected-websocket");
      if (await isBanned(env, session.id, clientIp(request)))
        return error(403, "banned");
      // Overwrite whatever the client sent: only the gateway vouches for identity.
      const headers = new Headers(request.headers);
      headers.set(IDENTITY_HEADER, JSON.stringify(publicIdentity(session)));
      return roomStub(env, route.roomId, route.copy).fetch(
        new Request(url, { headers }),
      );
    }
    case "home": {
      if (request.headers.get("Upgrade") !== "websocket")
        return error(426, "expected-websocket");
      if (await isBanned(env, session.id, clientIp(request)))
        return error(403, "banned");
      // your own place, or a friend's (the apartment itself checks that
      // they're home and the door is unlocked)
      if (
        session.id !== route.ownerId &&
        !(await areFriends(env, session.id, route.ownerId))
      )
        return error(403, "not-friends");
      const headers = new Headers(request.headers);
      headers.set(IDENTITY_HEADER, JSON.stringify(publicIdentity(session)));
      return env.ROOMS.getByName(homeObjectName(route.ownerId)).fetch(
        new Request(url, { headers }),
      );
    }
  }
}

/** Worker entry point: every /api and /ws request lands in `fetch`. */
export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const route = matchRoute(request.method, url.pathname);
    let response: Response;
    // Order matters: unknown paths 404, then the Origin check (CSRF and
    // cross-site WebSocket defense) runs before any handler sees the request.
    if (!route) response = error(404, "not-found");
    else if (
      needsOriginCheck(request.method, route) &&
      !isAllowedOrigin(
        request.headers.get("Origin"),
        url.origin,
        parseAllowedOrigins(env.ALLOWED_ORIGINS),
      )
    )
      response = error(403, "bad-origin");
    else
      try {
        response = await handle(route, request, env, url);
      } catch (cause) {
        // Logged for us; the client only ever sees the code.
        console.error(cause);
        response = error(500, "server-error");
      }
    // A 101 upgrade carries the socket and must be returned untouched.
    if (response.webSocket) return response;
    // Copy first: responses passed through from a Durable Object are immutable.
    const secured = new Response(response.body, response);
    applySecurityHeaders(secured.headers);
    return secured;
  },
} satisfies ExportedHandler<Env>;
