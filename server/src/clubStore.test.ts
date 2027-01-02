// Real SQLite tests for the account-backed club directory and conditional writes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { Db, Statement } from "./progressStore.ts";
import { clubDirectory, applyClubAction, clubReports } from "./clubStore.ts";
import { CLUB_MAX_MEMBERS, CLUB_IDLE_MS } from "../../src/net/clubs.ts";

const NOW = 100_000_000;
const create = {
  type: "create",
  name: "City Garden",
  interest: "gardening",
  badge: "leaf",
  color: "#2e8b57",
  listed: true,
} as const;

function database() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  for (const file of ["0001_init.sql", "0014_clubs.sql"])
    sqlite.exec(
      readFileSync(new URL(`../migrations/${file}`, import.meta.url), "utf8"),
    );
  const parts = new Map<Statement, { sql: string; values: unknown[] }>();
  const valuesFor = (values: unknown[]) =>
    values.map((value) => {
      assert.ok(
        value === null ||
          typeof value === "string" ||
          typeof value === "number",
      );
      return value;
    });
  const statement = (sql: string, values: unknown[]): Statement => {
    const result: Statement = {
      bind: (...next) => statement(sql, next),
      first: async () => sqlite.prepare(sql).get(...valuesFor(values)) ?? null,
      all: async () => ({
        results: sqlite.prepare(sql).all(...valuesFor(values)),
      }),
      run: async () => sqlite.prepare(sql).run(...valuesFor(values)),
    };
    parts.set(result, { sql, values });
    return result;
  };
  const db: Db = {
    prepare: (sql) => statement(sql, []),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const data = statements.map((stmt) => {
          const part = parts.get(stmt);
          assert.ok(part);
          const query = sqlite.prepare(part.sql);
          const values = valuesFor(part.values);
          if (query.columns().length)
            return { meta: { changes: 0 }, results: query.all(...values) };
          return {
            meta: { changes: Number(query.run(...values).changes) },
            results: [],
          };
        });
        sqlite.exec("COMMIT");
        return data;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const user = (id: string) =>
    sqlite
      .prepare(
        "INSERT INTO users (id,username,username_key,password_hash,created_at) VALUES (?,?,?,'x',0)",
      )
      .run(id, id, id);
  const block = (a: string, b: string) =>
    sqlite.prepare("INSERT INTO blocks VALUES (?,?,?)").run(a, b, NOW);
  for (const id of ["u_owner", "u_guest", "u_other"]) user(id);
  return { sqlite, db, user, block };
}

test("create, persistent discovery, request, approval and leave use server membership", async () => {
  const { sqlite, db } = database();
  assert.ok(await applyClubAction(db, "u_owner", create, NOW, "club_a"));
  assert.equal(
    await applyClubAction(db, "u_owner", create, NOW, "club_b"),
    false,
  );
  const publicView = (await clubDirectory(db, "u_guest", NOW)).clubs[0];
  assert.ok(publicView);
  assert.equal(publicView.membership, "none");
  assert.equal(publicView.count, 1);
  assert.deepEqual(publicView.members, []);
  assert.ok(
    await applyClubAction(
      db,
      "u_guest",
      { type: "request", clubId: "club_a" },
      NOW,
      "unused",
    ),
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "request", clubId: "club_a" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.equal(
    (await clubDirectory(db, "u_guest", NOW)).clubs[0]?.membership,
    "pending",
  );
  assert.equal(
    (await clubDirectory(db, "u_owner", NOW)).clubs[0]?.requests[0]?.id,
    "u_guest",
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_other",
      { type: "approve", clubId: "club_a", targetId: "u_guest" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_owner",
      { type: "approve", clubId: "club_a", targetId: "u_guest" },
      NOW,
      "unused",
    ),
  );
  const joined = (await clubDirectory(db, "u_guest", NOW)).clubs[0];
  assert.equal(joined?.membership, "member");
  assert.equal(joined?.members.length, 2);
  assert.deepEqual(joined?.requests, []);
  assert.ok(
    await applyClubAction(
      db,
      "u_guest",
      { type: "leave", clubId: "club_a" },
      NOW,
      "unused",
    ),
  );
  assert.equal(
    (await clubDirectory(db, "u_guest", NOW)).clubs[0]?.membership,
    "none",
  );
  sqlite.close();
});

test("privacy, blocks, owner transfer, decline and removal are enforced", async () => {
  const { sqlite, db, block } = database();
  await applyClubAction(
    db,
    "u_owner",
    { ...create, listed: false },
    NOW,
    "club_a",
  );
  assert.deepEqual((await clubDirectory(db, "u_guest", NOW)).clubs, []);
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "request", clubId: "club_a" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "visibility", clubId: "club_a", listed: true },
      NOW,
      "unused",
    ),
    false,
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_owner",
      { type: "visibility", clubId: "club_a", listed: true },
      NOW,
      "unused",
    ),
  );
  await applyClubAction(
    db,
    "u_guest",
    { type: "request", clubId: "club_a" },
    NOW,
    "unused",
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_owner",
      { type: "decline", clubId: "club_a", targetId: "u_guest" },
      NOW,
      "unused",
    ),
  );
  await applyClubAction(
    db,
    "u_guest",
    { type: "request", clubId: "club_a" },
    NOW,
    "unused",
  );
  await applyClubAction(
    db,
    "u_owner",
    { type: "approve", clubId: "club_a", targetId: "u_guest" },
    NOW,
    "unused",
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_owner",
      { type: "leave", clubId: "club_a" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "transfer", clubId: "club_a", targetId: "u_owner" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_owner",
      { type: "transfer", clubId: "club_a", targetId: "u_guest" },
      NOW,
      "unused",
    ),
  );
  assert.equal(
    (await clubDirectory(db, "u_guest", NOW)).clubs[0]?.membership,
    "owner",
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_owner",
      { type: "remove", clubId: "club_a", targetId: "u_guest" },
      NOW,
      "unused",
    ),
    false,
  );
  block("u_other", "u_owner");
  assert.deepEqual((await clubDirectory(db, "u_other", NOW)).clubs, []);
  assert.equal(
    await applyClubAction(
      db,
      "u_other",
      { type: "request", clubId: "club_a" },
      NOW,
      "unused",
    ),
    false,
  );
  block("u_owner", "u_guest");
  assert.equal(
    (await clubDirectory(db, "u_owner", NOW)).clubs[0]?.members.some(
      (m) => m.id === "u_guest",
    ),
    false,
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_guest",
      { type: "remove", clubId: "club_a", targetId: "u_owner" },
      NOW,
      "unused",
    ),
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_guest",
      { type: "leave", clubId: "club_a" },
      NOW,
      "unused",
    ),
  );
  assert.deepEqual((await clubDirectory(db, "u_guest", NOW)).clubs, []);
  sqlite.close();
});

test("inactive listings and bounded groups do not accept new requests", async () => {
  const { sqlite, db, user } = database();
  await applyClubAction(db, "u_owner", create, NOW, "club_a");
  const later = NOW + CLUB_IDLE_MS + 1;
  assert.deepEqual((await clubDirectory(db, "u_guest", later)).clubs, []);
  assert.equal(
    (await clubDirectory(db, "u_owner", later)).clubs[0]?.active,
    false,
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_owner",
      { type: "visibility", clubId: "club_a", listed: true },
      later,
      "unused",
    ),
  );
  for (let i = 0; i < CLUB_MAX_MEMBERS - 1; i++) {
    const id = `u_member${i}`;
    user(id);
    assert.ok(
      await applyClubAction(
        db,
        id,
        { type: "request", clubId: "club_a" },
        later,
        "unused",
      ),
    );
    assert.ok(
      await applyClubAction(
        db,
        "u_owner",
        { type: "approve", clubId: "club_a", targetId: id },
        later,
        "unused",
      ),
    );
  }
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "request", clubId: "club_a" },
      later,
      "unused",
    ),
    false,
  );
  sqlite.close();
});

test("club reports preserve a moderation snapshot and cannot be duplicated", async () => {
  const { sqlite, db } = database();
  await applyClubAction(db, "u_owner", create, NOW, "club_a");
  assert.ok(
    await applyClubAction(
      db,
      "u_guest",
      { type: "report", clubId: "club_a" },
      NOW,
      "unused",
    ),
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "report", clubId: "club_a" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_owner",
      { type: "report", clubId: "club_a" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.equal(
    await applyClubAction(
      db,
      "u_guest",
      { type: "report", clubId: "missing" },
      NOW,
      "unused",
    ),
    false,
  );
  assert.ok(
    await applyClubAction(
      db,
      "u_owner",
      { type: "leave", clubId: "club_a" },
      NOW,
      "unused",
    ),
  );
  assert.deepEqual(await clubReports(db), [
    {
      id: 1,
      clubId: "club_a",
      name: create.name,
      ownerId: "u_owner",
      reporterId: "u_guest",
      at: NOW,
    },
  ]);
  sqlite.close();
});

test("expired requests, membership limits, blocked applicants and tiers stay isolated", async () => {
  const { sqlite, db, user, block } = database();
  const act = (
    actor: string,
    action: import("../../src/net/clubs.ts").ClubAction,
    now = NOW,
    id = "unused",
  ) => applyClubAction(db, actor, action, now, id);
  assert.equal(
    await act("u_owner", { ...create, name: "shit" }, NOW, "bad"),
    false,
  );
  assert.equal(
    await act("u_owner", { ...create, name: "n1gg3r" }, NOW, "bad"),
    false,
  );
  for (let i = 0; i < 5; i++)
    assert.ok(
      await act(
        "u_owner",
        { ...create, name: `Garden ${i}` },
        NOW,
        `club_${i}`,
      ),
    );
  assert.equal(
    await act("u_owner", { ...create, name: "Garden six" }, NOW, "club_6"),
    false,
  );
  assert.ok(await act("u_guest", { type: "request", clubId: "club_0" }));
  block("u_owner", "u_guest");
  assert.equal(
    await act("u_owner", {
      type: "approve",
      clubId: "club_0",
      targetId: "u_guest",
    }),
    false,
  );
  assert.deepEqual(
    (await clubDirectory(db, "u_owner", NOW)).clubs.find(
      (c) => c.id === "club_0",
    )?.requests,
    [],
  );
  const later = NOW + 8 * 86_400_000;
  assert.deepEqual((await clubDirectory(db, "u_guest", later)).clubs, []);
  for (let i = 0; i < 16; i++) {
    const id = `u_pending${i}`;
    user(id);
    assert.ok(await act(id, { type: "request", clubId: "club_0" }, later));
  }
  assert.equal(
    await act("u_other", { type: "request", clubId: "club_0" }, later),
    false,
  );
  assert.ok(
    await act(
      "u_other",
      { type: "request", clubId: "club_0" },
      later + 8 * 86_400_000,
    ),
  );
  sqlite.prepare("UPDATE clubs SET tier=18 WHERE id='club_0'").run();
  assert.equal(
    (await clubDirectory(db, "u_owner", later)).clubs.some(
      (c) => c.id === "club_0",
    ),
    false,
  );
  assert.equal(
    await act("u_owner", {
      type: "visibility",
      clubId: "club_0",
      listed: false,
    }),
    false,
  );
  assert.equal(
    await act(
      "u_other",
      { type: "request", clubId: "club_0" },
      later + 20 * 86_400_000,
    ),
    false,
  );
  assert.ok(
    sqlite
      .prepare(
        "SELECT 1 FROM club_members WHERE club_id='club_0' AND user_id='u_other'",
      )
      .get(),
  );
  sqlite.close();
});

test("invalid stored rows fail closed", async () => {
  const { sqlite, db } = database();
  await applyClubAction(db, "u_owner", create, NOW, "club_a");
  sqlite.prepare("UPDATE clubs SET badge='invalid' WHERE id='club_a'").run();
  await assert.rejects(
    clubDirectory(db, "u_owner", NOW),
    /invalid club directory/,
  );
  sqlite
    .prepare(
      "INSERT INTO club_reports (club_id,name,owner_id,reporter_id,at) VALUES ('club_a','?', 'u_owner','u_guest',0)",
    )
    .run();
  await assert.rejects(clubReports(db), /invalid club report/);
  sqlite.close();
});

test("an incomplete database batch cannot masquerade as a successful directory or action", async () => {
  const { sqlite, db } = database();
  const missing: Db = { ...db, batch: async () => [] };
  await assert.rejects(
    clubDirectory(missing, "u_owner", NOW),
    /incomplete club directory/,
  );
  const partial: Db = {
    ...db,
    batch: async (statements) => (await db.batch(statements)).slice(0, 1),
  };
  await assert.rejects(
    clubDirectory(partial, "u_owner", NOW),
    /incomplete club directory/,
  );
  assert.equal(
    await applyClubAction(
      missing,
      "u_guest",
      { type: "request", clubId: "unused" },
      NOW,
      "unused",
    ),
    false,
  );
  sqlite.close();
});
