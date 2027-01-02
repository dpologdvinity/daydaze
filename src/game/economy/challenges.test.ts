// Daily challenges: three games a day, the same for everyone, each paying once at
// its target, and stored challenges keep only known games.
import assert from "node:assert/strict";
import test from "node:test";
import { GAME_LADDERS } from "../progression/prizeRewards.ts";
import { gradeFor, PRIZE_TABLES } from "./prizes.ts";
import { VENUE_PLACES } from "../city/places.ts";
import { mayEnter } from "../core/age.ts";
import { isServiceId } from "../city/crowd/schedules.ts";
import {
  CHALLENGE_PAY,
  type ChallengeSave,
  challengesFor,
  cleanChallenges,
  completeChallenge,
  dayOf,
  weekOf,
  weekStartMs,
  NO_CHALLENGES,
  reaches,
  mergeChallengeReceipts,
} from "./challenges.ts";

test("each day has three different games, the same for everyone", () => {
  for (let day = 20_000; day < 20_050; day++) {
    const list = challengesFor(day);
    assert.equal(new Set(list.map((c) => c.game)).size, 3);
    assert.deepEqual(list, challengesFor(day));
  }
  assert.notDeepEqual(challengesFor(20_000), challengesFor(20_001));
  assert.deepEqual(challengesFor(NaN), []);
});

test("reaching a target pays once a day, and a new day starts afresh", () => {
  const day = dayOf(Date.UTC(2026, 9, 17));
  const [c] = challengesFor(day);
  const first = completeChallenge(NO_CHALLENGES, day, c.game, c.target);
  assert.equal(first.coins, CHALLENGE_PAY);
  assert.deepEqual(first.save.done, [c.game]);
  const again = completeChallenge(first.save, day, c.game, c.target);
  assert.equal(again.coins, 0);
  const tomorrow = completeChallenge(first.save, day + 1, c.game, c.target);
  assert.equal(tomorrow.save.day, day + 1);
  assert.ok(!tomorrow.save.done.includes(c.game) || tomorrow.coins > 0);
});

test("a score short of the target, or a game not on today's list, pays 0", () => {
  const day = 20_100;
  const list = challengesFor(day);
  const [c] = list;
  const short = c.game === "mini-golf" ? c.target + 1 : c.target - 1;
  assert.equal(completeChallenge(NO_CHALLENGES, day, c.game, short).coins, 0);
  const off = (["hoops", "penalties", "bowling", "skate"] as const).find(
    (g) => !list.some((x) => x.game === g),
  );
  if (off)
    assert.equal(completeChallenge(NO_CHALLENGES, day, off, 1e6).coins, 0);
});

test("stored challenges keep only known games", () => {
  assert.deepEqual(cleanChallenges({ day: 5, done: ["hoops", "moon", 3] }), {
    day: 5,
    done: ["hoops"],
  });
  assert.deepEqual(cleanChallenges({ day: "5", done: [] }), NO_CHALLENGES);
  assert.deepEqual(cleanChallenges(null), NO_CHALLENGES);
  assert.deepEqual(
    cleanChallenges({ day: Number.MAX_SAFE_INTEGER + 1, done: [] }),
    NO_CHALLENGES,
  );
});

test("one free normal-route challenge per ladder rotates every day with a B-grade option", () => {
  const offered = new Set<string>();
  const casual = new Set<string>();
  for (let day = -3; day < 117; day++) {
    const today = challengesFor(day);
    assert.deepEqual(
      today.map((c) => c.ladder),
      ["street", "fame", "hustle"],
    );
    assert.equal(today.filter((c) => c.grade === "B").length, 1);
    const tomorrow = challengesFor(day + 1);
    for (const [i, c] of today.entries()) {
      offered.add(c.game);
      if (c.grade === "B") casual.add(c.game);
      assert.equal(GAME_LADDERS[c.game], c.ladder);
      assert.equal(gradeFor(c.game, c.target), c.grade);
      assert.notEqual(c.game, tomorrow[i].game);
      const room = PRIZE_TABLES[c.game].room;
      assert.ok(mayEnter(room, false));
      assert.ok(
        VENUE_PLACES.some((place) => place.room === room),
        room,
      );
      assert.equal(isServiceId(room), false, room);
      assert.ok(c.session.length > 0);
    }
  }
  assert.ok(offered.size >= 12);
  assert.deepEqual(casual, offered);
});

test("a legacy same-day receipt list still caps rewards and old clocks cannot repay", () => {
  const day = 20_100;
  const list = challengesFor(day);
  const legacy: ChallengeSave = {
    day,
    done: ["fit-check", "wine-pour", "dance-duet"],
  };
  for (const c of list)
    assert.equal(completeChallenge(legacy, day, c.game, c.target).coins, 0);
  const older = completeChallenge(
    legacy,
    day - 1,
    list[0].game,
    list[0].target,
  );
  assert.deepEqual(older, { save: legacy, coins: 0 });
  assert.deepEqual(
    completeChallenge(legacy, Number.NaN, list[0].game, list[0].target),
    { save: legacy, coins: 0 },
  );
  const first = list[0];
  assert.equal(
    completeChallenge(NO_CHALLENGES, day, first.game, Infinity).coins,
    0,
  );
  const fresh = completeChallenge(
    legacy,
    day + 1,
    challengesFor(day + 1)[0].game,
    challengesFor(day + 1)[0].target,
  );
  assert.equal(fresh.coins, CHALLENGE_PAY);
  let save: ChallengeSave = { day, done: [] };
  let total = 0;
  for (let round = 0; round < 5; round++)
    for (const c of list) {
      const result = completeChallenge(save, day, c.game, c.target);
      save = result.save;
      total += result.coins;
    }
  assert.equal(total, 3 * CHALLENGE_PAY);
});

test("lower-is-better goals and receipt merges preserve score direction and the newest day", () => {
  const lower: ReturnType<typeof challengesFor>[number] = {
    game: "mini-golf",
    ladder: "fame",
    grade: "A",
    target: 0,
    session: "One course",
  };
  assert.ok(reaches(lower, -1));
  assert.ok(reaches(lower, 0));
  assert.equal(reaches(lower, 1), false);
  assert.equal(reaches(lower, -Infinity), false);
  const a: ChallengeSave = { day: 3, done: ["hoops"] };
  const b: ChallengeSave = { day: 3, done: ["hoops", "bowling"] };
  const c: ChallengeSave = { day: 4, done: [] };
  assert.deepEqual(mergeChallengeReceipts(a, b), b);
  assert.equal(mergeChallengeReceipts(c, a), c);
  assert.equal(mergeChallengeReceipts(a, c), c);
});

test("the UTC week boundary retains its Monday calendar identity", () => {
  const monday = Date.UTC(2027, 0, 4);
  const week = weekOf(monday);
  assert.equal(weekStartMs(week), monday);
  assert.equal(weekOf(monday - 1), week - 1);
  assert.equal(weekOf(monday + 7 * 86_400_000), week + 1);
});
