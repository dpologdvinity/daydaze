// D1 housekeeping for the `sessions` table: expired rows (which also hold
// client IP addresses) are deleted as new sessions start, so the table cannot
// grow without bound. Used by the Worker's `startSession`.

/** The slice of D1 this module uses (a full `Db` fits it); keeps tests small. */
export type RunDb = {
  prepare(sql: string): {
    bind(...values: (string | number)[]): { run(): Promise<unknown> };
  };
};

/** Most expired rows one call deletes: new sessions add one each, so this keeps pace. */
export const PURGE_BATCH = 100;

/** Deletes up to PURGE_BATCH sessions that expired before `now` (ms). */
export async function purgeExpiredSessions(
  db: RunDb,
  now: number,
): Promise<void> {
  await db
    .prepare(
      `DELETE FROM sessions WHERE token_hash IN (
         SELECT token_hash FROM sessions WHERE expires_at < ? LIMIT ?)`,
    )
    .bind(now, PURGE_BATCH)
    .run();
}
