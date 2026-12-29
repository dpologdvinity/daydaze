// Persists new account and guest sessions for the Worker gateway.

import { SESSION_MAX_AGE_SECONDS, sessionCookie } from "./cookies.ts";
import { hashToken, newSessionToken } from "./sessions.ts";

/** The write-only slice of D1 used when issuing a session. */
type SessionDb = {
  prepare(sql: string): {
    bind(...values: (string | number | null)[]): { run(): Promise<unknown> };
  };
};

/** Bounds each request's share of a backlog of expired sessions. */
const SESSION_PRUNE_BATCH = 500;

/** Purges a batch of expired sessions, stores a new session, and returns its Set-Cookie header. */
export async function startSession(
  db: SessionDb,
  ip: string | null,
  playerId: string,
  account: { userId: string } | { guestName: string },
  now = Date.now(),
): Promise<string> {
  // A session expiring at now is already invalid for cookie lookup.
  await db
    .prepare(
      `DELETE FROM sessions WHERE token_hash IN (
        SELECT token_hash FROM sessions WHERE expires_at <= ?
        ORDER BY expires_at LIMIT ?
      )`,
    )
    .bind(now, SESSION_PRUNE_BATCH)
    .run();
  const token = newSessionToken();
  await db
    .prepare(
      `INSERT INTO sessions
       (token_hash, player_id, user_id, guest_name, ip, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      await hashToken(token),
      playerId,
      "userId" in account ? account.userId : null,
      "guestName" in account ? account.guestName : null,
      ip,
      now,
      now + SESSION_MAX_AGE_SECONDS * 1000,
    )
    .run();
  return sessionCookie(token);
}
