// Tests for server/src/progressStore.ts, run against a real in-memory SQLite
// with the D1 migrations applied: first-contact seeding, graded writes with
// their weekly rows, lost races (a stale write must change nothing, not even
// the boards), and the weekly boards.
import { test } from "node:test";
import { antiqueRecipeFor } from "../../src/game/hobbies/antiqueCatalog.ts";
import { claimAntiqueCommission } from "../../src/game/hobbies/antiqueWorkshop.ts";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  createDefaultSave,
  loadSave,
  serializeSave,
} from "../../src/game/save.ts";
import {
  issueCourierContract,
  ladderBoard,
  loadActiveCourierContracts,
  loadProgress,
  persistAccountSave,
  recordCourierMilestone,
  scoreBoard,
  persistAccountSaveWithRev,
  settleCourierContract,
  settleShiftResult,
  updateProgress,
  type Db,
  type Statement,
} from "./progressStore.ts";
import {
  cleanCooking,
  beginRecipe,
  answerRecipe,
  finishRecipe,
  RECIPES,
} from "../../src/game/hobbies/cooking.ts";
import {
  cleanCrafts,
  beginCraft,
  finishCraft,
} from "../../src/game/hobbies/crafting.ts";
import { adopt } from "../../src/game/venues/outdoors/pet.ts";
import {
  beginPetShow,
  answerShowCue,
  recordPetShow,
} from "../../src/game/hobbies/petTraining.ts";
import { parseSave } from "./validation.ts";
import {
  applyPrize,
  scorePrize,
} from "../../src/game/progression/prizeRewards.ts";
import { payHobbyMilestones } from "../../src/game/progression/hobbyRewards.ts";
import { heistStart } from "../../src/game/city/events/heist.ts";
import type { PrizeGame } from "../../src/game/economy/prizes.ts";
import { JOBS } from "../../src/game/economy/shifts.ts";
import { challengesFor, dayOf } from "../../src/game/economy/challenges.ts";
import { schedule } from "../../src/game/events/events.ts";
import {
  COURIER_PICKUPS,
  pickCourierDrop,
} from "../../src/game/city/events/courier.ts";
import {
  applyCityEvent,
  applyEventNight,
  applyLift,
  applyScore,
  applyHobbyMilestones,
  applyShift,
  applyVisit,
  COURIER_SETTLE_GRACE_MS,
  DAILY_XP_CAP,
  parseProgressRow,
  SHIFT_GAP_MS,
} from "./progressCore.ts";

const NOW = Date.UTC(2026, 10, 18, 12);
const MIGRATIONS = new URL("../migrations/", import.meta.url);

/** A D1-shaped wrapper over node:sqlite; batches run in one transaction. */
function database() {
  const sqlite = new DatabaseSync(":memory:");
  // only *.sql, like `wrangler d1 migrations apply`; the folder holds a README
  for (const file of readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort())
    sqlite.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
  const parts = new Map<Statement, { sql: string; values: unknown[] }>();
  const statement = (sql: string, values: unknown[]): Statement => {
    const made: Statement = {
      bind: (...next) => statement(sql, next),
      first: async () => sqlite.prepare(sql).get(...toSql(values)) ?? null,
      all: async () => ({ results: sqlite.prepare(sql).all(...toSql(values)) }),
      run: async () => sqlite.prepare(sql).run(...toSql(values)),
    };
    parts.set(made, { sql, values });
    return made;
  };
  const db: Db = {
    prepare: (sql) => statement(sql, []),
    async batch(statements) {
      sqlite.exec("BEGIN");
      try {
        const out = statements.map((s) => {
          const part = parts.get(s);
          assert.ok(part);
          const query = sqlite.prepare(part.sql);
          const values = toSql(part.values);
          // like D1, a batched SELECT returns its rows
          if (query.columns().length > 0)
            return { meta: { changes: 0 }, results: query.all(...values) };
          const { changes } = query.run(...values);
          return { meta: { changes: Number(changes) }, results: [] };
        });
        sqlite.exec("COMMIT");
        return out;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { sqlite, db };
}
function toSql(values: unknown[]) {
  return values.map((v) => {
    assert.ok(
      v === null || typeof v === "string" || typeof v === "number",
      `cannot bind ${String(v)}`,
    );
    return v;
  });
}

function addUser(sqlite: DatabaseSync, id: string, name: string) {
  sqlite
    .prepare(
      `INSERT INTO users (id, username, username_key, password_hash, created_at)
       VALUES (?, ?, ?, 'x', 0)`,
    )
    .run(id, name, name.toLowerCase());
}

const score = (game: PrizeGame, value: number) => ({
  game,
  value,
});

/** Grades `value` in `game` for the account and writes it, like the Worker. */
function play(db: Db, id: string, game: PrizeGame, value: number, now = NOW) {
  return updateProgress(db, id, id, now, (state) => {
    const r = applyScore(state, game, value, now);
    return (
      r && {
        state: r.state,
        effects: {
          score: score(game, value),
          xp: { ladder: r.ladder, amount: r.xp },
        },
        result: { gained: r.xp },
      }
    );
  });
}

function weeklyXp(sqlite: DatabaseSync, id: string): number {
  const row = sqlite
    .prepare(
      "SELECT COALESCE(SUM(xp), 0) AS xp FROM weekly_xp WHERE user_id = ?",
    )
    .get(id);
  return Number(row?.xp);
}

test("first contact seeds from the stored save, once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const save = createDefaultSave("Ana");
  save.progression.xp.fame = 300;
  save.visited = ["plaza"];
  sqlite
    .prepare("INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)")
    .run("u_a", serializeSave(save));
  const first = await loadProgress(db, "u_a", "Ana");
  assert.equal(first.state.xp.fame, 300);
  assert.deepEqual(first.state.visited, ["plaza"]);
  // a later, inflated save changes nothing: the row already exists
  save.progression.xp.fame = 99_999;
  sqlite
    .prepare("UPDATE saves SET data = ? WHERE user_id = ?")
    .run(serializeSave(save), "u_a");
  assert.equal((await loadProgress(db, "u_a", "Ana")).state.xp.fame, 300);
  // seeding is not board activity
  assert.equal(weeklyXp(sqlite, "u_a"), 0);
});

test("an account with no save starts from nothing", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const loaded = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(loaded.state.xp, { street: 0, fame: 0, hustle: 0 });
  assert.equal(loaded.rev, 0);
});

test("a graded score updates progress and this week's rows together", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const done = await play(db, "u_a", "bowling", 185);
  assert.ok(done && done !== "busy");
  assert.equal(done.state.xp.fame, 125);
  const loaded = await loadProgress(db, "u_a", "Ana");
  assert.equal(loaded.state.xp.fame, 125);
  assert.equal(loaded.rev, 1);
  assert.equal(weeklyXp(sqlite, "u_a"), 125);
  await play(db, "u_a", "bowling", 100);
  const row = sqlite.prepare("SELECT score FROM weekly_scores").get();
  assert.equal(row?.score, 185, "a worse score keeps the week's best");
  await play(db, "u_a", "bowling", 190);
  assert.equal(
    sqlite.prepare("SELECT score FROM weekly_scores").get()?.score,
    190,
  );
});

test("lower-is-better games keep the week's lowest score", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  await play(db, "u_a", "mini-golf", 1);
  await play(db, "u_a", "mini-golf", 4);
  await play(db, "u_a", "mini-golf", -1);
  assert.equal(
    sqlite.prepare("SELECT score FROM weekly_scores").get()?.score,
    -1,
  );
});

test("a stale write leaves the boards alone and the retry pays once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  await loadProgress(db, "u_a", "Ana");
  let first = true;
  const result = await updateProgress(db, "u_a", "Ana", NOW, (state) => {
    if (first) {
      first = false;
      // a concurrent request wins the race: it writes between our read and write
      sqlite.exec("UPDATE progress SET rev = rev + 1 WHERE user_id = 'u_a'");
    }
    const r = applyScore(state, "bowling", 185, NOW);
    assert.ok(r);
    return {
      state: r.state,
      effects: {
        score: score("bowling", 185),
        xp: { ladder: r.ladder, amount: r.xp },
      },
      result: { gained: r.xp },
    };
  });
  assert.ok(result && result !== "busy");
  assert.equal(weeklyXp(sqlite, "u_a"), 125, "weekly XP counted exactly once");
  assert.equal(
    sqlite.prepare("SELECT COUNT(*) AS n FROM weekly_scores").get()?.n,
    1,
  );
});

test("a write that keeps losing gives up as busy, writing nothing", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  await loadProgress(db, "u_a", "Ana");
  const result = await updateProgress(db, "u_a", "Ana", NOW, (state) => {
    sqlite.exec("UPDATE progress SET rev = rev + 1 WHERE user_id = 'u_a'");
    const r = applyScore(state, "bowling", 185, NOW);
    assert.ok(r);
    return {
      state: r.state,
      effects: { xp: { ladder: r.ladder, amount: r.xp } },
      result: {},
    };
  });
  assert.equal(result, "busy");
  assert.equal(weeklyXp(sqlite, "u_a"), 0);
  assert.equal(
    (await loadProgress(db, "u_a", "Ana")).state.xp.fame,
    0,
    "no XP from the lost writes",
  );
});

test("refusing, or changing nothing, writes nothing", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  assert.equal(await updateProgress(db, "u_a", "Ana", NOW, () => null), null);
  const visit = (state: Parameters<typeof applyVisit>[0]) => {
    const r = applyVisit(state, "plaza");
    return { state: r.state, effects: {}, result: { gained: r.xp } };
  };
  await updateProgress(db, "u_a", "Ana", NOW, visit);
  const before = (await loadProgress(db, "u_a", "Ana")).rev;
  await updateProgress(db, "u_a", "Ana", NOW, visit);
  assert.equal((await loadProgress(db, "u_a", "Ana")).rev, before);
});

test("a city event claim is stored with its XP, and pays once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const at = (heistStart(7) + 20) * 1000;
  const join = (state: Parameters<typeof applyCityEvent>[0]) => {
    const r = applyCityEvent(state, "heist", 7, at);
    return {
      state: r.state,
      effects: { xp: { ladder: r.ladder, amount: r.xp } },
      result: { gained: r.xp },
    };
  };
  const first = await updateProgress(db, "u_a", "Ana", at, join);
  assert.ok(first && first !== "busy" && first.result.gained === 60);
  const again = await updateProgress(db, "u_a", "Ana", at, join);
  assert.ok(again && again !== "busy" && again.result.gained === 0);
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(state.city, { heist: 7 });
  assert.equal(state.xp.street, 60);
  // the weekly Street board got the 60 once
  assert.equal(sqlite.prepare("SELECT xp FROM weekly_xp").get()?.xp, 60);
});

test("a club night claim is stored with its XP, and pays once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  // the first Friday evening of the month: Y2K night at the Sugar Rush
  const at = Date.UTC(2026, 10, 20, 23, 30);
  const night = schedule(at).find(
    (n) => n.on && n.clubs.includes("sugar-rush"),
  );
  assert.ok(night);
  const join = (state: Parameters<typeof applyEventNight>[0]) => {
    const r = applyEventNight(state, "sugar-rush", at);
    return {
      state: r.state,
      effects: { xp: { ladder: r.ladder, amount: r.xp } },
      result: { gained: r.xp },
    };
  };
  const first = await updateProgress(db, "u_a", "Ana", at, join);
  assert.ok(first && first !== "busy" && Number(first.result.gained) > 0);
  const again = await updateProgress(db, "u_a", "Ana", at, join);
  assert.ok(again && again !== "busy" && again.result.gained === 0);
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.equal(state.events[night.id], at + night.leftMs);
  assert.equal(state.xp.fame, first.result.gained);
  assert.equal(
    sqlite.prepare("SELECT xp FROM weekly_xp").get()?.xp,
    first.result.gained,
  );
});

test("a reached challenge is stored with its XP, and pays once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const [target] = challengesFor(dayOf(NOW));
  const first = await play(db, "u_a", target.game, target.target, NOW);
  const again = await play(db, "u_a", target.game, target.target, NOW);
  assert.ok(first && first !== "busy" && again && again !== "busy");
  // the second play repeats the grade but earns neither the bonus nor a best
  assert.equal(
    Number(first.result.gained) - Number(again.result.gained),
    75 + 25,
  );
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(state.challenges, { day: dayOf(NOW), done: [target.game] });
});

test("a new account is seeded with its save's club nights and challenges", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const save = createDefaultSave("Ana");
  save.progression.events = { "y2k-night": 99 };
  save.challenges = { day: 7, done: ["bowling"] };
  sqlite
    .prepare("INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)")
    .run("u_a", serializeSave(save));
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(state.events, { "y2k-night": 99 });
  assert.deepEqual(state.challenges, { day: 7, done: ["bowling"] });
});

test("migration 0005 backfills club nights and challenges from each stored save", () => {
  const sqlite = new DatabaseSync(":memory:");
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const apply = (file: string | undefined) =>
    sqlite.exec(readFileSync(new URL(file ?? "", MIGRATIONS), "utf8"));
  for (const file of files.slice(0, 4)) apply(file);
  const save = createDefaultSave("Ana");
  save.progression.events = { "y2k-night": 99 };
  save.challenges = { day: 7, done: ["bowling"] };
  for (const [id, data] of [
    ["u_a", serializeSave(save)],
    ["u_b", "{ not json"],
    ["u_c", null],
  ] as const) {
    addUser(sqlite, id, id);
    if (data !== null)
      sqlite
        .prepare(
          "INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)",
        )
        .run(id, data);
    sqlite
      .prepare("INSERT INTO progress (user_id, updated_at) VALUES (?, 0)")
      .run(id);
  }
  for (const file of files.slice(4)) apply(file);
  const stored = (id: string) =>
    parseProgressRow(
      sqlite.prepare("SELECT * FROM progress WHERE user_id = ?").get(id),
    )?.state;
  assert.deepEqual(stored("u_a")?.events, { "y2k-night": 99 });
  assert.deepEqual(stored("u_a")?.challenges, { day: 7, done: ["bowling"] });
  for (const id of ["u_b", "u_c"]) {
    assert.deepEqual(stored(id)?.events, {});
    assert.deepEqual(stored(id)?.challenges, { day: 0, done: [] });
  }
});

test("a shift is stored with its XP and count, and a replay pays nothing", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const clean = { right: 8, tips: 12 };
  const send = (now: number) =>
    updateProgress(db, "u_a", "Ana", now, (state) => {
      const r = applyShift(state, "barista", clean, now);
      return (
        r && {
          state: r.state,
          effects: { xp: { ladder: r.ladder, amount: r.xp } },
          result: { gained: r.xp },
        }
      );
    });
  const first = await send(NOW);
  assert.ok(first && first !== "busy" && first.result.gained === 40);
  const replay = await send(NOW);
  assert.ok(replay && replay !== "busy" && replay.result.gained === 0);
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.equal(state.xp.hustle, 40);
  assert.equal(state.shiftAt, NOW);
  assert.deepEqual(state.shifts, {
    day: dayOf(NOW),
    today: 1,
    worked: { barista: 1 },
  });
  assert.equal(sqlite.prepare("SELECT xp FROM weekly_xp").get()?.xp, 40);
});

test("two shifts reported at once pay one, and the loser re-reads", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const send = () =>
    updateProgress(db, "u_a", "Ana", NOW, (state) => {
      const r = applyShift(state, "boba", { right: 8, tips: 0 }, NOW);
      return (
        r && {
          state: r.state,
          effects: { xp: { ladder: r.ladder, amount: r.xp } },
          result: { gained: r.xp },
        }
      );
    });
  const both = await Promise.all([send(), send()]);
  const gained = both.map((o) => (o && o !== "busy" ? o.result.gained : -1));
  assert.deepEqual(gained.sort(), [0, 40]);
  assert.equal((await loadProgress(db, "u_a", "Ana")).state.xp.hustle, 40);
});

test("a new account is seeded with its save's shift counts", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const save = createDefaultSave("Ana");
  save.shifts = { day: 7, today: 2, worked: { boba: 5 } };
  sqlite
    .prepare("INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)")
    .run("u_a", serializeSave(save));
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(state.shifts, { day: 7, today: 2, worked: { boba: 5 } });
  assert.equal(state.shiftAt, 0);
});

test("a lift is stored with its XP and claim, and a replay pays nothing", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const send = () =>
    updateProgress(db, "u_a", "Ana", NOW, (state) => {
      const r = applyLift(state, "boots", "mall", NOW);
      return (
        r && {
          state: r.state,
          effects: { xp: { ladder: r.ladder, amount: r.xp } },
          result: { gained: r.xp },
        }
      );
    });
  const first = await send();
  assert.ok(first && first !== "busy" && first.result.gained === 75);
  const replay = await send();
  assert.ok(replay && replay !== "busy" && replay.result.gained === 0);
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.equal(state.xp.street, 75);
  assert.deepEqual(state.lifted, ["boots"]);
  assert.equal(sqlite.prepare("SELECT xp FROM weekly_xp").get()?.xp, 75);
});

test("a new account is seeded with the items its save already lifted", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const save = createDefaultSave("Ana");
  save.crime.stolen = { boots: "mall" };
  sqlite
    .prepare("INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)")
    .run("u_a", serializeSave(save));
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(state.lifted, ["boots"]);
});

test("migration 0007 backfills lifted items from each stored save", () => {
  const sqlite = new DatabaseSync(":memory:");
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const apply = (file: string | undefined) =>
    sqlite.exec(readFileSync(new URL(file ?? "", MIGRATIONS), "utf8"));
  for (const file of files.slice(0, 6)) apply(file);
  const save = createDefaultSave("Ana");
  save.crime.stolen = { boots: "mall", platforms: "mall" };
  for (const [id, data] of [
    ["u_a", serializeSave(save)],
    ["u_b", "{ not json"],
    ["u_c", null],
  ] as const) {
    addUser(sqlite, id, id);
    if (data !== null)
      sqlite
        .prepare(
          "INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)",
        )
        .run(id, data);
    sqlite
      .prepare("INSERT INTO progress (user_id, updated_at) VALUES (?, 0)")
      .run(id);
  }
  for (const file of files.slice(6)) apply(file);
  const stored = (id: string) =>
    parseProgressRow(
      sqlite.prepare("SELECT * FROM progress WHERE user_id = ?").get(id),
    )?.state;
  assert.deepEqual([...(stored("u_a")?.lifted ?? [])].sort(), [
    "boots",
    "platforms",
  ]);
  for (const id of ["u_b", "u_c"]) assert.deepEqual(stored(id)?.lifted, []);
});

test("migration 0006 backfills shift counts from each stored save", () => {
  const sqlite = new DatabaseSync(":memory:");
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const apply = (file: string | undefined) =>
    sqlite.exec(readFileSync(new URL(file ?? "", MIGRATIONS), "utf8"));
  for (const file of files.slice(0, 5)) apply(file);
  const save = createDefaultSave("Ana");
  save.shifts = { day: 7, today: 2, worked: { boba: 5 } };
  for (const [id, data] of [
    ["u_a", serializeSave(save)],
    ["u_b", "{ not json"],
    ["u_c", null],
  ] as const) {
    addUser(sqlite, id, id);
    if (data !== null)
      sqlite
        .prepare(
          "INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)",
        )
        .run(id, data);
    sqlite
      .prepare("INSERT INTO progress (user_id, updated_at) VALUES (?, 0)")
      .run(id);
  }
  for (const file of files.slice(5)) apply(file);
  const stored = (id: string) =>
    parseProgressRow(
      sqlite.prepare("SELECT * FROM progress WHERE user_id = ?").get(id),
    )?.state;
  assert.deepEqual(stored("u_a")?.shifts, {
    day: 7,
    today: 2,
    worked: { boba: 5 },
  });
  assert.equal(stored("u_a")?.shiftAt, 0);
  for (const id of ["u_b", "u_c"])
    assert.deepEqual(stored(id)?.shifts, { day: 0, today: 0, worked: {} });
});

test("migration 0004 backfills city claims from each stored save", () => {
  const sqlite = new DatabaseSync(":memory:");
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  const apply = (file: string | undefined) =>
    sqlite.exec(readFileSync(new URL(file ?? "", MIGRATIONS), "utf8"));
  for (const file of files.slice(0, 3)) apply(file);
  const save = createDefaultSave("Ana");
  save.progression.city = { heist: 7 };
  for (const [id, data] of [
    ["u_a", serializeSave(save)],
    ["u_b", "{ not json"],
    ["u_c", null],
  ] as const) {
    addUser(sqlite, id, id);
    if (data !== null)
      sqlite
        .prepare(
          "INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, 0)",
        )
        .run(id, data);
    sqlite
      .prepare("INSERT INTO progress (user_id, updated_at) VALUES (?, 0)")
      .run(id);
  }
  for (const file of files.slice(3)) apply(file);
  const claims = (id: string) =>
    parseProgressRow(
      sqlite.prepare("SELECT * FROM progress WHERE user_id = ?").get(id),
    )?.state.city;
  assert.deepEqual(claims("u_a"), { heist: 7 });
  assert.deepEqual(claims("u_b"), {});
  assert.deepEqual(claims("u_c"), {});
});

test("old weeks are pruned on write", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const WEEK = 7 * 86_400_000;
  await play(db, "u_a", "bowling", 150, NOW - 9 * WEEK);
  await play(db, "u_a", "bowling", 150, NOW);
  const weeks = sqlite.prepare("SELECT week FROM weekly_scores").all();
  assert.equal(weeks.length, 1);
});

test("the score board ranks best first, skips bans and shows names only", async () => {
  const { sqlite, db } = database();
  for (const [id, name] of [
    ["u_a", "Ana"],
    ["u_b", "Bea"],
    ["u_c", "Cass"],
  ] as const)
    addUser(sqlite, id, name);
  await play(db, "u_a", "bowling", 150);
  await play(db, "u_b", "bowling", 190);
  await play(db, "u_c", "bowling", 170);
  sqlite
    .prepare("INSERT INTO bans (player_id, created_at) VALUES ('u_b', 0)")
    .run();
  const board = await scoreBoard(db, "bowling", "u_a", NOW);
  assert.deepEqual(board.entries, [
    { rank: 1, name: "Cass", value: 170 },
    { rank: 2, name: "Ana", value: 150 },
  ]);
  assert.equal(board.you?.value, 150);
  assert.ok(board.startsAt <= NOW && NOW < board.endsAt);
  assert.equal(JSON.stringify(board).includes("u_a"), false, "no ids leak");
  // no row yet this week
  assert.equal((await scoreBoard(db, "bowling", "u_zzz", NOW)).you, null);
  // last week's scores are not this week's board
  const later = await scoreBoard(db, "bowling", "u_a", NOW + 7 * 86_400_000);
  assert.deepEqual(later.entries, []);
});

test("lower-is-better boards rank the lowest first; ties go to who got there first", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  addUser(sqlite, "u_b", "Bea");
  await play(db, "u_a", "mini-golf", 2, NOW);
  await play(db, "u_b", "mini-golf", -1, NOW + 1000);
  const board = await scoreBoard(db, "mini-golf", "u_a", NOW + 2000);
  assert.deepEqual(
    board.entries.map((e) => e.name),
    ["Bea", "Ana"],
  );
  assert.equal(board.you?.rank, 2);
  await play(db, "u_a", "mini-golf", -1, NOW + 3000);
  const tied = await scoreBoard(db, "mini-golf", "u_a", NOW + 4000);
  assert.deepEqual(
    tied.entries.map((e) => e.name),
    ["Bea", "Ana"],
  );
  assert.equal(tied.you?.rank, 2);
});

test("the ladder board counts only XP the server paid this week", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  addUser(sqlite, "u_b", "Bea");
  await play(db, "u_a", "bowling", 185);
  await play(db, "u_b", "bowling", 100);
  const board = await ladderBoard(db, "fame", "u_b", NOW);
  assert.deepEqual(board.entries, [
    { rank: 1, name: "Ana", value: 125 },
    { rank: 2, name: "Bea", value: 70 },
  ]);
  assert.deepEqual(board.you, { rank: 2, value: 70 });
  assert.deepEqual((await ladderBoard(db, "street", "u_a", NOW)).entries, []);
});

test("a caller's rank leaves out banned players, like the list does", async () => {
  const { sqlite, db } = database();
  for (const [id, name] of [
    ["u_a", "Ana"],
    ["u_b", "Bea"],
  ] as const)
    addUser(sqlite, id, name);
  await play(db, "u_a", "bowling", 150);
  await play(db, "u_b", "bowling", 190);
  sqlite
    .prepare("INSERT INTO bans (player_id, created_at) VALUES ('u_b', 0)")
    .run();
  assert.equal((await scoreBoard(db, "bowling", "u_a", NOW)).you?.rank, 1);
  assert.equal((await ladderBoard(db, "fame", "u_a", NOW)).you?.rank, 1);
});

test("scoreBoard and ladderBoard hide blocked players in either direction and keep caller rank consistent", async () => {
  const { sqlite, db } = database();
  for (const [id, name] of [
    ["u_a", "Ana"],
    ["u_b", "Bea"],
    ["u_c", "Cam"],
    ["u_d", "Dee"],
  ] as const)
    addUser(sqlite, id, name);
  // Higher score/XP for u_b and u_c so they would rank ahead of u_a if not blocked.
  await play(db, "u_b", "bowling", 200);
  await play(db, "u_c", "bowling", 180);
  await play(db, "u_a", "bowling", 150);
  await play(db, "u_d", "bowling", 100);

  // u_a blocks u_b; u_c blocks u_a.
  sqlite
    .prepare(
      "INSERT INTO blocks (blocker_id, blocked_id, created_at) VALUES ('u_a', 'u_b', 0), ('u_c', 'u_a', 0)",
    )
    .run();

  for (const board of [
    await scoreBoard(db, "bowling", "u_a", NOW),
    await ladderBoard(db, "fame", "u_a", NOW),
  ]) {
    assert.deepEqual(
      board.entries.map((e) => e.name),
      ["Ana", "Dee"],
    );
    assert.equal(board.you?.rank, 1);
  }

  // u_d has no blocks, so u_d still sees everyone.
  assert.deepEqual(
    (await scoreBoard(db, "bowling", "u_d", NOW)).entries.map((e) => e.name),
    ["Bea", "Cam", "Ana", "Dee"],
  );
});

test("players tied on value and time still get distinct ranks, matching the list", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  addUser(sqlite, "u_b", "Bea");
  await play(db, "u_a", "bowling", 150);
  await play(db, "u_b", "bowling", 150);
  for (const viewer of ["u_a", "u_b"]) {
    for (const board of [
      await scoreBoard(db, "bowling", viewer, NOW),
      await ladderBoard(db, "fame", viewer, NOW),
    ]) {
      const listed = board.entries.find(
        (e) => e.name === (viewer === "u_a" ? "Ana" : "Bea"),
      );
      assert.equal(board.you?.rank, listed?.rank, viewer);
    }
  }
  const ranks = [
    (await scoreBoard(db, "bowling", "u_a", NOW)).you?.rank,
    (await scoreBoard(db, "bowling", "u_b", NOW)).you?.rank,
  ];
  assert.deepEqual(ranks.sort(), [1, 2]);
});

test("a first upload imports the guest's progress, once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const save = createDefaultSave("Ana");
  save.progression.xp.fame = 300;
  save.visited = ["plaza"];
  assert.notEqual(
    await persistAccountSave(db, "u_a", "Ana", save, NOW),
    "busy",
  );
  const loaded = await loadProgress(db, "u_a", "Ana");
  assert.equal(loaded.state.xp.fame, 300);
  assert.deepEqual(loaded.state.visited, ["plaza"]);
  // not board activity
  assert.equal(weeklyXp(sqlite, "u_a"), 0);
  // once a save is stored, a later upload imports nothing
  save.progression.xp.fame = 900;
  assert.notEqual(
    await persistAccountSave(db, "u_a", "Ana", save, NOW),
    "busy",
  );
  assert.equal((await loadProgress(db, "u_a", "Ana")).state.xp.fame, 300);
});

test("a first upload's stolen items can't be lifted again for XP", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const save = createDefaultSave("Ana");
  save.progression.xp.street = 75;
  save.crime.stolen = { boots: "mall" };
  await persistAccountSave(db, "u_a", "Ana", save, NOW);
  const claim = await updateProgress(db, "u_a", "Ana", NOW, (state) => {
    const r = applyLift(state, "boots", "mall", NOW);
    return (
      r && {
        state: r.state,
        effects: { xp: { ladder: r.ladder, amount: r.xp } },
        result: { gained: r.xp },
      }
    );
  });
  assert.ok(claim && claim !== "busy" && claim.result.gained === 0);
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.equal(state.xp.street, 75);
  assert.deepEqual(state.lifted, ["boots"]);
});

test("an import after an early visit keeps both and pays nothing twice", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  // the new account's first request was a visit, which created its row
  await updateProgress(db, "u_a", "Ana", NOW, (state) => {
    const r = applyVisit(state, "plaza");
    return { state: r.state, effects: {}, result: {} };
  });
  const save = createDefaultSave("Ana");
  save.progression.xp.street = 30;
  save.progression.xp.hustle = 200;
  save.visited = ["plaza"];
  await persistAccountSave(db, "u_a", "Ana", save, NOW);
  const { state } = await loadProgress(db, "u_a", "Ana");
  assert.deepEqual(state.xp, { street: 30, fame: 0, hustle: 200 });
  assert.deepEqual(state.visited, ["plaza"]);
});

test("concurrent account save uploads keep both pets' training records", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MochiFan");
  const save = createDefaultSave("MochiFan");
  const pet = {
    kind: "cat",
    name: "Mochi",
    adoptedAt: 1,
    fedAt: 1,
    training: {
      bond: 1,
      skills: { sit: 2, stay: 0, come: 0 },
      lastPractice: 3000,
      bestShow: 60,
      shows: 1,
    },
  } as const;
  const first = { ...save, pet };
  const second = {
    ...save,
    pet: {
      ...pet,
      training: {
        ...pet.training,
        skills: { sit: 0, stay: 3, come: 0 },
        bestShow: 80,
      },
    },
  };
  const [a, b] = await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW),
    persistAccountSave(db, "u", save.name, second, NOW + 1),
  ]);
  assert.ok(a !== "busy" && b !== "busy");
  const stored = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  assert.equal(typeof stored?.data, "string");
  const data = loadSave(String(stored?.data), save.name);
  assert.deepEqual(data.pet?.training.skills, { sit: 2, stay: 3, come: 0 });
  assert.equal(data.pet?.training.bestShow, 80);
  await persistAccountSave(
    db,
    "u",
    save.name,
    { ...data, coins: 4321 },
    NOW + 2,
  );
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    first,
    NOW + 3,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.coins, 4321);
  assert.equal(retry.pet?.training.bestShow, 80);
});

test("the hobby claim and its weekly XP persist together across concurrent submissions", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "harvester", "Mango Fan");
  const save = createDefaultSave("Mango Fan");
  save.farm.mastery.carrot = { harvests: 1, rare: 1 };
  const submit = () =>
    updateProgress(db, "harvester", "Mango Fan", NOW, (state) => {
      const paid = applyHobbyMilestones(state, save);
      return {
        state: paid.state,
        effects: { hobbyXp: paid.xp },
        result: { gained: paid.xp.hustle ?? 0 },
      };
    });
  await Promise.all([submit(), submit()]);
  const { state } = await loadProgress(db, "harvester", "Mango Fan");
  assert.equal(state.xp.hustle, 70);
  assert.deepEqual(state.hobbies, ["farm:carrot:1", "farm:carrot:rare"]);
  const board = await ladderBoard(db, "hustle", "harvester", NOW);
  assert.equal(board.you?.value, 70);
  sqlite.close();
});

test("a crop milestone save persists the journal and server-owned claim together", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "harvester", "Mango Fan");
  const save = createDefaultSave("Mango Fan");
  save.garden.mastery.herb = { harvests: 1, rare: 0 };
  const paid = await persistAccountSave(
    db,
    "harvester",
    "Mango Fan",
    save,
    NOW,
  );
  assert.ok(paid !== "busy");
  assert.equal(paid.progression.xp.hustle, 20);
  assert.deepEqual(paid.progression.hobbies, ["garden:herb:1"]);
  const stored = sqlite
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .get("harvester");
  assert.equal(stored?.data, serializeSave(paid));
  const again = await persistAccountSave(
    db,
    "harvester",
    "Mango Fan",
    save,
    NOW + 1000,
  );
  assert.ok(again !== "busy");
  assert.equal(again.progression.xp.hustle, 20);
  sqlite.close();
});

test("concurrent hobby saves preserve both crops and their paid claims", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "harvester", "Mango Fan");
  const first = createDefaultSave("Mango Fan");
  first.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const second = createDefaultSave("Mango Fan");
  second.garden.mastery.herb = { harvests: 1, rare: 1 };
  await Promise.all([
    persistAccountSave(db, "harvester", "Mango Fan", first, NOW),
    persistAccountSave(db, "harvester", "Mango Fan", second, NOW),
  ]);
  const stored = sqlite
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .get("harvester");
  assert.ok(typeof stored?.data === "string");
  const merged = loadSave(stored.data, "Mango Fan");
  assert.deepEqual(merged.farm.mastery.carrot, { harvests: 1, rare: 0 });
  assert.deepEqual(merged.garden.mastery.herb, { harvests: 1, rare: 1 });
  assert.equal(merged.progression.xp.hustle, 90);

  await persistAccountSave(
    db,
    "harvester",
    "Mango Fan",
    { ...merged, coins: 4321 },
    NOW + 2,
  );
  const retry = await persistAccountSave(
    db,
    "harvester",
    "Mango Fan",
    first,
    NOW + 3,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.coins, 4321);
  assert.equal(retry.progression.xp.hustle, 90);
  sqlite.close();
});

test("a rank coin milestone survives a failed upload and journal-only retries exactly once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "harvester", "Mango Fan");
  const before = createDefaultSave("Mango Fan");
  before.progression.xp.hustle = 230;
  const account = await persistAccountSave(
    db,
    "harvester",
    before.name,
    before,
    NOW,
  );
  assert.ok(account !== "busy");
  const pending = payHobbyMilestones({
    ...account,
    farm: { ...account.farm, mastery: { carrot: { harvests: 1, rare: 0 } } },
  });
  assert.equal(pending.coins, account.coins);
  assert.equal(pending.progression.xp.hustle, 230);
  const failed: Db = {
    ...db,
    batch: async () => {
      throw new Error("upload failed");
    },
  };
  await assert.rejects(
    persistAccountSave(failed, "harvester", before.name, pending, NOW + 1),
    /upload failed/,
  );
  const paid = await persistAccountSave(
    db,
    "harvester",
    before.name,
    pending,
    NOW + 2,
    true,
  );
  assert.ok(paid !== "busy");
  assert.equal(paid.progression.xp.hustle, 250);
  assert.equal(paid.coins, before.coins + 100);
  assert.equal(paid.hobbyCoins, 100);
  const again = await persistAccountSave(
    db,
    "harvester",
    before.name,
    pending,
    NOW + 3,
  );
  assert.ok(again !== "busy");
  assert.equal(again.coins, paid.coins);
  assert.equal(again.hobbyCoins, paid.hobbyCoins);
  assert.equal(again.progression.xp.hustle, paid.progression.xp.hustle);
  sqlite.close();
});

test("concurrent account crop claims combine to cross a rank threshold exactly once", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "harvester", "Mango Fan");
  const before = createDefaultSave("Mango Fan");
  before.progression.xp.hustle = 210;
  const account = await persistAccountSave(
    db,
    "harvester",
    before.name,
    before,
    NOW,
  );
  assert.ok(account !== "busy");
  const farm = {
    ...account,
    farm: { ...account.farm, mastery: { carrot: { harvests: 1, rare: 0 } } },
  };
  const garden = {
    ...account,
    garden: { ...account.garden, mastery: { herb: { harvests: 1, rare: 0 } } },
  };
  const uploaded = await Promise.all([
    persistAccountSave(db, "harvester", before.name, farm, NOW + 1),
    persistAccountSave(db, "harvester", before.name, garden, NOW + 1),
  ]);
  assert.ok(uploaded.every((save) => save !== "busy"));
  const row = sqlite
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .get("harvester");
  const stored = loadSave(String(row?.data), before.name);
  assert.equal(stored.progression.xp.hustle, 250);
  assert.equal(stored.coins, before.coins + 100);
  assert.equal(stored.hobbyCoins, 100);
  assert.equal(stored.progression.hobbies.length, 2);
  sqlite.close();
});

test("first upload does not repay a guest rank bonus but settles pending account milestones", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "guest", "Mango Fan");
  const before = createDefaultSave("Mango Fan");
  before.progression.xp.hustle = 230;
  before.farm.mastery.carrot = { harvests: 1, rare: 0 };
  const guest = payHobbyMilestones(before);
  assert.equal(guest.coins, before.coins + 100);
  const saved = await persistAccountSave(db, "guest", before.name, guest, NOW);
  assert.ok(saved !== "busy");
  assert.equal(saved.coins, guest.coins);
  assert.equal(saved.hobbyCoins, 0);
  addUser(sqlite, "pending", "Mango Bloom");
  const pending = { ...before, name: "Mango Bloom", hobbyCoins: 0 };
  const paid = await persistAccountSave(
    db,
    "pending",
    pending.name,
    pending,
    NOW,
  );
  assert.ok(paid !== "busy");
  assert.equal(paid.progression.xp.hustle, 250);
  assert.equal(paid.coins, before.coins + 100);
  assert.equal(paid.hobbyCoins, 100);
  sqlite.close();
});

test("concurrent fishing account uploads preserve all discovered species and personal bests", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  const first = {
    ...save,
    fishJournal: { marina: { Sardine: 0.3 }, farm: { Minnow: 0.1 } },
  };
  const second = {
    ...save,
    fishJournal: { marina: { Sardine: 0.2, Mackerel: 1.5 } },
  };
  const [a, b] = await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW),
    persistAccountSave(db, "u", save.name, second, NOW + 1),
  ]);
  assert.notEqual(a, "busy");
  assert.notEqual(b, "busy");
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  assert.equal(typeof row?.data, "string");
  const merged = loadSave(String(row?.data), save.name);
  assert.deepEqual(merged.fishJournal, {
    marina: { Sardine: 0.3, Mackerel: 1.5 },
    farm: { Minnow: 0.1 },
  });
});

test("a permanently contested fishing save returns busy without replacing a saved journal", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  const first = { ...save, fishJournal: { marina: { Sardine: 0.3 } } };
  await persistAccountSave(db, "u", save.name, first, NOW);
  const losing: Db = {
    ...db,
    batch: async () => [{ meta: { changes: 0 }, results: [] }],
  };
  assert.equal(
    await persistAccountSave(losing, "u", save.name, save, NOW + 1),
    "busy",
  );
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  assert.deepEqual(
    loadSave(String(row?.data), save.name).fishJournal,
    first.fishJournal,
  );
});

test("a journal-only retry preserves the newer ordinary cloud save", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  const latest = {
    ...save,
    coins: 4321,
    fishJournal: { marina: { Sardine: 0.3 } },
  };
  await persistAccountSave(db, "u", save.name, latest, NOW);
  const stale = { ...save, coins: 10, fishJournal: { farm: { Minnow: 0.1 } } };
  const merged = await persistAccountSave(
    db,
    "u",
    save.name,
    stale,
    NOW + 1,
    true,
  );
  assert.notEqual(merged, "busy");
  if (merged === "busy") return;
  assert.equal(merged.coins, 4321);
  assert.deepEqual(merged.fishJournal, {
    marina: { Sardine: 0.3 },
    farm: { Minnow: 0.1 },
  });
});

test("concurrent fishing and crop account saves preserve both hobby journals", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const crop = createDefaultSave("MangoFan");
  crop.farm.mastery.carrot = { harvests: 1, rare: 1 };
  crop.strainCollection = ["mango-mosaic"];
  const fish = {
    ...createDefaultSave("MangoFan"),
    fishJournal: { marina: { Sardine: 0.3 } },
  };
  fish.strainCollection = ["velvet-orbit"];
  await Promise.all([
    persistAccountSave(db, "u", crop.name, crop, NOW),
    persistAccountSave(db, "u", crop.name, fish, NOW + 1),
  ]);
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  const merged = loadSave(String(row?.data), crop.name);
  assert.deepEqual(merged.farm.mastery.carrot, { harvests: 1, rare: 1 });
  assert.equal(merged.fishJournal.marina?.Sardine, 0.3);
  assert.equal(merged.progression.xp.hustle, 70);
  assert.deepEqual(merged.strainCollection, ["mango-mosaic", "velvet-orbit"]);
});

test("a show journal and its score receipt commit together even when retried concurrently", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "player", "Player");
  const save = createDefaultSave("Player");
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  save.pet = pet;
  await persistAccountSave(db, "player", save.name, save, NOW);
  let show = beginPetShow(pet.training, 42, "show-a");
  for (const cue of show.cues) show = answerShowCue(show, cue);
  const completed = {
    ...save,
    pet: { ...pet, training: recordPetShow(pet.training, show) },
  };
  const results = await Promise.all([
    persistAccountSave(db, "player", save.name, completed, NOW + 1, true),
    persistAccountSave(db, "player", save.name, completed, NOW + 2, true),
  ]);
  assert.ok(results.every((result) => result !== "busy"));
  const paid = (await loadProgress(db, "player", save.name)).state.xp.fame;
  assert.ok(paid > 0);
  assert.equal(weeklyXp(sqlite, "player"), paid);
  const row = sqlite
    .prepare("SELECT COUNT(*) AS count FROM progress_score_receipts")
    .get();
  assert.equal(row?.count, 1);
  const retry = await persistAccountSave(
    db,
    "player",
    save.name,
    completed,
    NOW + 3,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.pet?.training.shows, 1);
  assert.equal(retry.pet?.training.showHistory?.[0]?.confirmed, true);
  assert.ok(retry.coins > save.coins);
  assert.equal(retry.hobbyCoins, retry.coins - save.coins);
  assert.deepEqual(parseSave(serializeSave(retry), save.name), retry);
  assert.equal(retry.progression.xp.fame, paid);
});

test("concurrent cooking account uploads preserve distinct recipe records", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  const first = {
    ...save,
    cooking: cleanCooking({
      records: { practice: { completed: 2, best: 100 } },
    }),
  };
  const second = {
    ...save,
    cooking: cleanCooking({
      records: { "tomato-salad": { completed: 1, best: 75 } },
    }),
  };
  const [a, b] = await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW),
    persistAccountSave(db, "u", save.name, second, NOW + 1),
  ]);
  assert.notEqual(a, "busy");
  assert.notEqual(b, "busy");
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  const merged = loadSave(String(row?.data), save.name);
  assert.deepEqual(merged.cooking.records, {
    practice: { completed: 2, best: 100 },
    "tomato-salad": { completed: 1, best: 75 },
  });
  await persistAccountSave(
    db,
    "u",
    save.name,
    { ...merged, coins: 4321 },
    NOW + 2,
  );
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    first,
    NOW + 3,
    true,
  );
  assert.notEqual(retry, "busy");
  if (retry !== "busy") assert.equal(retry.coins, 4321);
});

test("cooking receipt retries consume ingredients, and a stale normal upload cannot restore them", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  save.farm.groceries.tomato = 4;
  save.garden.produce.herb = 2;
  await persistAccountSave(db, "u", save.name, save, NOW);
  const cook = (id: string) => {
    let run = beginRecipe(save.cooking, "tomato-salad", id);
    for (const step of RECIPES["tomato-salad"].steps)
      run = answerRecipe(run, step);
    return finishRecipe(save, run);
  };
  const first = cook("first");
  const second = cook("second");
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    first,
    NOW + 1,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.farm.groceries.tomato, 2);
  const merged = await persistAccountSave(db, "u", save.name, second, NOW + 2);
  assert.ok(merged !== "busy");
  assert.equal(merged.farm.groceries.tomato, 0);
  assert.equal(merged.garden.produce.herb, 0);
  assert.equal(merged.cooking.records["tomato-salad"]?.completed, 2);
  const stale = await persistAccountSave(db, "u", save.name, save, NOW + 3);
  assert.ok(stale !== "busy");
  assert.equal(stale.farm.groceries.tomato, 0);
  assert.equal(stale.cooking.records["tomato-salad"]?.completed, 2);
});

test("only accepted cooking receipts pay account XP, and concurrent free practice pays once", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  save.farm.groceries.tomato = 2;
  save.garden.produce.herb = 1;
  await persistAccountSave(db, "u", save.name, save, NOW);
  function cook(recipe: "tomato-salad" | "practice", id: string) {
    let run = beginRecipe(save.cooking, recipe, id);
    for (const step of RECIPES[recipe].steps)
      run = answerRecipe(
        run,
        id === "a" ? (step === "plate" ? "wash" : "plate") : step,
      );
    return finishRecipe(save, run);
  }
  const accepted = await persistAccountSave(
    db,
    "u",
    save.name,
    cook("tomato-salad", "a"),
    NOW + 1,
  );
  assert.ok(accepted !== "busy");
  const rejected = await persistAccountSave(
    db,
    "u",
    save.name,
    cook("tomato-salad", "b"),
    NOW + 2,
  );
  assert.ok(rejected !== "busy");
  assert.equal(rejected.cooking.records["tomato-salad"]?.completed, 1);
  assert.equal(rejected.progression.xp.hustle, accepted.progression.xp.hustle);
  assert.equal(rejected.coins, accepted.coins);
  assert.equal(rejected.bests["home-cooking"], 0);
  assert.equal(rejected.hobbyCoins, accepted.hobbyCoins);
  assert.deepEqual(parseSave(serializeSave(accepted), save.name), accepted);
  const a = await persistAccountSave(
    db,
    "u",
    save.name,
    cook("practice", "free-a"),
    NOW + 3,
    true,
  );
  assert.ok(a !== "busy");
  const b = await persistAccountSave(
    db,
    "u",
    save.name,
    cook("practice", "free-b"),
    NOW + 4,
    true,
  );
  assert.ok(b !== "busy");
  assert.equal(b.cooking.records.practice?.completed, 2);
  assert.equal(b.progression.xp.hustle, a.progression.xp.hustle);
});

test("concurrent crafting account uploads preserve distinct craft records", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  const first = {
    ...save,
    crafts: cleanCrafts({
      records: { "paper-star": { crafted: 2, owned: 2, best: 100 } },
    }),
  };
  const second = {
    ...save,
    crafts: cleanCrafts({
      records: { "woven-basket": { crafted: 1, owned: 1, best: 75 } },
    }),
  };
  const [a, b] = await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW),
    persistAccountSave(db, "u", save.name, second, NOW + 1),
  ]);
  assert.notEqual(a, "busy");
  assert.notEqual(b, "busy");
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  assert.deepEqual(loadSave(String(row?.data), save.name).crafts.records, {
    "paper-star": { crafted: 2, owned: 2, best: 100 },
    "woven-basket": { crafted: 1, owned: 1, best: 75 },
  });
});

test("a craft record retry preserves newer account balances", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  await persistAccountSave(db, "u", save.name, { ...save, coins: 4321 }, NOW);
  const stale = {
    ...save,
    coins: 10,
    crafts: cleanCrafts({
      records: {
        "paper-star": { crafted: 1, owned: 1, best: 75 },
      },
    }),
  };
  const merged = await persistAccountSave(
    db,
    "u",
    save.name,
    stale,
    NOW + 1,
    true,
  );
  assert.notEqual(merged, "busy");
  if (merged === "busy") return;
  assert.equal(merged.coins, 4321);
  assert.equal(merged.crafts.records["paper-star"]?.owned, 1);
});

test("craft-only retries consume materials and ordinary stale uploads preserve both independent crafts", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  save.farm.groceries.wheat = 4;
  await persistAccountSave(db, "u", save.name, save, NOW);
  const craft = (id: string) => {
    const run = beginCraft(save, "straw-charm", null, 100, id);
    assert.ok(run);
    return finishCraft(save, run, 3100);
  };
  const first = craft("first");
  const second = craft("second");
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    first,
    NOW + 1,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.farm.groceries.wheat, 2);
  assert.equal(retry.crafts.records["straw-charm"]?.owned, 1);
  const merged = await persistAccountSave(db, "u", save.name, second, NOW + 2);
  assert.ok(merged !== "busy");
  assert.equal(merged.farm.groceries.wheat, 0);
  assert.equal(merged.crafts.records["straw-charm"]?.owned, 2);
  const stale = await persistAccountSave(db, "u", save.name, save, NOW + 3);
  assert.ok(stale !== "busy");
  assert.equal(stale.farm.groceries.wheat, 0);
  assert.equal(stale.crafts.records["straw-charm"]?.owned, 2);
});

test("a rejected duplicate-material craft pays no XP, and a later independent harvest remains", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  save.farm.groceries.wheat = 2;
  await persistAccountSave(db, "u", save.name, save, NOW);
  const make = (starting: typeof save, id: string) => {
    const run = beginCraft(starting, "straw-charm", null, 100, id);
    assert.ok(run);
    return finishCraft(starting, run, 3100);
  };
  const first = await persistAccountSave(
    db,
    "u",
    save.name,
    make(save, "accepted"),
    NOW + 1,
  );
  assert.ok(first !== "busy");
  const rejected = await persistAccountSave(
    db,
    "u",
    save.name,
    make(save, "rejected"),
    NOW + 2,
  );
  assert.ok(rejected !== "busy");
  assert.equal(rejected.crafts.records["straw-charm"]?.owned, 1);
  assert.equal(rejected.progression.xp.hustle, first.progression.xp.hustle);
  const freshProduce = {
    ...save,
    farm: { ...save.farm, groceries: { ...save.farm.groceries, wheat: 12 } },
  };
  const merged = await persistAccountSave(
    db,
    "u",
    save.name,
    make(freshProduce, "later"),
    NOW + 3,
  );
  assert.ok(merged !== "busy");
  assert.equal(merged.crafts.records["straw-charm"]?.owned, 2);
  assert.equal(merged.farm.groceries.wheat, 8);
  assert.ok(merged.progression.xp.hustle > first.progression.xp.hustle);
});

test("a competing straw craft cannot discard an independently harvested and cooked salad", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  save.farm.groceries.wheat = 2;
  await persistAccountSave(db, "u", save.name, save, NOW);
  const a = beginCraft(save, "straw-charm", null, 100, "a");
  const b = beginCraft(save, "straw-charm", null, 100, "b");
  assert.ok(a && b);
  const accepted = await persistAccountSave(
    db,
    "u",
    save.name,
    finishCraft(save, a, 3100),
    NOW + 1,
  );
  assert.ok(accepted !== "busy");
  const branch = finishCraft(save, b, 3100);
  branch.farm.groceries.tomato = 2;
  branch.garden.produce.herb = 1;
  let run = beginRecipe(branch.cooking, "tomato-salad", "salad");
  for (const step of RECIPES["tomato-salad"].steps)
    run = answerRecipe(run, step);
  const merged = await persistAccountSave(
    db,
    "u",
    save.name,
    finishRecipe(branch, run),
    NOW + 2,
  );
  assert.ok(merged !== "busy");
  assert.equal(merged.crafts.records["straw-charm"]?.owned, 1);
  assert.equal(merged.cooking.records["tomato-salad"]?.completed, 1);
  assert.equal(merged.farm.groceries.wheat, 0);
  assert.equal(merged.farm.groceries.tomato, 0);
  assert.equal(merged.garden.produce.herb, 0);
  assert.ok(merged.progression.xp.hustle > accepted.progression.xp.hustle);
  assert.ok(merged.coins > accepted.coins);
  assert.equal(merged.cooking.history?.[0]?.confirmed, true);
  assert.deepEqual(parseSave(serializeSave(merged), save.name), merged);
});

test("the server accepts an old unacknowledged craft ID after the recent history rolls forward", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  save.farm.groceries.wheat = 2;
  await persistAccountSave(db, "u", save.name, save, NOW);
  const stale = beginCraft(save, "straw-charm", null, 100, "offline-charm");
  assert.ok(stale);
  let recent = save;
  for (let i = 0; i < 129; i++) {
    const run = beginCraft(recent, "paper-star", null, 100, `star-${i}`);
    assert.ok(run);
    const next = await persistAccountSave(
      db,
      "u",
      save.name,
      finishCraft(recent, run, 3100),
      NOW + i + 1,
    );
    assert.ok(next !== "busy");
    recent = next;
  }
  const recovered = await persistAccountSave(
    db,
    "u",
    save.name,
    finishCraft(save, stale, 3100),
    NOW + 200,
    true,
  );
  assert.ok(recovered !== "busy");
  assert.equal(recovered.crafts.records["straw-charm"]?.owned, 1);
  assert.equal(recovered.crafts.records["paper-star"]?.owned, 129);
  assert.equal(recovered.farm.groceries.wheat, 0);
  assert.equal(recovered.crafts.history?.at(-1)?.confirmed, true);
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    finishCraft(save, stale, 3100),
    NOW + 201,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.crafts.records["straw-charm"]?.owned, 1);
  assert.equal(retry.hobbyCoins, recovered.hobbyCoins);
  const staleUpload = await persistAccountSave(
    db,
    "u",
    save.name,
    finishCraft(save, stale, 3100),
    NOW + 202,
  );
  assert.ok(staleUpload !== "busy");
  assert.equal(staleUpload.crafts.records["paper-star"]?.owned, 129);
  assert.equal(staleUpload.farm.groceries.wheat, 0);
  assert.equal(staleUpload.hobbyCoins, recovered.hobbyCoins);
});

test("concurrent city finds earn their permanent reward once and retain ordinary cloud data", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  await persistAccountSave(db, "u", save.name, { ...save, coins: 4321 }, NOW);
  const first = { ...save, finds: ["downtown-1"] };
  const second = { ...save, finds: ["uptown-1"] };
  const result = await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW + 1, true),
    persistAccountSave(db, "u", save.name, second, NOW + 2, true),
  ]);
  assert.ok(result.every((r) => r !== "busy"));
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  const stored = loadSave(String(row?.data), save.name);
  assert.deepEqual(new Set(stored.finds), new Set(["downtown-1", "uptown-1"]));
  assert.equal(stored.coins, 4321);
  assert.equal(stored.progression.xp.hustle, 20);
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    first,
    NOW + 3,
    true,
  );
  assert.notEqual(retry, "busy");
  if (retry !== "busy") assert.equal(retry.progression.xp.hustle, 20);
});

test("museum donations and finds award each ladder once with concurrent saves", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const save = createDefaultSave("MangoFan");
  const first = {
    ...save,
    finds: ["downtown-1"],
    donations: ["city:downtown-1", "city:uptown-1"],
  };
  const second = {
    ...save,
    finds: ["beachside-1"],
    donations: ["city:beachside-1"],
  };
  await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW),
    persistAccountSave(db, "u", save.name, second, NOW + 1),
  ]);
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  const stored = loadSave(String(row?.data), save.name);
  assert.equal(stored.progression.xp.hustle, 20);
  assert.equal(stored.progression.xp.fame, 40);
  assert.deepEqual(
    new Set(stored.donations),
    new Set(["city:downtown-1", "city:beachside-1"]),
  );
  const board = await ladderBoard(db, "fame", "u", NOW);
  assert.equal(board.you?.value, 40);
  const retry = await persistAccountSave(
    db,
    "u",
    save.name,
    first,
    NOW + 2,
    true,
  );
  assert.notEqual(retry, "busy");
  if (retry !== "busy") assert.equal(retry.progression.xp.fame, 40);
});

test("concurrent rare catch and harvest certificate donations keep both journals", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const fish = createDefaultSave("MangoFan");
  fish.fishJournal = { marina: { "Sunset marlin": 15 } };
  const crop = createDefaultSave("MangoFan");
  crop.farm.mastery.carrot = { harvests: 1, rare: 1 };
  await Promise.all([
    persistAccountSave(
      db,
      "u",
      fish.name,
      { ...fish, donations: ["fish:marina:Sunset marlin"] },
      NOW,
    ),
    persistAccountSave(
      db,
      "u",
      crop.name,
      { ...crop, donations: ["harvest:farm:carrot"] },
      NOW + 1,
    ),
  ]);
  const row = await db
    .prepare("SELECT data FROM saves WHERE user_id = ?")
    .bind("u")
    .first();
  const merged = loadSave(String(row?.data), fish.name);
  assert.equal(merged.fishJournal.marina?.["Sunset marlin"], 15);
  assert.equal(merged.farm.mastery.carrot?.rare, 1);
  assert.equal(merged.progression.xp.fame, 40);
  assert.equal(merged.progression.xp.hustle, 70);
  assert.deepEqual(
    new Set(merged.donations),
    new Set(["fish:marina:Sunset marlin", "harvest:farm:carrot"]),
  );
});

test("first account save imports guest prizes and settles only pending account completions", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const base = createDefaultSave("MangoFan");
  const pet = adopt("cat", "Mochi", 1);
  assert.ok(pet);
  base.pet = pet;
  let guestShow = beginPetShow(pet.training, 1, "guest-show");
  for (const cue of guestShow.cues) guestShow = answerShowCue(guestShow, cue);
  const guestPet = { ...pet, training: recordPetShow(pet.training, guestShow) };
  const prize = scorePrize(base, "pet-show", guestShow.score, NOW);
  assert.ok(prize);
  const guest = applyPrize({ ...base, pet: guestPet }, "pet-show", prize);
  let pendingShow = beginPetShow(guestPet.training, 2, "account-show");
  for (const cue of pendingShow.cues)
    pendingShow = answerShowCue(pendingShow, cue);
  const pending = {
    ...guest,
    hobbyCoins: 0,
    pet: {
      ...guestPet,
      training: recordPetShow(guestPet.training, {
        ...pendingShow,
        accountPending: true,
      }),
    },
  };
  const saved = await persistAccountSave(db, "u", base.name, pending, NOW + 1);
  assert.ok(saved !== "busy");
  assert.ok(saved.progression.xp.fame > guest.progression.xp.fame);
  assert.ok(saved.coins > guest.coins);
  assert.equal(saved.pet?.training.shows, 2);
  const retry = await persistAccountSave(db, "u", base.name, pending, NOW + 2);
  assert.ok(retry !== "busy");
  assert.equal(retry.progression.xp.fame, saved.progression.xp.fame);
  assert.equal(retry.coins, saved.coins);
});

test("concurrent first uploads preserve each distinct earned crop milestone", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_first", "Mango Fan");
  const first = createDefaultSave("Mango Fan");
  first.farm.mastery.carrot = { harvests: 1, rare: 0 };
  first.progression.hobbies = ["farm:carrot:1"];
  first.progression.xp.hustle = 20;
  const second = createDefaultSave(first.name);
  second.farm.mastery.tomato = { harvests: 1, rare: 0 };
  second.progression.hobbies = ["farm:tomato:1"];
  second.progression.xp.hustle = 20;
  const results = await Promise.all(
    [first, second].map((save) =>
      persistAccountSave(db, "u_first", save.name, save, NOW),
    ),
  );
  assert.ok(results.every((result) => result !== "busy"));
  const { state } = await loadProgress(db, "u_first", first.name);
  assert.equal(state.xp.hustle, 40);
  assert.deepEqual(
    new Set(state.hobbies),
    new Set(["farm:carrot:1", "farm:tomato:1"]),
  );
});

test("museum and find milestones settle rank coins across both ladders once", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "MangoFan");
  const base = createDefaultSave("MangoFan");
  base.progression.xp.hustle = 235;
  base.progression.xp.fame = 245;
  const seeded = await persistAccountSave(db, "u", base.name, base, NOW);
  assert.ok(seeded !== "busy");
  const first = {
    ...seeded,
    finds: ["downtown-1"],
    donations: ["city:downtown-1"],
  };
  const second = {
    ...seeded,
    finds: ["beachside-1"],
    donations: ["city:beachside-1"],
  };
  await Promise.all([
    persistAccountSave(db, "u", base.name, first, NOW + 1, true),
    persistAccountSave(db, "u", base.name, second, NOW + 2, true),
  ]);
  const retry = await persistAccountSave(
    db,
    "u",
    base.name,
    first,
    NOW + 3,
    true,
  );
  assert.ok(retry !== "busy");
  assert.equal(retry.progression.xp.hustle, 255);
  assert.equal(retry.progression.xp.fame, 285);
  assert.equal(retry.coins, base.coins + 200);
  assert.equal(retry.hobbyCoins, 200);
  sqlite.close();
});

test("hobby migrations preserve existing progress, cloud saves and weekly boards", () => {
  const sqlite = new DatabaseSync(":memory:");
  try {
    const files = readdirSync(MIGRATIONS)
      .filter((name) => name.endsWith(".sql"))
      .sort();
    const apply = (file: string) =>
      sqlite.exec(readFileSync(new URL(file, MIGRATIONS), "utf8"));
    for (const file of files.filter((name) => name < "0008")) apply(file);
    addUser(sqlite, "u_a", "Ana");
    addUser(sqlite, "u_b", "Ben");
    const save = createDefaultSave("Ana");
    save.progression.xp = { street: 123, fame: 456, hustle: 789 };
    sqlite
      .prepare("INSERT INTO saves (user_id, data, updated_at) VALUES (?, ?, ?)")
      .run("u_a", serializeSave(save), NOW);
    sqlite.exec(`
      INSERT INTO progress (
        user_id, street_xp, fame_xp, hustle_xp, title, visited, bests,
        day, day_xp, rev, updated_at, city, events, challenges,
        shifts, shift_at, lifted
      ) VALUES (
        'u_a', 123, 456, 789, 'fame:1', '["plaza"]', '{"bowling":123}',
        7, 400, 12, 1234, '{"heist":8}', '{"y2k-night":99}',
        '{"day":7,"done":["bowling"]}', '{"day":7,"today":1,"worked":{"barista":1}}',
        1000, '[]'
      );
      INSERT INTO weekly_scores (week, game, user_id, score, at)
        VALUES (1, 'bowling', 'u_a', 123, 1000);
      INSERT INTO weekly_xp (week, ladder, user_id, xp, at)
        VALUES (1, 'hustle', 'u_a', 40, 1000);
    `);
    const progress = () =>
      sqlite.prepare("SELECT * FROM progress WHERE user_id = 'u_a'").get();
    const before = progress();
    assert.ok(before);
    const state = parseProgressRow(before);
    assert.ok(state);
    const storedSave = sqlite.prepare("SELECT * FROM saves").all();
    const scores = sqlite.prepare("SELECT * FROM weekly_scores").all();
    const xp = sqlite.prepare("SELECT * FROM weekly_xp").all();
    for (const file of files.filter((name) => name >= "0008" && name < "0010"))
      apply(file);

    const upgraded = progress();
    assert.ok(upgraded);
    assert.deepEqual({ ...upgraded }, { ...before, hobbies: "[]" });
    assert.deepEqual(parseProgressRow(upgraded), state);
    assert.deepEqual(sqlite.prepare("SELECT * FROM saves").all(), storedSave);
    assert.deepEqual(
      sqlite.prepare("SELECT * FROM weekly_scores").all(),
      scores,
    );
    assert.deepEqual(sqlite.prepare("SELECT * FROM weekly_xp").all(), xp);
    assert.deepEqual(
      sqlite.prepare("SELECT * FROM progress_score_receipts").all(),
      [],
    );

    const receipt = sqlite.prepare(
      "INSERT INTO progress_score_receipts (user_id, operation_id) VALUES (?, ?)",
    );
    receipt.run("u_a", "crafting:receipt");
    assert.throws(
      () => receipt.run("u_a", "crafting:receipt"),
      /UNIQUE constraint/,
    );
    receipt.run("u_b", "crafting:receipt");
    // Keep the migrated schema's account scoping and deletion behavior.
    sqlite.prepare("DELETE FROM users WHERE id = ?").run("u_a");
    assert.deepEqual(
      sqlite
        .prepare("SELECT user_id FROM progress_score_receipts")
        .all()
        .map((row) => row.user_id),
      ["u_b"],
    );
  } finally {
    sqlite.close();
  }
});

test("concurrent account uploads and hobby retries preserve strain discoveries", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "Collector");
  const save = createDefaultSave("Collector");
  const first = createDefaultSave("Collector");
  first.strainCollection = ["mango-mosaic"];
  const second = createDefaultSave("Collector");
  second.strainCollection = ["velvet-orbit"];
  const [a, b] = await Promise.all([
    persistAccountSave(db, "u", save.name, first, NOW),
    persistAccountSave(db, "u", save.name, second, NOW + 1),
  ]);
  assert.notEqual(a, "busy");
  assert.notEqual(b, "busy");
  const later = createDefaultSave("Collector");
  later.coins = 10;
  later.strainCollection = ["sunlit-prism"];
  const merged = await persistAccountSave(
    db,
    "u",
    save.name,
    later,
    NOW + 2,
    true,
  );
  assert.notEqual(merged, "busy");
  if (merged === "busy") return;
  assert.equal(merged.coins, save.coins);
  assert.deepEqual(merged.strainCollection, [
    "mango-mosaic",
    "sunlit-prism",
    "velvet-orbit",
  ]);
});

test("updateProgress and persistAccountSaveWithRev report committed progress revisions", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_rev", "RevTest");
  const initial = await loadProgress(db, "u_rev", "RevTest");
  assert.equal(initial.rev, 0);

  // First visit commits and bumps revision from 0 -> 1.
  const first = await updateProgress(db, "u_rev", "RevTest", NOW, (state) => {
    const r = applyVisit(state, "plaza");
    return { state: r.state, effects: {}, result: { gained: r.xp } };
  });
  assert.ok(first && first !== "busy");
  assert.equal(first.rev, 1);

  // Repeating the same visit is a no-op: revision stays 1.
  const repeat = await updateProgress(db, "u_rev", "RevTest", NOW, (state) => {
    const r = applyVisit(state, "plaza");
    return { state: r.state, effects: {}, result: { gained: r.xp } };
  });
  assert.ok(repeat && repeat !== "busy");
  assert.equal(repeat.rev, 1);

  // Save PUT advances the shared save/progress CAS to revision 2.
  const saved = await persistAccountSaveWithRev(
    db,
    "u_rev",
    "RevTest",
    createDefaultSave("RevTest"),
    NOW,
  );
  assert.notEqual(saved, "busy");
  if (saved === "busy") return;
  assert.equal(saved.rev, 2);
  assert.equal(saved.save.progression.xp.street, first.state.xp.street);
});

test("client photo sets merge across concurrent saves without granting server Fame", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u", "Mango");
  const save = createDefaultSave("Mango");
  await persistAccountSave(db, "u", save.name, save, NOW);
  await Promise.all([
    persistAccountSave(
      db,
      "u",
      save.name,
      {
        ...save,
        photoAssignments: ["marina-sunrise", "beachside-sunset"],
      },
      NOW + 1,
    ),
    persistAccountSave(
      db,
      "u",
      save.name,
      {
        ...save,
        photoAssignments: ["aquarium-blue", "fairground-over-water"],
      },
      NOW + 2,
      true,
    ),
  ]);
  const retry = await persistAccountSave(db, "u", save.name, save, NOW + 3);
  assert.ok(retry !== "busy");
  assert.equal(retry.photoAssignments?.length, 4);
  assert.equal(retry.progression.xp.fame, 0);
  const board = await ladderBoard(db, "fame", "u", NOW + 3);
  assert.equal(board.you?.value ?? 0, 0);
});

test("concurrent car meet uploads retain the newest slot and attendance", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_meet", "Meet");
  const save = createDefaultSave("Meet");
  await persistAccountSave(
    db,
    "u_meet",
    save.name,
    { ...save, carMeets: { slot: 20, attended: 5 } },
    NOW,
  );
  const retry = await persistAccountSave(
    db,
    "u_meet",
    save.name,
    { ...save, carMeets: { slot: 19, attended: 4 } },
    NOW + 1,
    true,
  );
  assert.ok(retry !== "busy");
  assert.deepEqual(retry.carMeets, { slot: 20, attended: 5 });
});

test("a hobbies-only upload without a stored save is refused as busy", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_busy", "Busy");
  const result = await persistAccountSaveWithRev(
    db,
    "u_busy",
    "Busy",
    createDefaultSave("Busy"),
    NOW,
    true,
  );
  assert.equal(result, "busy");
});

test("courier delivery settles server Street XP once, survives later progress reads, and blocks duplicates", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_runner", "Runner");
  addUser(sqlite, "u_other", "Other");
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);

  // Invalid route or pickup timestamp rejected.
  assert.equal(await issueCourierContract(db, "u_runner", 0, 999, NOW), null);
  assert.equal(
    await issueCourierContract(db, "u_runner", 0, drop, NOW, 0),
    null,
  );

  // Contract starts without pickup observed to verify out-of-order rejection.
  const claim = await issueCourierContract(db, "u_runner", 0, drop, NOW);
  assert.ok(claim);
  assert.equal(claim.drop, drop);
  assert.equal(claim.endsAt, NOW + 150_000);

  // Invalid milestone timestamp rejected.
  assert.equal(
    await recordCourierMilestone(db, "u_runner", claim.id, "pickup", 0),
    false,
  );
  // Out-of-order drop before pickup is rejected.
  assert.equal(
    await recordCourierMilestone(db, "u_runner", claim.id, "drop", NOW + 5000),
    false,
  );
  // Delivery without observed pickup/drop returns incomplete.
  assert.deepEqual(
    await settleCourierContract(
      db,
      "u_runner",
      "Runner",
      claim.id,
      "delivered",
      80,
      NOW + 6000,
    ),
    { incomplete: true },
  );

  // Record pickup then drop; duplicate writes return false and keep first timestamp.
  assert.equal(
    await recordCourierMilestone(
      db,
      "u_runner",
      claim.id,
      "pickup",
      NOW + 1000,
    ),
    true,
  );
  assert.equal(
    await recordCourierMilestone(
      db,
      "u_runner",
      claim.id,
      "pickup",
      NOW + 2000,
    ),
    false,
  );
  // Delivery with pickup but no drop still returns incomplete.
  assert.deepEqual(
    await settleCourierContract(
      db,
      "u_runner",
      "Runner",
      claim.id,
      "delivered",
      80,
      NOW + 6000,
    ),
    { incomplete: true },
  );
  assert.equal(
    await recordCourierMilestone(db, "u_runner", claim.id, "drop", NOW + 9000),
    true,
  );
  assert.equal(
    await recordCourierMilestone(db, "u_runner", claim.id, "drop", NOW + 9500),
    false,
  );

  // Another user cannot settle this claim.
  assert.equal(
    await settleCourierContract(
      db,
      "u_other",
      "Other",
      claim.id,
      "delivered",
      100,
      NOW + 10_000,
    ),
    null,
  );

  // Unknown claim rejected.
  assert.equal(
    await settleCourierContract(
      db,
      "u_runner",
      "Runner",
      "c_missing0000000",
      "delivered",
      100,
      NOW + 10_000,
    ),
    null,
  );

  // Settle delivery with integrity 80 -> 40 Street XP.
  const first = await settleCourierContract(
    db,
    "u_runner",
    "Runner",
    claim.id,
    "delivered",
    80,
    NOW + 10_000,
  );
  assert.ok(first && first !== "busy" && !("incomplete" in first));
  assert.equal(first.rev, 1);
  assert.equal(first.result.gained, 40);
  assert.equal(first.state.xp.street, 40);

  // Regression: later server progress update / save PUT retains courier Street XP.
  const read = await loadProgress(db, "u_runner", "Runner");
  assert.equal(read.state.xp.street, 40);
  assert.equal(read.rev, 1);
  const saved = await persistAccountSaveWithRev(
    db,
    "u_runner",
    "Runner",
    createDefaultSave("Runner"),
    NOW + 11_000,
  );
  assert.notEqual(saved, "busy");
  if (saved === "busy") return;
  assert.equal(saved.save.progression.xp.street, 40);

  // Duplicate settlement returns gained: 0 and does not bump rev or weekly XP.
  const dup = await settleCourierContract(
    db,
    "u_runner",
    "Runner",
    claim.id,
    "delivered",
    100,
    NOW + 12_000,
  );
  assert.ok(dup && dup !== "busy" && !("incomplete" in dup));
  assert.equal(dup.result.gained, 0);
  assert.equal(dup.state.xp.street, 40);
  assert.equal(dup.rev, saved.rev);
  const board = await ladderBoard(db, "street", "u_runner", NOW + 12_000);
  assert.equal(board.you?.value, 40);
});

test("starting a courier contract abandons the player's unfinished one, so a trip pays once", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_one", "One");
  addUser(sqlite, "u_two", "Two");
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);
  const first = await issueCourierContract(db, "u_one", 0, drop, NOW, NOW);
  const other = await issueCourierContract(db, "u_two", 0, drop, NOW, NOW);
  const second = await issueCourierContract(db, "u_one", 0, drop, NOW + 1, NOW);
  assert.ok(first && second && other);
  const statusOf = (id: string) =>
    sqlite.prepare("SELECT status FROM courier_contracts WHERE id = ?").get(id)
      ?.status;
  assert.equal(statusOf(first.id), "abandoned");
  assert.equal(statusOf(second.id), "active");
  // another account's contract is untouched
  assert.equal(statusOf(other.id), "active");
  // a contract whose drop was seen waits for its settlement instead
  assert.equal(
    await recordCourierMilestone(db, "u_one", second.id, "drop", NOW + 2),
    true,
  );
  const third = await issueCourierContract(db, "u_one", 0, drop, NOW + 3, NOW);
  assert.ok(third);
  assert.equal(statusOf(second.id), "active");
  assert.equal(statusOf(third.id), "active");
});

test("concurrent courier settlements cannot pay twice, and failed/capped/expired claims cannot replay", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_race", "Racer");
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);

  const claim = await issueCourierContract(db, "u_race", 0, drop, NOW, NOW);
  assert.ok(claim);
  assert.equal((await loadActiveCourierContracts(db, [], NOW)).length, 0);
  assert.equal(
    (await loadActiveCourierContracts(db, ["u_race"], NOW)).length,
    1,
  );
  assert.equal(
    await recordCourierMilestone(db, "u_race", claim.id, "drop", NOW + 4000),
    true,
  );
  const results = await Promise.all([
    settleCourierContract(
      db,
      "u_race",
      "Racer",
      claim.id,
      "delivered",
      100,
      NOW + 5000,
    ),
    settleCourierContract(
      db,
      "u_race",
      "Racer",
      claim.id,
      "delivered",
      100,
      NOW + 5000,
    ),
  ]);
  const gained = results.map((r) =>
    r && r !== "busy" && !("incomplete" in r) ? Number(r.result.gained) : -1,
  );
  assert.equal(
    gained.reduce((sum, n) => sum + n, 0),
    50,
  );
  assert.equal((await loadProgress(db, "u_race", "Racer")).state.xp.street, 50);

  // Starting a new contract abandons an unfinished prior one (a trip pays
  // once); the newest contract can still settle.
  const recent = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    NOW + 10_000,
    NOW + 10_000,
  );
  const fresh = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    NOW + 11_000,
    NOW + 11_000,
  );
  assert.ok(recent && fresh);
  assert.equal(
    sqlite
      .prepare("SELECT status FROM courier_contracts WHERE id = ?")
      .get(recent.id)?.status,
    "abandoned",
  );
  // Pending drop observation merged atomically at settle time (e.g., if RoomInstance
  // failed to write to D1 earlier).
  const stillPending = await settleCourierContract(
    db,
    "u_race",
    "Racer",
    fresh.id,
    "delivered",
    20,
    NOW + 12_000,
    { dropObservedAt: NOW + 11_500 },
  );
  assert.ok(
    stillPending && stillPending !== "busy" && !("incomplete" in stillPending),
  );
  assert.equal(stillPending.result.gained, 10);
  const persistedRecent = sqlite
    .prepare("SELECT drop_observed_at FROM courier_contracts WHERE id = ?")
    .get(fresh.id);
  assert.equal(persistedRecent?.drop_observed_at, NOW + 11_500);

  // Completed contract waiting for a delayed retry is NOT abandoned when a new
  // contract starts after expiry + grace, and still pays using its drop timestamp.
  const completedLateRetry = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    NOW + 13_000,
    NOW + 13_000,
  );
  assert.ok(completedLateRetry);
  assert.equal(
    await recordCourierMilestone(
      db,
      "u_race",
      completedLateRetry.id,
      "drop",
      NOW + 25_000,
    ),
    true,
  );

  const expiredOld = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    NOW + 15_000,
    NOW + 15_000,
  );
  assert.ok(expiredOld);
  const replacement = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    expiredOld.endsAt + COURIER_SETTLE_GRACE_MS + 1,
    expiredOld.endsAt + COURIER_SETTLE_GRACE_MS + 1,
  );
  assert.ok(replacement);
  const abandonedRow = sqlite
    .prepare("SELECT status FROM courier_contracts WHERE id = ?")
    .get(expiredOld.id);
  assert.equal(abandonedRow?.status, "abandoned");

  const delayedWin = await settleCourierContract(
    db,
    "u_race",
    "Racer",
    completedLateRetry.id,
    "delivered",
    60,
    completedLateRetry.endsAt + COURIER_SETTLE_GRACE_MS + 600_000,
  );
  assert.ok(
    delayedWin && delayedWin !== "busy" && !("incomplete" in delayedWin),
  );
  assert.equal(delayedWin.result.gained, 30);

  // Delivery past grace without an observed drop settles expired with 0 XP.
  const late = await settleCourierContract(
    db,
    "u_race",
    "Racer",
    fresh.id,
    "delivered",
    100,
    fresh.endsAt + COURIER_SETTLE_GRACE_MS + 1,
  );
  assert.ok(late && late !== "busy" && !("incomplete" in late));
  assert.equal(late.result.gained, 0);

  // Failure outcome settles without bumping progress rev.
  const beforeFail = await loadProgress(db, "u_race", "Racer");
  const seized = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    NOW + 20_000,
    NOW + 20_000,
  );
  assert.ok(seized);
  const failRes = await settleCourierContract(
    db,
    "u_race",
    "Racer",
    seized.id,
    "seized",
    100,
    NOW + 21_000,
  );
  assert.ok(failRes && failRes !== "busy" && !("incomplete" in failRes));
  assert.equal(failRes.result.gained, 0);
  assert.equal(failRes.rev, beforeFail.rev);

  // Daily cap hit: claim is settled with 0 XP so a retry the next day cannot pay it.
  sqlite
    .prepare("UPDATE progress SET day = ?, day_xp = ? WHERE user_id = ?")
    .run(dayOf(NOW), DAILY_XP_CAP, "u_race");
  const cappedClaim = await issueCourierContract(
    db,
    "u_race",
    0,
    drop,
    NOW + 30_000,
    NOW + 30_000,
  );
  assert.ok(cappedClaim);
  assert.equal(
    await recordCourierMilestone(
      db,
      "u_race",
      cappedClaim.id,
      "drop",
      NOW + 30_500,
    ),
    true,
  );
  const capped = await settleCourierContract(
    db,
    "u_race",
    "Racer",
    cappedClaim.id,
    "delivered",
    100,
    NOW + 31_000,
  );
  assert.ok(capped && capped !== "busy" && !("incomplete" in capped));
  assert.equal(capped.result.gained, 0);
  const nextDay = await settleCourierContract(
    db,
    "u_race",
    "Racer",
    cappedClaim.id,
    "delivered",
    100,
    NOW + 86_400_000,
  );
  assert.ok(nextDay && nextDay !== "busy" && !("incomplete" in nextDay));
  assert.equal(nextDay.result.gained, 0);
});

test("expiration write yields to a concurrent drop observation and pre-0012 rows still settle", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_legacy", "Legacy");
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);

  // Legacy row created before migration 0012 (pickup_index is NULL).
  sqlite
    .prepare(
      `INSERT INTO courier_contracts
         (id, user_id, drop_index, ends_at, status, created_at)
       VALUES (?, ?, ?, ?, 'active', ?)`,
    )
    .run("c_legacy00000000", "u_legacy", drop, NOW + 150_000, NOW);
  const legacyRes = await settleCourierContract(
    db,
    "u_legacy",
    "Legacy",
    "c_legacy00000000",
    "delivered",
    60,
    NOW + 10_000,
  );
  assert.ok(legacyRes && legacyRes !== "busy" && !("incomplete" in legacyRes));
  assert.equal(legacyRes.result.gained, 30);

  // Concurrent drop observation landing right before an expiration UPDATE wins.
  const raceClaim = await issueCourierContract(
    db,
    "u_legacy",
    0,
    drop,
    NOW,
    NOW,
  );
  assert.ok(raceClaim);
  let injected = false;
  const racedDb: Db = {
    prepare: (sql) => db.prepare(sql),
    batch: async (statements) => {
      if (!injected && statements.length === 1) {
        injected = true;
        sqlite
          .prepare(
            "UPDATE courier_contracts SET drop_observed_at = ? WHERE id = ?",
          )
          .run(NOW + 20_000, raceClaim.id);
      }
      return db.batch(statements);
    },
  };
  const settled = await settleCourierContract(
    racedDb,
    "u_legacy",
    "Legacy",
    raceClaim.id,
    "delivered",
    80,
    raceClaim.endsAt + COURIER_SETTLE_GRACE_MS + 1,
  );
  assert.equal(injected, true);
  assert.ok(settled && settled !== "busy" && !("incomplete" in settled));
  assert.equal(settled.result.gained, 40);
  const row = sqlite
    .prepare(
      "SELECT status, drop_observed_at FROM courier_contracts WHERE id = ?",
    )
    .get(raceClaim.id);
  assert.equal(row?.status, "delivered");
  assert.equal(row?.drop_observed_at, NOW + 20_000);
});

test("shift settlement IDs deduplicate retries >=10s apart, return original outcome, and scope per account", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  addUser(sqlite, "u_b", "Bea");
  const sid = "s_0123456789abcdef";
  const clean = { right: 8, tips: 12 };

  const first = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    "barista",
    clean,
    sid,
    NOW,
  );
  assert.ok(first && first !== "busy" && !("cooldown" in first));
  assert.equal(first.replayed, false);
  assert.equal(first.result.ladder, "hustle");
  assert.equal(first.result.gained, 40);
  assert.equal(first.rev, 1);

  // Retry >= 10 seconds later returns original outcome without paying or counting twice.
  const retry = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    "barista",
    clean,
    sid,
    NOW + SHIFT_GAP_MS + 5000,
  );
  assert.ok(retry && retry !== "busy" && !("cooldown" in retry));
  assert.equal(retry.replayed, true);
  assert.equal(retry.result.ladder, "hustle");
  assert.equal(retry.result.gained, 40);
  assert.equal(retry.rev, 1);
  assert.equal(retry.state.xp.hustle, 40);
  assert.deepEqual(retry.state.shifts, {
    day: dayOf(NOW),
    today: 1,
    worked: { barista: 1 },
  });
  assert.equal(
    sqlite.prepare("SELECT xp FROM weekly_xp WHERE user_id = ?").get("u_a")?.xp,
    40,
  );

  // Reusing the same settlement ID with mismatched job or counts is refused.
  assert.equal(
    await settleShiftResult(db, "u_a", "Ana", "boba", clean, sid, NOW + 20_000),
    null,
  );
  assert.equal(
    await settleShiftResult(
      db,
      "u_a",
      "Ana",
      "barista",
      { right: 7, tips: 12 },
      sid,
      NOW + 20_000,
    ),
    null,
  );

  // Another account can use the same settlement ID independently.
  const other = await settleShiftResult(
    db,
    "u_b",
    "Bea",
    "patrol",
    clean,
    sid,
    NOW,
  );
  assert.ok(other && other !== "busy" && !("cooldown" in other));
  assert.equal(other.replayed, false);
  assert.equal(other.result.ladder, "street");
  assert.equal(other.result.gained, 40);
  assert.equal(other.state.xp.street, 40);
  assert.equal(other.state.xp.hustle, 0);

  // Invalid settlement ID or corrupted receipt row is refused.
  assert.equal(
    await settleShiftResult(db, "u_a", "Ana", "barista", clean, "bad", NOW),
    null,
  );
  sqlite
    .prepare(
      `INSERT INTO progress_shift_receipts
         (user_id, settlement_id, job, right_count, tips, ladder, xp_awarded, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run("u_a", "s_corrupt_receipt", "barista", 99, 0, "hustle", 40, NOW);
  assert.equal(
    await settleShiftResult(
      db,
      "u_a",
      "Ana",
      "barista",
      clean,
      "s_corrupt_receipt",
      NOW + 30_000,
    ),
    null,
  );
});

test("concurrent duplicate shifts pay once, and cooldown never burns a distinct shift ID", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const clean = { right: 8, tips: 4 };

  // Two concurrent requests with the same settlementId pay exactly once.
  const dupSid = "s_concurrent_dup_1";
  const both = await Promise.all([
    settleShiftResult(db, "u_a", "Ana", "boba", clean, dupSid, NOW),
    settleShiftResult(db, "u_a", "Ana", "boba", clean, dupSid, NOW),
  ]);
  const replayedFlags = both
    .map((r) => (r && r !== "busy" && !("cooldown" in r) ? r.replayed : null))
    .sort();
  assert.deepEqual(replayedFlags, [false, true]);
  assert.equal((await loadProgress(db, "u_a", "Ana")).state.xp.hustle, 40);
  assert.equal(
    sqlite.prepare("SELECT xp FROM weekly_xp WHERE user_id = ?").get("u_a")?.xp,
    40,
  );

  // Quick patrol with a distinct ID inside SHIFT_GAP_MS returns cooldown and
  // does not consume its settlementId or write a receipt.
  const patrolSid = "s_quick_patrol_01";
  const cooled = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    "patrol",
    clean,
    patrolSid,
    NOW + 3000,
  );
  assert.ok(cooled && cooled !== "busy" && "cooldown" in cooled);
  assert.equal(cooled.retryAfterMs, SHIFT_GAP_MS - 3000);
  assert.equal(
    sqlite
      .prepare(
        "SELECT COUNT(*) AS n FROM progress_shift_receipts WHERE settlement_id = ?",
      )
      .get(patrolSid)?.n,
    0,
  );

  // Invalid shift result during cooldown is refused (422), not cooldown (409).
  assert.equal(
    await settleShiftResult(
      db,
      "u_a",
      "Ana",
      "patrol",
      { right: 99, tips: 0 },
      "s_invalid_shift_1",
      NOW + 4000,
    ),
    null,
  );

  // Retrying the patrol after cooldown expires pays it in full on Street.
  const settledPatrol = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    "patrol",
    clean,
    patrolSid,
    NOW + SHIFT_GAP_MS,
  );
  assert.ok(
    settledPatrol && settledPatrol !== "busy" && !("cooldown" in settledPatrol),
  );
  assert.equal(settledPatrol.replayed, false);
  assert.equal(settledPatrol.result.ladder, "street");
  assert.equal(settledPatrol.result.gained, 40);

  // Concurrent distinct IDs settle one and cooldown the other.
  const race = await Promise.all([
    settleShiftResult(
      db,
      "u_a",
      "Ana",
      "ramen",
      clean,
      "s_race_distinct_1",
      NOW + 2 * SHIFT_GAP_MS,
    ),
    settleShiftResult(
      db,
      "u_a",
      "Ana",
      "feeding",
      clean,
      "s_race_distinct_2",
      NOW + 2 * SHIFT_GAP_MS,
    ),
  ]);
  const paidCount = race.filter(
    (r) => r && r !== "busy" && !("cooldown" in r),
  ).length;
  const cooldownCount = race.filter(
    (r) => r && r !== "busy" && "cooldown" in r,
  ).length;
  assert.equal(paidCount, 1);
  assert.equal(cooldownCount, 1);
});

test("shift receipts preserve all existing jobs, full-pay replay values, and daily cap zeroes", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_a", "Ana");
  const clean = { right: 8, tips: 0 };
  let at = NOW;
  const firstIds: string[] = [];

  for (const job of JOBS) {
    const sid = `s_job_${job.replaceAll("-", "_")}_01`;
    firstIds.push(sid);
    const res = await settleShiftResult(db, "u_a", "Ana", job, clean, sid, at);
    assert.ok(res && res !== "busy" && !("cooldown" in res));
    assert.equal(res.replayed, false);
    at += SHIFT_GAP_MS;
  }
  const afterAll = await loadProgress(db, "u_a", "Ana");
  assert.equal(afterAll.state.shifts.today, JOBS.length);
  for (const job of JOBS) assert.equal(afterAll.state.shifts.worked[job], 1);

  // Replaying the first full-pay shift after slow-hours shifts still reports 40.
  const replayFirst = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    JOBS[0],
    clean,
    firstIds[0],
    at + SHIFT_GAP_MS,
  );
  assert.ok(
    replayFirst && replayFirst !== "busy" && !("cooldown" in replayFirst),
  );
  assert.equal(replayFirst.replayed, true);
  assert.equal(replayFirst.result.gained, 40);

  // Daily cap hit stores xp_awarded = 0 so next-day retry cannot pay it later.
  sqlite
    .prepare("UPDATE progress SET day = ?, day_xp = ? WHERE user_id = ?")
    .run(dayOf(at), DAILY_XP_CAP, "u_a");
  const capSid = "s_capped_shift_01";
  const capped = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    "barista",
    clean,
    capSid,
    at,
  );
  assert.ok(capped && capped !== "busy" && !("cooldown" in capped));
  assert.equal(capped.result.gained, 0);
  const nextDay = await settleShiftResult(
    db,
    "u_a",
    "Ana",
    "barista",
    clean,
    capSid,
    at + 86_400_000,
  );
  assert.ok(nextDay && nextDay !== "busy" && !("cooldown" in nextDay));
  assert.equal(nextDay.replayed, true);
  assert.equal(nextDay.result.gained, 0);
});

test("shift replay reads progress and receipt from one consistent snapshot", async () => {
  const { sqlite, db } = database();
  addUser(sqlite, "u_snap", "Snap");
  const sid = "s_snapshot_race_01";
  const clean = { right: 8, tips: 0 };
  let injected = false;
  // Simulate a concurrent settlement committing right after loadProgress reads
  // the row and before the snapshot batch executes.
  const racingDb: Db = {
    prepare: (sql) => db.prepare(sql),
    async batch(statements) {
      if (!injected) {
        injected = true;
        await settleShiftResult(
          db,
          "u_snap",
          "Snap",
          "barista",
          clean,
          sid,
          NOW,
        );
      }
      return db.batch(statements);
    },
  };
  const replay = await settleShiftResult(
    racingDb,
    "u_snap",
    "Snap",
    "barista",
    clean,
    sid,
    NOW,
  );
  assert.ok(replay && replay !== "busy" && !("cooldown" in replay));
  assert.equal(replay.replayed, true);
  assert.equal(replay.result.gained, 40);
  assert.equal(replay.state.xp.hustle, 40);
  assert.equal(replay.rev, 1);
});

test("concurrent secret journal uploads preserve completion and pay one Fame reward", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "u_secret", "Mango");
  const save = createDefaultSave("Mango");
  await persistAccountSave(db, "u_secret", save.name, save, NOW);
  const completed = {
    ...save,
    secretChains: {
      steps: { lantern: 4 },
      keepsakes: ["Brass lantern keepsake"],
    },
  };
  const partial = {
    ...save,
    secretChains: { steps: { lantern: 2 }, keepsakes: [] },
  };
  await Promise.all([
    persistAccountSave(db, "u_secret", save.name, completed, NOW + 1, true),
    persistAccountSave(db, "u_secret", save.name, partial, NOW + 2, true),
  ]);
  const retry = await persistAccountSave(
    db,
    "u_secret",
    save.name,
    partial,
    NOW + 3,
    true,
  );
  assert.ok(retry !== "busy");
  assert.deepEqual(retry.secretChains, completed.secretChains);
  assert.equal(retry.progression.xp.fame, 50);
  assert.equal(
    retry.progression.hobbies.filter((id) => id === "secret:lantern").length,
    1,
  );
  const board = await ladderBoard(db, "fame", "u_secret", NOW + 3);
  assert.equal(board.you?.value, 50);
});

function antiqueAccountSave() {
  const save = createDefaultSave("Collector");
  return {
    ...save,
    antiqueJournal: {
      stages: { box: "prepared" as const, lamp: "prepared" as const },
      commissions: [],
    },
    farm: { ...save.farm, groceries: { ...save.farm.groceries, wheat: 4 } },
    garden: { ...save.garden, produce: { ...save.garden.produce, herb: 2 } },
  };
}

test("concurrent account antique finishes replay material costs and commission claims once", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "antique", "Collector");
  const save = antiqueAccountSave();
  const base = await persistAccountSave(db, "antique", save.name, save, NOW);
  assert.ok(base !== "busy");
  const box = antiqueRecipeFor("box", "conserve");
  const lamp = antiqueRecipeFor("lamp", "conserve");
  const boxRun = beginCraft(base, box, null, 0, "antique-box-1");
  const lampRun = beginCraft(base, lamp, null, 0, "antique-lamp-1");
  assert.ok(boxRun && lampRun);
  const first = finishCraft(base, { ...boxRun, accountPending: true }, 3000);
  const second = finishCraft(base, { ...lampRun, accountPending: true }, 3000);
  const accepted = await persistAccountSave(
    db,
    "antique",
    save.name,
    first,
    NOW + 1,
  );
  assert.ok(accepted !== "busy");
  assert.equal(accepted.garden.produce.herb, 1);
  assert.equal(accepted.crafts.records[box]?.crafted, 1);
  assert.ok(
    accepted.crafts.history?.some(
      (entry) => entry.id === boxRun.id && entry.confirmed,
    ),
  );
  await Promise.all([
    persistAccountSave(db, "antique", save.name, second, NOW + 2),
    persistAccountSave(db, "antique", save.name, first, NOW + 3, true),
  ]);
  const merged = await persistAccountSave(
    db,
    "antique",
    save.name,
    base,
    NOW + 4,
    true,
  );
  assert.ok(merged !== "busy");
  assert.equal(merged.garden.produce.herb, 1);
  assert.equal(merged.crafts.records[box]?.crafted, 1);
  assert.equal(merged.crafts.records[lamp], undefined);
  const claim = claimAntiqueCommission(merged, "box", true);
  await Promise.all([
    persistAccountSave(db, "antique", save.name, claim, NOW + 5, true),
    persistAccountSave(db, "antique", save.name, claim, NOW + 6, true),
  ]);
  const final = await persistAccountSave(
    db,
    "antique",
    save.name,
    base,
    NOW + 7,
    true,
  );
  assert.ok(final !== "busy");
  assert.equal(final.progression.xp.fame - merged.progression.xp.fame, 20);
  assert.equal(
    final.progression.hobbies.filter((id) => id === "antique-commission:box")
      .length,
    1,
  );
});

test("ordinary account uploads cannot invent an antique with stale or inflated material stock", async () => {
  const { db, sqlite } = database();
  addUser(sqlite, "antique", "Collector");
  const save = antiqueAccountSave();
  const initial = {
    ...save,
    garden: { ...save.garden, produce: { ...save.garden.produce, herb: 0 } },
  };
  const base = await persistAccountSave(db, "antique", save.name, initial, NOW);
  assert.ok(base !== "busy");
  const recipe = antiqueRecipeFor("box", "conserve");
  const fake = {
    ...base,
    garden: { ...base.garden, produce: { ...base.garden.produce, herb: 2 } },
  };
  const run = beginCraft(fake, recipe, null, 0, "inflated-antique");
  assert.ok(run);
  const crafted = finishCraft(fake, { ...run, accountPending: true }, 3000);
  const refused = await persistAccountSave(
    db,
    "antique",
    save.name,
    crafted,
    NOW + 1,
  );
  assert.ok(refused !== "busy");
  assert.equal(refused.crafts.records[recipe], undefined);
  assert.equal(refused.garden.produce.herb, 0);
  const aggregate = {
    ...base,
    crafts: {
      ...base.crafts,
      records: { [recipe]: { crafted: 1, owned: 1, best: 85 } },
      sequence: 1,
    },
  };
  const refusedAggregate = await persistAccountSave(
    db,
    "antique",
    save.name,
    aggregate,
    NOW + 2,
  );
  assert.ok(refusedAggregate !== "busy");
  assert.equal(refusedAggregate.crafts.records[recipe], undefined);
});
