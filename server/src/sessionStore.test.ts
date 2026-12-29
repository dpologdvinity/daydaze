// Tests for server/src/sessionStore.ts, run on an in-memory SQLite with the real migrations.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { PURGE_BATCH, purgeExpiredSessions } from "./sessionStore.ts";

const MIGRATIONS = new URL("../migrations/", import.meta.url);

function database() {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort())
    sqlite.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  const insert = sqlite.prepare(
    `INSERT INTO sessions (token_hash, player_id, created_at, expires_at)
     VALUES (?, 'g_x', 0, ?)`,
  );
  const count = () =>
    Number(sqlite.prepare("SELECT COUNT(*) AS n FROM sessions").get()?.n);
  // just the slice of D1 the module uses
  const db = {
    prepare: (sql: string) => ({
      bind: (...values: (string | number)[]) => ({
        run: async () => sqlite.prepare(sql).run(...values),
      }),
    }),
  };
  return { sqlite, insert, count, db };
}

test("expired sessions are deleted and live ones stay", async () => {
  const { insert, count, sqlite, db } = database();
  insert.run("old", 1000);
  insert.run("live", 5000);
  await purgeExpiredSessions(db, 2000);
  assert.equal(count(), 1);
  assert.equal(
    sqlite.prepare("SELECT token_hash FROM sessions").get()?.token_hash,
    "live",
  );
});

test("one call deletes at most a batch, so a big backlog drains over several", async () => {
  const { insert, count, db } = database();
  for (let i = 0; i < PURGE_BATCH + 5; i++) insert.run(`old${i}`, 1);
  await purgeExpiredSessions(db, 2000);
  assert.equal(count(), 5);
  await purgeExpiredSessions(db, 2000);
  assert.equal(count(), 0);
});
