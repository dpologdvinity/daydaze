// SQLite coverage for the session write shared by guest, signup and login.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { readSessionToken } from "./cookies.ts";
import { hashToken } from "./sessions.ts";
import { startSession } from "./sessionStore.ts";

test("starting a session deletes expired rows and preserves live ones", async (t) => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  const migrations = new URL("../migrations/", import.meta.url);
  for (const file of readdirSync(migrations)
    .filter((name) => name.endsWith(".sql"))
    .sort())
    sqlite.exec(readFileSync(new URL(file, migrations), "utf8"));

  const now = 1_000;
  const seed = sqlite.prepare(
    "INSERT INTO sessions (token_hash, player_id, created_at, expires_at) VALUES (?, ?, 0, ?)",
  );
  seed.run("expired", "g_expired", now - 1);
  seed.run("at-boundary", "g_boundary", now);
  seed.run("live", "g_live", now + 1);

  // There can be a large backlog when cleanup first rolls out.
  for (let i = 0; i < 499; i++) seed.run(`old-${i}`, "g_old", now - 2);

  const db = {
    prepare: (sql: string) => ({
      bind: (...values: (string | number | null)[]) => ({
        run: async () => sqlite.prepare(sql).run(...values),
      }),
    }),
  };
  const cookie = await startSession(
    db,
    null,
    "g_new",
    { guestName: "NewGuest" },
    now,
  );

  const remaining = sqlite.prepare(
    "SELECT token_hash FROM sessions WHERE expires_at <= ?",
  );
  assert.equal(remaining.get(now)?.token_hash, "at-boundary");
  await startSession(db, null, "g_second", { guestName: "NewGuest" }, now);
  assert.deepEqual(remaining.all(now), []);

  const token = readSessionToken(cookie);
  assert.ok(token);
  const digest = await hashToken(token);
  const rows = sqlite
    .prepare(
      "SELECT player_id, token_hash FROM sessions WHERE player_id != 'g_second' ORDER BY player_id",
    )
    .all();
  assert.deepEqual(
    rows.map(({ player_id, token_hash }) => [player_id, token_hash]),
    [
      ["g_live", "live"],
      ["g_new", digest],
    ],
  );
});
