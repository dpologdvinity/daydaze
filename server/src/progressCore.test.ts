// Tests for server/src/progressCore.ts: the server's rules for XP, daily caps,
// personal bests, weekly boards and the first import of a local save.
import { meetAt } from "../../src/game/city/traffic/carMeets.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { PRIZE_GAMES, PRIZE_TABLES } from "../../src/game/economy/prizes.ts";
import {
  CHALLENGE_XP,
  EVENT_NIGHT_XP,
  GAME_LADDERS,
  LIFT_XP,
} from "../../src/game/progression/activities.ts";
import { WALK_INS } from "../../src/game/city/buildings/walkIns.ts";
import {
  POPUP_KINDS,
  popupSite,
  popupSlotFrom,
  popupStart,
} from "../../src/game/city/events/popups.ts";
import {
  CITY_EVENT_LADDER,
  CITY_EVENT_XP,
} from "../../src/game/city/events/cityEventKinds.ts";
import { flashMobStart } from "../../src/game/city/events/flashMob.ts";
import { celebrityStart } from "../../src/game/city/events/celebrity.ts";
import {
  stormSlotFrom,
  stormStart,
} from "../../src/game/city/weather/storm.ts";
import {
  blackoutSlotFrom,
  blackoutStart,
} from "../../src/game/city/events/blackout.ts";
import { chaseStart } from "../../src/game/city/traffic/chase.ts";
import { heistStart } from "../../src/game/city/events/heist.ts";
import { challengesFor, dayOf } from "../../src/game/economy/challenges.ts";
import { schedule } from "../../src/game/events/events.ts";
import { createDefaultSave } from "../../src/game/save.ts";
import { itemsIn } from "../../src/game/economy/shop.ts";
import {
  FULL_PAY_SHIFTS,
  PASSING_ORDERS,
  XP_PER_ORDER,
} from "../../src/game/economy/shifts.ts";
import { TICKETS } from "../../src/game/economy/orders.ts";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  DROP_REACH,
  PICKUP_REACH,
  pickCourierDrop,
} from "../../src/game/city/events/courier.ts";
import {
  applyContractAction,
  applyCityEvent,
  parkedCarMeetReachable,
  applyCourierSettle,
  cityEventReachable,
  courierDropReachable,
  courierPickupReachable,
  applyEventNight,
  applyLift,
  applyScore,
  applyHobbyMilestones,
  applyShift,
  applyTitle,
  applyVisit,
  visitVerified,
  CITY_JOIN_GRACE,
  COURIER_OBSERVE_SLACK,
  COURIER_SETTLE_GRACE_MS,
  DAILY_XP_CAP,
  freshState,
  importGuestProgress,
  IMPORT_XP_CAP,
  isPlausibleScore,
  matchesShiftReceipt,
  mergeCourierMilestones,
  observeCourierPosition,
  parseCourierContractRow,
  parseProgressRow,
  parseShiftReceiptRow,
  progressionOf,
  seedState,
  SHIFT_GAP_MS,
  VISIT_XP,
  weekOf,
  weekStartMs,
} from "./progressCore.ts";

const DAY = 86_400_000;
// A Wednesday, noon UTC.
const NOW = Date.UTC(2026, 10, 18, 12);

test("a flash mob and a celebrity pay Fame XP once, and only while live", () => {
  const mobAt = (flashMobStart(9) + 10) * 1000;
  const first = applyCityEvent(freshState(), "flashmob", 9, mobAt);
  assert.equal(first.ladder, "fame");
  assert.equal(first.xp, CITY_EVENT_XP.flashmob);
  assert.equal(first.state.xp.fame, CITY_EVENT_XP.flashmob);
  assert.equal(first.state.xp.street, 0);
  assert.equal(applyCityEvent(first.state, "flashmob", 9, mobAt).xp, 0);
  assert.equal(
    applyCityEvent(freshState(), "flashmob", 9, mobAt + 600e3).xp,
    0,
  );
  const starAt = (celebrityStart(4) + 10) * 1000;
  const star = applyCityEvent(first.state, "celebrity", 4, starAt);
  assert.equal(star.ladder, "fame");
  assert.equal(star.xp, CITY_EVENT_XP.celebrity);
  assert.deepEqual(star.state.city, { flashmob: 9, celebrity: 4 });
});

test("a storm and a blackout pay Street XP once, and only while live", () => {
  const storm = stormSlotFrom(1000);
  const stormAt = (stormStart(storm) + 10) * 1000;
  const first = applyCityEvent(freshState(), "storm", storm, stormAt);
  assert.equal(first.ladder, "street");
  assert.equal(first.xp, CITY_EVENT_XP.storm);
  assert.equal(applyCityEvent(first.state, "storm", storm, stormAt).xp, 0);
  assert.equal(
    applyCityEvent(freshState(), "storm", storm, stormAt + 600e3).xp,
    0,
  );
  const night = blackoutSlotFrom(1000);
  const outAt = (blackoutStart(night) + 10) * 1000;
  const out = applyCityEvent(first.state, "blackout", night, outAt);
  assert.equal(out.xp, CITY_EVENT_XP.blackout);
  assert.deepEqual(out.state.city, { storm, blackout: night });
  // a blackout slot with no outage pays nothing
  assert.equal(applyCityEvent(freshState(), "blackout", night, 0).xp, 0);
});

test("weeks run Monday to Sunday in UTC", () => {
  const monday = Date.UTC(2026, 10, 16);
  assert.equal(weekOf(monday), weekOf(monday + 6 * DAY + 86_399_999));
  assert.equal(weekOf(monday + 7 * DAY), weekOf(monday) + 1);
  assert.equal(weekOf(monday - 1), weekOf(monday) - 1);
});

test("a week starts at Monday 00:00 UTC", () => {
  const monday = Date.UTC(2026, 10, 16);
  assert.equal(weekStartMs(weekOf(monday + 3 * DAY)), monday);
  assert.equal(weekOf(weekStartMs(weekOf(NOW))), weekOf(NOW));
});

test("the server grades a score itself and pays its ladder", () => {
  const result = applyScore(freshState(), "bowling", 185, NOW);
  assert.ok(result);
  assert.equal(result.grade, "S");
  assert.equal(result.best, true);
  assert.equal(result.xp, 125);
  assert.equal(result.ladder, GAME_LADDERS.bowling);
  assert.equal(result.state.xp.fame, 125);
  assert.equal(result.state.bests.bowling, 185);
});

test("a worse score pays the grade only and keeps the best", () => {
  const first = applyScore(freshState(), "bowling", 185, NOW);
  assert.ok(first);
  const again = applyScore(first.state, "bowling", 100, NOW);
  assert.ok(again);
  assert.equal(again.best, false);
  assert.equal(again.xp, 45);
  assert.equal(again.state.bests.bowling, 185);
});

test("lower-is-better games keep the lowest score as the best", () => {
  const first = applyScore(freshState(), "mini-golf", 1, NOW);
  assert.ok(first);
  const worse = applyScore(first.state, "mini-golf", 4, NOW);
  assert.ok(worse);
  assert.equal(worse.best, false);
  const better = applyScore(first.state, "mini-golf", -1, NOW);
  assert.ok(better);
  assert.equal(better.best, true);
  assert.equal(better.state.bests["mini-golf"], -1);
});

test("implausible scores are refused", () => {
  const s = freshState();
  for (const score of [NaN, Infinity, -Infinity, 1e9, 9_999_999])
    assert.equal(applyScore(s, "hoops", score, NOW), null);
  // far past the S bar, or a better-than-possible time or place
  assert.equal(applyScore(s, "hoops", 500, NOW), null);
  assert.equal(applyScore(s, "speedway", 0, NOW), null);
  assert.equal(applyScore(s, "speed-slide", 10, NOW), null);
  assert.equal(applyScore(s, "mini-golf", -40, NOW), null);
  assert.equal(applyScore(s, "bowling", -5, NOW), null);
});

test("every game's own grade bars are plausible scores", () => {
  for (const game of PRIZE_GAMES)
    for (const bar of PRIZE_TABLES[game].grades)
      assert.ok(isPlausibleScore(game, bar), `${game} ${bar}`);
});

test("score XP stops at the daily cap, then resumes the next day", () => {
  let state = freshState();
  let paid = 0;
  // enough 125 XP games to pass the cap
  for (let i = 0; i < DAILY_XP_CAP / 100; i++) {
    const r = applyScore(state, "bowling", 200 + i, NOW);
    assert.ok(r);
    paid += r.xp;
    state = r.state;
  }
  assert.equal(paid, DAILY_XP_CAP);
  const capped = applyScore(state, "bowling", 900, NOW);
  assert.ok(capped);
  assert.equal(capped.xp, 0);
  assert.equal(capped.capped, true);
  // the best still counts for the boards even when no XP is paid
  assert.equal(capped.state.bests.bowling, 900);
  const next = applyScore(capped.state, "bowling", 901, NOW + DAY);
  assert.ok(next);
  assert.equal(next.xp, 125);
  assert.equal(next.capped, false);
});

test("a request that straddles midnight never moves the day backward", () => {
  const tomorrow = {
    ...freshState(),
    day: Math.floor(NOW / DAY) + 1,
    dayXp: 4950,
  };
  const r = applyScore(tomorrow, "bowling", 185, NOW);
  assert.ok(r);
  assert.equal(r.state.day, tomorrow.day);
  assert.equal(r.xp, 50);
  assert.equal(r.state.dayXp, DAILY_XP_CAP);
});

test("a place pays Street XP once, and never an album-less room", () => {
  const first = applyVisit(freshState(), "plaza");
  assert.equal(first.xp, VISIT_XP);
  assert.equal(first.ladder, "street");
  assert.deepEqual(first.state.visited, ["plaza"]);
  assert.equal(first.state.xp.street, VISIT_XP);
  assert.equal(applyVisit(first.state, "plaza").xp, 0);
  assert.equal(applyVisit(freshState(), "jail").xp, 0);
});

test("a visit to an 18+ room pays nothing", () => {
  assert.equal(applyVisit(freshState(), "green-haze").xp, 0);
});

/** A time (ms) `into` seconds after slot `slot`'s heist starts. */
const heistMs = (slot: number, into: number) =>
  (heistStart(slot) + into) * 1000;

test("joining a live city event pays Street XP once per occurrence", () => {
  const at = heistMs(7, 20);
  const first = applyCityEvent(freshState(), "heist", 7, at);
  assert.equal(first.xp, CITY_EVENT_XP.heist);
  assert.equal(first.ladder, "street");
  assert.equal(first.state.xp.street, CITY_EVENT_XP.heist);
  assert.deepEqual(first.state.city, { heist: 7 });
  // a second tap, or a replay of the same request, pays nothing
  const again = applyCityEvent(first.state, "heist", 7, at + 1000);
  assert.equal(again.xp, 0);
  assert.equal(again.state, first.state);
  // the next occurrence pays again; the chase's claim is its own
  assert.equal(
    applyCityEvent(first.state, "heist", 8, heistMs(8, 5)).xp,
    CITY_EVENT_XP.heist,
  );
  assert.equal(
    applyCityEvent(first.state, "chase", 7, (chaseStart(7) + 5) * 1000).xp,
    CITY_EVENT_XP.chase,
  );
});

test("a city event that is not live, or not that slot, pays nothing", () => {
  const fresh = freshState();
  // before the alarm, long after it, and a slot that is not the live one
  assert.equal(applyCityEvent(fresh, "heist", 7, heistMs(7, -60)).xp, 0);
  assert.equal(applyCityEvent(fresh, "heist", 7, heistMs(7, 600)).xp, 0);
  assert.equal(applyCityEvent(fresh, "heist", 6, heistMs(7, 20)).xp, 0);
  assert.equal(applyCityEvent(fresh, "heist", 8, heistMs(7, 20)).xp, 0);
  assert.equal(applyCityEvent(fresh, "heist", 7, heistMs(7, 20)).xp > 0, true);
  // a claim for an old slot cannot be farmed by lowering the slot
  const claimed = applyCityEvent(fresh, "heist", 7, heistMs(7, 20)).state;
  assert.equal(applyCityEvent(claimed, "heist", 6, heistMs(6, 20)).xp, 0);
});

test("a join that lands just after the event ends still counts", () => {
  const over = heistMs(7, 130 + CITY_JOIN_GRACE - 1);
  assert.equal(applyCityEvent(freshState(), "heist", 7, over).xp > 0, true);
  const late = heistMs(7, 130 + CITY_JOIN_GRACE + 5);
  assert.equal(applyCityEvent(freshState(), "heist", 7, late).xp, 0);
});

/** A time a little into the first night of the week that is on at `room`. */
function nightAt(room: string, from = Date.UTC(2026, 10, 16)) {
  for (let ms = from; ms < from + 8 * DAY; ms += 600_000) {
    const night = schedule(ms).find(
      (n) => n.on && n.clubs.some((c) => c === room),
    );
    if (night) return { night, ms };
  }
  throw new Error("no night at " + room);
}

test("a club night pays Fame XP once per night, at its club", () => {
  const { night, ms } = nightAt("sugar-rush");
  const first = applyEventNight(freshState(), "sugar-rush", ms);
  assert.equal(first.xp >= EVENT_NIGHT_XP, true);
  assert.equal(first.ladder, "fame");
  assert.equal(first.state.xp.fame, first.xp);
  assert.equal(first.state.events[night.id], ms + night.leftMs);
  // a replay, or coming back later the same night, pays nothing
  const again = applyEventNight(first.state, "sugar-rush", ms + 3_600_000);
  assert.equal(again.xp, 0);
  assert.equal(
    again.state === first.state || again.state.xp.fame === first.xp,
    true,
  );
  // the next week's night pays again
  const next = nightAt("sugar-rush", ms + 6 * DAY);
  assert.equal(
    applyEventNight(first.state, "sugar-rush", next.ms).xp >= EVENT_NIGHT_XP,
    true,
  );
});

test("a club night pays nothing at another room or off hours", () => {
  const { ms } = nightAt("sugar-rush");
  assert.equal(applyEventNight(freshState(), "plaza", ms).xp, 0);
  assert.equal(
    applyEventNight(freshState(), "sugar-rush", ms - 20 * 3_600_000).xp,
    0,
  );
});

test("a check-in just after the night ends still counts, a later one does not", () => {
  const { night, ms } = nightAt("sugar-rush");
  const end = ms + night.leftMs;
  const grace = CITY_JOIN_GRACE * 1000;
  assert.equal(
    applyEventNight(freshState(), "sugar-rush", end + grace - 1000).xp > 0,
    true,
  );
  assert.equal(
    applyEventNight(freshState(), "sugar-rush", end + grace + 60_000).xp,
    0,
  );
});

test("a stored claim for the night is never lowered or repaid", () => {
  const { night, ms } = nightAt("sugar-rush");
  const paid = applyEventNight(freshState(), "sugar-rush", ms).state;
  const low = applyEventNight(paid, "sugar-rush", ms - 1000);
  assert.equal(low.xp, 0);
  assert.equal(low.state.events[night.id], ms + night.leftMs);
});

test("a challenge reached pays its XP bonus once a day", () => {
  const day = dayOf(NOW);
  const [first] = challengesFor(day);
  const base = applyScore(freshState(), first.game, first.target, NOW);
  assert.ok(base);
  const plain = applyScore(
    { ...freshState(), challenges: { day, done: [first.game] } },
    first.game,
    first.target,
    NOW,
  );
  assert.ok(plain);
  assert.equal(base.xp - plain.xp, CHALLENGE_XP);
  assert.deepEqual(base.state.challenges, { day, done: [first.game] });
  // played again: the challenge is done, so only the prize pays
  const again = applyScore(base.state, first.game, first.target, NOW);
  assert.ok(again);
  assert.equal(again.xp <= plain.xp, true);
  // tomorrow's challenges start fresh
  assert.equal(base.state.challenges.day, day);
});

test("a request older than the stored challenges keeps them and pays no bonus", () => {
  const day = dayOf(NOW);
  const [first] = challengesFor(day);
  const ahead = {
    ...freshState(),
    challenges: { day: day + 1, done: [first.game] },
  };
  const r = applyScore(ahead, first.game, first.target, NOW);
  assert.ok(r);
  assert.deepEqual(r.state.challenges, ahead.challenges);
  const plain = applyScore(
    { ...freshState(), challenges: { day, done: [first.game] } },
    first.game,
    first.target,
    NOW,
  );
  assert.equal(r.xp, plain?.xp);
});

test("a score short of the challenge target pays no bonus", () => {
  const day = dayOf(NOW);
  const [first] = challengesFor(day);
  const { grades, lower } = PRIZE_TABLES[first.game];
  const short = lower ? grades[1] * 3 + 100 : Math.max(0, grades[1] / 2 - 1);
  const r = applyScore(freshState(), first.game, short, NOW);
  assert.ok(r);
  assert.deepEqual(r.state.challenges.done, []);
  // a game that is not one of today's challenges never earns the bonus
  const other = PRIZE_GAMES.find(
    (g) => !challengesFor(day).some((c) => c.game === g),
  );
  assert.ok(other);
  const o = applyScore(freshState(), other, PRIZE_TABLES[other].grades[0], NOW);
  assert.ok(o);
  assert.deepEqual(o.state.challenges.done, []);
});

test("the challenge bonus counts against the daily cap", () => {
  const day = dayOf(NOW);
  const [first] = challengesFor(day);
  const near = { ...freshState(), day, dayXp: DAILY_XP_CAP - 10 };
  const r = applyScore(near, first.game, first.target, NOW);
  assert.ok(r);
  assert.equal(r.xp, 10);
  assert.equal(r.capped, true);
});

const CLEAN = { right: TICKETS, tips: 9 };

test("a finished shift pays its Hustle XP and counts as worked", () => {
  const r = applyShift(freshState(), "barista", CLEAN, NOW);
  assert.ok(r);
  assert.equal(r.ladder, "hustle");
  assert.equal(r.xp, TICKETS * XP_PER_ORDER);
  assert.equal(r.state.xp.hustle, r.xp);
  assert.equal(r.state.shifts.today, 1);
  assert.equal(r.state.shifts.worked.barista, 1);
  assert.equal(r.state.shiftAt, NOW);
  assert.equal(r.state.dayXp, r.xp);
});

test("shifts past the day's full-pay limit pay half", () => {
  let state = freshState();
  let at = NOW;
  const paid: number[] = [];
  for (let i = 0; i < FULL_PAY_SHIFTS + 1; i++) {
    const r = applyShift(state, "boba", CLEAN, at);
    assert.ok(r);
    paid.push(r.xp);
    state = r.state;
    at += SHIFT_GAP_MS;
  }
  assert.deepEqual(paid, [40, 40, 40, 20]);
  // tomorrow the day refills
  const next = applyShift(state, "boba", CLEAN, NOW + DAY);
  assert.equal(next?.xp, 40);
});

test("a shift result no station can produce is refused", () => {
  for (const bad of [
    { right: TICKETS + 1, tips: 0 },
    { right: -1, tips: 0 },
    { right: 1.5, tips: 0 },
    { right: 3, tips: 999 },
    { right: Number.NaN, tips: 0 },
  ])
    assert.equal(applyShift(freshState(), "ramen", bad, NOW), null);
});

test("a shift answered mostly wrong pays its XP but not toward rank", () => {
  const right = PASSING_ORDERS - 1;
  const r = applyShift(freshState(), "ramen", { right, tips: 0 }, NOW);
  assert.ok(r);
  assert.equal(r.xp, right * XP_PER_ORDER);
  assert.equal(r.state.shifts.worked.ramen, undefined);
  assert.equal(r.state.shifts.today, 1);
});

test("a shift sent again too soon pays nothing and changes nothing", () => {
  const first = applyShift(freshState(), "barista", CLEAN, NOW);
  assert.ok(first);
  // a replay of the same request, or a script firing back to back
  for (const wait of [0, 1, SHIFT_GAP_MS - 1]) {
    const again = applyShift(first.state, "barista", CLEAN, NOW + wait);
    assert.ok(again);
    assert.equal(again.xp, 0);
    assert.equal(again.state, first.state);
  }
  const later = applyShift(first.state, "barista", CLEAN, NOW + SHIFT_GAP_MS);
  assert.equal(later?.xp, TICKETS * XP_PER_ORDER);
});

test("a server clock behind the last shift counts as too soon", () => {
  const first = applyShift(freshState(), "barista", CLEAN, NOW);
  assert.ok(first);
  assert.equal(applyShift(first.state, "boba", CLEAN, NOW - 60_000)?.xp, 0);
});

test("shift XP counts against the daily cap", () => {
  const nearCap = {
    ...freshState(),
    day: dayOf(NOW),
    dayXp: DAILY_XP_CAP - 10,
  };
  const r = applyShift(nearCap, "feeding", CLEAN, NOW);
  assert.ok(r);
  assert.equal(r.xp, 10);
  assert.equal(r.state.dayXp, DAILY_XP_CAP);
  // the shift is still worked, and the next one pays nothing today
  assert.equal(r.state.shifts.today, 1);
  const more = applyShift(r.state, "feeding", CLEAN, NOW + SHIFT_GAP_MS);
  assert.equal(more?.xp, 0);
  assert.equal(more?.state.shifts.today, 2);
});

test("a request that straddles midnight never moves the shift day backward", () => {
  const tomorrow = {
    ...freshState(),
    day: dayOf(NOW) + 1,
    dayXp: 4980,
    shifts: { day: dayOf(NOW) + 1, today: 0, worked: {} },
  };
  const r = applyShift(tomorrow, "barista", CLEAN, NOW);
  assert.ok(r);
  assert.equal(r.xp, 20);
  assert.equal(r.state.day, tomorrow.day);
  assert.equal(r.state.shifts.day, tomorrow.day);
});

test("a title is accepted only once its rank is earned", () => {
  const fresh = freshState();
  assert.equal(applyTitle(fresh, "street:2"), null);
  assert.equal(applyTitle(fresh, "nonsense"), null);
  assert.equal(applyTitle(fresh, "street:0")?.title, "street:0");
  const earned = { ...fresh, xp: { ...fresh.xp, street: 800 } };
  assert.equal(applyTitle(earned, "street:2")?.title, "street:2");
  assert.equal(applyTitle({ ...earned, title: "street:2" }, null)?.title, null);
});

test("progressionOf is a valid Progression: the server's claims", () => {
  const state = {
    ...freshState(),
    xp: { street: 5, fame: 6, hustle: 7 },
    city: { heist: 7 },
    events: { "y2k-night": 99 },
  };
  const p = progressionOf(state);
  assert.deepEqual(p.xp, state.xp);
  // the claims are the server's, so a client cannot clear or raise them
  assert.deepEqual(p.city, { heist: 7 });
  assert.deepEqual(p.events, { "y2k-night": 99 });
  assert.equal(p.version, 1);
});

test("a first-time account is seeded from its cloud save, once", () => {
  const save = createDefaultSave("Mango");
  save.progression.xp.fame = 300;
  save.visited = ["plaza"];
  save.bests = { bowling: 150 };
  save.progression.city = { chase: 4 };
  save.progression.events = { "y2k-night": 99 };
  save.challenges = { day: 5, done: ["bowling"] };
  save.shifts = { day: 5, today: 2, worked: { barista: 7 } };
  save.crime.stolen = { [SHOE]: "mall" };
  const state = seedState(save);
  assert.deepEqual(state.lifted, [SHOE]);
  assert.deepEqual(state.shifts, { day: 5, today: 2, worked: { barista: 7 } });
  assert.equal(state.shiftAt, 0);
  assert.deepEqual(state.city, { chase: 4 });
  assert.deepEqual(state.events, { "y2k-night": 99 });
  assert.deepEqual(state.challenges, { day: 5, done: ["bowling"] });
  assert.equal(state.xp.fame, 300);
  assert.deepEqual(state.visited, ["plaza"]);
  assert.deepEqual(state.bests, { bowling: 150 });
  assert.equal(state.dayXp, 0);
  assert.deepEqual(seedState(null), freshState());
});

const SHOE = itemsIn("shoes")[0]?.id ?? "";

test("lifting an item from a counter that sells it pays Street XP once", () => {
  const r = applyLift(freshState(), SHOE, "mall", NOW);
  assert.ok(r);
  assert.equal(r.ladder, "street");
  assert.equal(r.xp, LIFT_XP);
  assert.equal(r.state.xp.street, LIFT_XP);
  assert.equal(r.state.dayXp, LIFT_XP);
  assert.deepEqual(r.state.lifted, [SHOE]);
  // the same item again, even from another device, pays nothing
  const again = applyLift(r.state, SHOE, "mall", NOW + 1);
  assert.ok(again);
  assert.equal(again.xp, 0);
  assert.equal(again.state, r.state);
});

test("a lift of stock the counter doesn't sell is refused", () => {
  assert.equal(applyLift(freshState(), SHOE, "designer-boutique", NOW), null);
  assert.equal(applyLift(freshState(), SHOE, "bodega", NOW), null);
  assert.equal(applyLift(freshState(), "no-such-item", "mall", NOW), null);
});

test("lift XP counts against the daily cap, and the item is still claimed", () => {
  const full = { ...freshState(), day: dayOf(NOW), dayXp: DAILY_XP_CAP };
  const r = applyLift(full, SHOE, "mall", NOW);
  assert.ok(r);
  assert.equal(r.xp, 0);
  assert.deepEqual(r.state.lifted, [SHOE]);
});

test("a stored row parses; a damaged one is rejected", () => {
  const row = {
    street_xp: 1,
    fame_xp: 2,
    hustle_xp: 3,
    title: "street:0",
    visited: '["plaza","nowhere"]',
    bests: '{"bowling":150,"nope":1}',
    day: 20_000,
    day_xp: 40,
    city: '{"heist":7,"chase":-1,"nope":2}',
    events: '{"y2k-night":99,"nope":5,"disco-night":-1}',
    challenges: '{"day":20000,"done":["bowling","nope"]}',
    shifts: '{"day":20000,"today":2,"worked":{"barista":4,"nope":9}}',
    shift_at: 1_700_000_000_000,
    lifted: `["${SHOE}","${SHOE}","nope",7]`,
    rev: 3,
  };
  const parsed = parseProgressRow(row);
  assert.ok(parsed);
  assert.deepEqual(parsed.state.shifts, {
    day: 20000,
    today: 2,
    worked: { barista: 4 },
  });
  assert.equal(parsed.state.shiftAt, 1_700_000_000_000);
  assert.deepEqual(parsed.state.lifted, [SHOE]);
  assert.deepEqual(parsed.state.city, { heist: 7 });
  assert.deepEqual(parsed.state.events, { "y2k-night": 99 });
  assert.deepEqual(parsed.state.challenges, { day: 20000, done: ["bowling"] });
  assert.deepEqual(parsed.state.xp, { street: 1, fame: 2, hustle: 3 });
  assert.deepEqual(parsed.state.visited, ["plaza"]);
  assert.deepEqual(parsed.state.bests, { bowling: 150 });
  assert.equal(parsed.rev, 3);
  for (const bad of [
    null,
    { ...row, street_xp: -1 },
    { ...row, fame_xp: 1.5 },
    { ...row, day_xp: "x" },
    { ...row, rev: null },
  ])
    assert.equal(parseProgressRow(bad), null);
  // bad JSON columns fall back to empty rather than rejecting the account
  assert.deepEqual(
    parseProgressRow({ ...row, visited: "{", bests: "7" })?.state.visited,
    [],
  );
  assert.deepEqual(parseProgressRow({ ...row, city: "7" })?.state.city, {});
  assert.deepEqual(parseProgressRow({ ...row, shifts: "7" })?.state.shifts, {
    day: 0,
    today: 0,
    worked: {},
  });
  assert.equal(parseProgressRow({ ...row, shift_at: -5 }), null);
  assert.deepEqual(parseProgressRow({ ...row, lifted: "7" })?.state.lifted, []);
});

test("a guest's progress merges into an account, never below what it has", () => {
  const save = createDefaultSave("Mango");
  save.progression.xp = { street: 400, fame: 300, hustle: 0 };
  save.progression.title = "street:1";
  save.visited = ["plaza"];
  save.bests = { bowling: 150, "mini-golf": 3 };
  const account = {
    ...freshState(),
    xp: { street: 1000, fame: 0, hustle: 0 },
    visited: ["speedway" as const],
    bests: { bowling: 100, "mini-golf": 5 },
    day: 7,
    dayXp: 90,
  };
  const merged = importGuestProgress(account, save);
  // the larger of each ladder, not the sum: nothing is granted twice
  assert.deepEqual(merged.xp, { street: 1000, fame: 300, hustle: 0 });
  assert.deepEqual([...merged.visited].sort(), ["plaza", "speedway"]);
  // higher is better for bowling, lower for mini golf
  assert.deepEqual(merged.bests, { bowling: 150, "mini-golf": 3 });
  assert.equal(merged.title, "street:1");
  // the daily cap is untouched
  assert.equal(merged.day, 7);
  assert.equal(merged.dayXp, 90);
});

test("a guest import is capped per ladder and drops what isn't earned", () => {
  const save = createDefaultSave("Mango");
  save.progression.xp = { street: 5_000_000, fame: 0, hustle: 0 };
  save.progression.title = "fame:4";
  save.visited = ["plaza", "city"];
  save.bests = { bowling: 1e6 };
  const merged = importGuestProgress(freshState(), save);
  assert.equal(merged.xp.street, IMPORT_XP_CAP);
  // a title for a rank the capped XP didn't reach is dropped
  assert.equal(merged.title, null);
  // implausible bests are ignored
  assert.deepEqual(merged.bests, {});
});

test("a guest import that adds nothing returns the same state", () => {
  const state = freshState();
  assert.equal(importGuestProgress(state, createDefaultSave("Mango")), state);
});

test("an imported guest's city-event claim isn't paid again, and a newer one stays", () => {
  const at = heistMs(7, 20);
  const save = createDefaultSave("Mango");
  save.progression.xp.street = CITY_EVENT_XP.heist;
  save.progression.city = { heist: 7, chase: 3 };
  const account = { ...freshState(), city: { chase: 5 } };
  const merged = importGuestProgress(account, save);
  assert.deepEqual(merged.city, { heist: 7, chase: 5 });
  // the same live occurrence, joined again on the account, pays nothing
  assert.equal(applyCityEvent(merged, "heist", 7, at).xp, 0);
});

test("a walk-in venue's visit needs presence there; other places are claimed as before", () => {
  const venue = WALK_INS[0]?.venue;
  assert.ok(venue);
  assert.equal(visitVerified(venue, venue), true);
  assert.equal(visitVerified(venue, "city"), false);
  assert.equal(visitVerified(venue, undefined), false);
  assert.equal(visitVerified("plaza", undefined), true);
});

test("a patrol shift pays Street XP on the server", () => {
  const r = applyShift(freshState(), "patrol", CLEAN, NOW);
  assert.ok(r);
  assert.equal(r.ladder, "street");
  assert.equal(r.state.xp.street, r.xp);
  assert.equal(r.state.xp.hustle, 0);
  assert.equal(r.state.shifts.worked.patrol, 1);
});

test("fit-check accepts plausible scores, records the best, and pays no Fame XP", () => {
  assert.equal(isPlausibleScore("fit-check", 100), true);
  assert.equal(isPlausibleScore("fit-check", 1e4), false);

  const r = applyScore(freshState(), "fit-check", 100, NOW);
  assert.ok(r);
  assert.equal(r.grade, "S");
  assert.equal(r.ladder, "fame");
  assert.equal(r.xp, 0);
  assert.equal(r.capped, false);
  assert.equal(r.best, true);
  assert.equal(r.state.bests["fit-check"], 100);
  assert.equal(r.state.xp.fame, 0);
});

test("dance-battle and dance-duet record bests without paying Fame XP", () => {
  for (const game of ["dance-battle", "dance-duet"] as const) {
    assert.equal(isPlausibleScore(game, 100), true);
    assert.equal(isPlausibleScore(game, 1e4), false);
    const r = applyScore(freshState(), game, 100, NOW);
    assert.ok(r);
    assert.equal(r.grade, "S");
    assert.equal(r.ladder, "fame");
    assert.equal(r.xp, 0);
    assert.equal(r.best, true);
    assert.equal(r.state.bests[game], 100);
    assert.equal(r.state.xp.fame, 0);
  }
});

test("craft results pay Hustle XP and reject impossible scores", () => {
  const result = applyScore(freshState(), "crafting", 95, NOW);
  assert.ok(result);
  assert.equal(result.ladder, "hustle");
  assert.ok(result.state.xp.hustle > 0);
  for (const score of [69, 101, 95.5]) {
    assert.equal(applyScore(freshState(), "crafting", score, NOW), null);
  }
});

test("home cooking accepts only attainable grades and pays Hustle XP", () => {
  const state = freshState();
  const result = applyScore(state, "home-cooking", 100, NOW);
  assert.ok(result);
  assert.equal(result.ladder, "hustle");
  assert.ok(result.xp > 0);
  assert.equal(applyScore(state, "home-cooking", 99, NOW), null);
  assert.equal(applyScore(state, "home-cooking", 125, NOW), null);
});

test("pet show scores pay Fame and are bounded by the five cues", () => {
  const s = freshState();
  const result = applyScore(s, "pet-show", 100, NOW);
  assert.ok(result);
  assert.equal(result.ladder, "fame");
  assert.ok(result.xp > 0);
  assert.equal(applyScore(s, "pet-show", 101, NOW), null);
  assert.equal(applyScore(s, "pet-show", 99.5, NOW), null);
});

test("account hobby milestones derive fixed XP from a validated crop journal and pay each once", () => {
  const save = createDefaultSave("Mango Fan");
  save.farm.mastery.carrot = { harvests: 5, rare: 1 };
  const state = freshState();
  const first = applyHobbyMilestones(state, save);
  assert.equal(first.xp.hustle, 110);
  assert.equal(first.state.xp.hustle, 110);
  assert.deepEqual(first.state.hobbies, [
    "farm:carrot:1",
    "farm:carrot:5",
    "farm:carrot:rare",
  ]);
  const repeat = applyHobbyMilestones(first.state, save);
  assert.deepEqual(repeat.xp, {});
  assert.equal(repeat.state, first.state);
});

test("guest crop claims import with their XP and are never paid twice on signup", () => {
  const save = createDefaultSave("Mango Fan");
  save.farm.mastery.carrot = { harvests: 1, rare: 0 };
  save.progression.xp.hustle = 20;
  save.progression.hobbies = ["farm:carrot:1", "farm:tomato:15"];
  const imported = importGuestProgress(freshState(), save);
  assert.deepEqual(imported.hobbies, ["farm:carrot:1"]);
  assert.deepEqual(applyHobbyMilestones(imported, save).xp, {});
});

test("a city event pays only a player the server saw near it (#950)", () => {
  const now = heistMs(7, 20);
  const door: [number, number] = [-165, -16];
  const near = (dx: number): [number, number] => [door[0] + dx, door[1]];
  assert.equal(cityEventReachable("heist", 7, now, near(0)), true);
  assert.equal(cityEventReachable("heist", 7, now, near(49)), true);
  assert.equal(cityEventReachable("heist", 7, now, near(51)), false);
  // no accepted position, or the wrong occurrence, never pays
  assert.equal(cityEventReachable("heist", 7, now, null), false);
  assert.equal(cityEventReachable("heist", 8, now, near(0)), false);
  // long after the event and its join grace, nothing is reachable
  assert.equal(cityEventReachable("heist", 7, heistMs(7, 600), near(0)), false);
});

test("courier milestone reachability, ordering and merging enforce route traversal", () => {
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);
  const pickupAt = COURIER_PICKUPS[0].at;
  const dropAt = COURIER_DROPS[drop].at;

  assert.equal(courierPickupReachable(0, null), false);
  assert.equal(courierPickupReachable(-1, pickupAt), false);
  assert.equal(courierPickupReachable(COURIER_PICKUPS.length, pickupAt), false);
  assert.equal(
    courierPickupReachable(0, [
      pickupAt[0] + PICKUP_REACH + COURIER_OBSERVE_SLACK,
      pickupAt[1],
    ]),
    true,
  );
  assert.equal(
    courierPickupReachable(0, [
      pickupAt[0] + PICKUP_REACH + COURIER_OBSERVE_SLACK + 0.1,
      pickupAt[1],
    ]),
    false,
  );

  assert.equal(courierDropReachable(drop, null), false);
  assert.equal(courierDropReachable(-1, dropAt), false);
  assert.equal(courierDropReachable(COURIER_DROPS.length, dropAt), false);
  assert.equal(
    courierDropReachable(drop, [
      dropAt[0] + DROP_REACH + COURIER_OBSERVE_SLACK,
      dropAt[1],
    ]),
    true,
  );
  assert.equal(
    courierDropReachable(drop, [
      dropAt[0] + DROP_REACH + COURIER_OBSERVE_SLACK + 0.1,
      dropAt[1],
    ]),
    false,
  );

  const watch = {
    id: "c_0123456789abcdef",
    userId: "u_1",
    pickup: 0,
    drop,
    endsAt: NOW + 150_000,
    pickupObservedAt: null,
    dropObservedAt: null,
  };
  // Invalid or expired timestamps ignored.
  assert.equal(
    observeCourierPosition(watch, pickupAt[0], pickupAt[1], 0),
    null,
  );
  assert.equal(
    observeCourierPosition(
      watch,
      pickupAt[0],
      pickupAt[1],
      watch.endsAt + COURIER_SETTLE_GRACE_MS + 1,
    ),
    null,
  );
  // Drop before pickup ignored.
  assert.equal(observeCourierPosition(watch, dropAt[0], dropAt[1], NOW), null);
  // Pickup outside reach ignored.
  assert.equal(
    observeCourierPosition(watch, pickupAt[0] + 50, pickupAt[1], NOW),
    null,
  );
  // Valid pickup -> drop progression.
  const picked = observeCourierPosition(watch, pickupAt[0], pickupAt[1], NOW);
  assert.ok(picked);
  assert.equal(picked.milestone, "pickup");
  assert.equal(picked.observedAt, NOW);
  // Clock earlier than pickup cannot record drop.
  assert.equal(
    observeCourierPosition(picked.contract, dropAt[0], dropAt[1], NOW - 1),
    null,
  );
  const dropped = observeCourierPosition(
    picked.contract,
    dropAt[0],
    dropAt[1],
    NOW + 30_000,
  );
  assert.ok(dropped);
  assert.equal(dropped.milestone, "drop");
  assert.equal(dropped.observedAt, NOW + 30_000);
  // Duplicate observation does not overwrite timestamp.
  assert.equal(
    observeCourierPosition(
      dropped.contract,
      dropAt[0],
      dropAt[1],
      NOW + 40_000,
    ),
    null,
  );

  // mergeCourierMilestones keeps DB values and rejects invalid/out-of-order pending data.
  const baseContract = {
    id: watch.id,
    userId: "u_1",
    pickup: 0,
    drop,
    endsAt: watch.endsAt,
    status: "active" as const,
    health: null,
    xpAwarded: null,
    pickupObservedAt: null,
    dropObservedAt: null,
  };
  assert.equal(mergeCourierMilestones(baseContract), baseContract);
  const alreadyDone = { ...baseContract, status: "delivered" as const };
  assert.equal(
    mergeCourierMilestones(alreadyDone, { pickupObservedAt: NOW }),
    alreadyDone,
  );
  // Out-of-order drop without pickup is ignored.
  assert.equal(
    mergeCourierMilestones(baseContract, { dropObservedAt: NOW + 10_000 }),
    baseContract,
  );
  // Late drop beyond grace is ignored.
  assert.equal(
    mergeCourierMilestones(baseContract, {
      pickupObservedAt: NOW,
      dropObservedAt: watch.endsAt + COURIER_SETTLE_GRACE_MS + 1,
    }).dropObservedAt,
    null,
  );
  // Valid pending pickup + drop merged cleanly.
  const merged = mergeCourierMilestones(baseContract, {
    pickupObservedAt: NOW,
    dropObservedAt: NOW + 10_000,
  });
  assert.equal(merged.pickupObservedAt, NOW);
  assert.equal(merged.dropObservedAt, NOW + 10_000);
  // Existing DB timestamps win over pending overrides.
  const dbWins = mergeCourierMilestones(merged, {
    pickupObservedAt: NOW + 5000,
    dropObservedAt: NOW + 15_000,
  });
  assert.equal(dbWins, merged);
});

test("courier settlement validates outcome, health, milestones, expiry, daily cap and replay", () => {
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);
  const contract = {
    id: "c_0123456789abcdef",
    userId: "u_1",
    pickup: 0,
    drop,
    endsAt: NOW + 150_000,
    status: "active" as const,
    health: null,
    xpAwarded: null,
    pickupObservedAt: NOW,
    dropObservedAt: NOW + 10_000,
  };
  // Invalid outcome or health refused.
  assert.equal(
    applyCourierSettle(freshState(), contract, "delivered", -1, NOW),
    null,
  );
  assert.equal(
    applyCourierSettle(freshState(), contract, "delivered", 101, NOW),
    null,
  );
  assert.equal(
    applyCourierSettle(freshState(), contract, "delivered", 50.5, NOW),
    null,
  );

  // Missing pickup or drop before grace returns incomplete; after grace expires.
  const noPickup = { ...contract, pickupObservedAt: null };
  const noDrop = { ...contract, dropObservedAt: null };
  assert.deepEqual(
    applyCourierSettle(freshState(), noPickup, "delivered", 100, NOW + 1000),
    { incomplete: true },
  );
  assert.deepEqual(
    applyCourierSettle(freshState(), noDrop, "delivered", 100, NOW + 1000),
    { incomplete: true },
  );
  const expiredUnvisited = applyCourierSettle(
    freshState(),
    noDrop,
    "delivered",
    100,
    contract.endsAt + COURIER_SETTLE_GRACE_MS + 1,
  );
  assert.ok(expiredUnvisited && !("incomplete" in expiredUnvisited));
  assert.equal(expiredUnvisited.status, "expired");
  assert.equal(expiredUnvisited.xp, 0);

  // Corrupted milestone ordering refused.
  assert.equal(
    applyCourierSettle(
      freshState(),
      {
        ...contract,
        pickupObservedAt: NOW + 20_000,
        dropObservedAt: NOW + 10_000,
      },
      "delivered",
      100,
      NOW + 25_000,
    ),
    null,
  );

  // Delivered within window awards Street XP = floor(health / 2) under daily cap.
  const delivered = applyCourierSettle(
    freshState(),
    contract,
    "delivered",
    81,
    NOW + 10_000,
  );
  assert.ok(delivered && !("incomplete" in delivered));
  assert.equal(delivered.alreadySettled, false);
  assert.equal(delivered.status, "delivered");
  assert.equal(delivered.ladder, "street");
  assert.equal(delivered.xp, 40);
  assert.equal(delivered.state.xp.street, 40);
  assert.equal(delivered.state.dayXp, 40);

  // Delayed retry far past endsAt + grace still pays when dropObservedAt was on time.
  const delayed = applyCourierSettle(
    freshState(),
    { ...contract, dropObservedAt: contract.endsAt + COURIER_SETTLE_GRACE_MS },
    "delivered",
    100,
    contract.endsAt + COURIER_SETTLE_GRACE_MS + 600_000,
  );
  assert.ok(delayed && !("incomplete" in delayed));
  assert.equal(delayed.status, "delivered");
  assert.equal(delayed.xp, 50);

  // Drop observed past grace window settles as expired with 0 XP.
  const late = applyCourierSettle(
    freshState(),
    {
      ...contract,
      dropObservedAt: contract.endsAt + COURIER_SETTLE_GRACE_MS + 1,
    },
    "delivered",
    100,
    contract.endsAt + COURIER_SETTLE_GRACE_MS + 1,
  );
  assert.ok(late && !("incomplete" in late));
  assert.equal(late.status, "expired");
  assert.equal(late.xp, 0);
  assert.equal(late.state.xp.street, 0);

  // Zero-health delivery settles as delivered with 0 XP.
  const zero = applyCourierSettle(freshState(), contract, "delivered", 0, NOW);
  assert.ok(zero && !("incomplete" in zero));
  assert.equal(zero.status, "delivered");
  assert.equal(zero.xp, 0);

  // Failure outcomes settle with 0 XP even without route milestones.
  for (const reason of ["expired", "seized", "abandoned"] as const) {
    const failed = applyCourierSettle(freshState(), noDrop, reason, 80, NOW);
    assert.ok(failed && !("incomplete" in failed));
    assert.equal(failed.status, reason);
    assert.equal(failed.xp, 0);
  }

  // Daily XP cap limits award.
  const nearlyFull = {
    ...freshState(),
    day: dayOf(NOW),
    dayXp: DAILY_XP_CAP - 15,
  };
  const capped = applyCourierSettle(
    nearlyFull,
    contract,
    "delivered",
    100,
    NOW + 10_000,
  );
  assert.ok(capped && !("incomplete" in capped));
  assert.equal(capped.xp, 15);
  assert.equal(capped.state.dayXp, DAILY_XP_CAP);

  // Pre-0012 legacy contract (pickup: null) settles under the legacy deadline
  // rule so deploy never strands an in-flight run.
  const legacy = {
    ...contract,
    pickup: null,
    pickupObservedAt: null,
    dropObservedAt: null,
  };
  const legacyOk = applyCourierSettle(
    freshState(),
    legacy,
    "delivered",
    60,
    contract.endsAt + COURIER_SETTLE_GRACE_MS,
  );
  assert.ok(legacyOk && !("incomplete" in legacyOk));
  assert.equal(legacyOk.status, "delivered");
  assert.equal(legacyOk.xp, 30);
  const legacyLate = applyCourierSettle(
    freshState(),
    legacy,
    "delivered",
    60,
    contract.endsAt + COURIER_SETTLE_GRACE_MS + 1,
  );
  assert.ok(legacyLate && !("incomplete" in legacyLate));
  assert.equal(legacyLate.status, "expired");
  assert.equal(legacyLate.xp, 0);

  // Already-settled contract is an idempotent no-op.
  const settledContract = {
    ...contract,
    status: "delivered" as const,
    health: 81,
    xpAwarded: 40,
  };
  const replay = applyCourierSettle(
    delivered.state,
    settledContract,
    "delivered",
    100,
    NOW + 20_000,
  );
  assert.ok(replay && !("incomplete" in replay));
  assert.equal(replay.alreadySettled, true);
  assert.equal(replay.xp, 0);
  assert.equal(replay.state, delivered.state);

  // Contract row parser handles valid, legacy-null, and damaged rows.
  const row = {
    id: contract.id,
    user_id: "u_1",
    pickup_index: 0,
    drop_index: drop,
    ends_at: contract.endsAt,
    status: "active",
    health: null,
    xp_awarded: null,
    pickup_observed_at: NOW,
    drop_observed_at: NOW + 10_000,
  };
  assert.deepEqual(parseCourierContractRow(row), contract);
  assert.deepEqual(
    parseCourierContractRow({
      id: contract.id,
      user_id: "u_1",
      drop_index: drop,
      ends_at: contract.endsAt,
      status: "active",
      health: null,
      xp_awarded: null,
    }),
    {
      ...contract,
      pickup: null,
      pickupObservedAt: null,
      dropObservedAt: null,
    },
  );
  assert.equal(parseCourierContractRow(null), null);
  assert.equal(parseCourierContractRow({ ...row, id: "bad" }), null);
  assert.equal(parseCourierContractRow({ ...row, status: "unknown" }), null);
  assert.equal(parseCourierContractRow({ ...row, health: 150 }), null);
  assert.equal(parseCourierContractRow({ ...row, xp_awarded: -1 }), null);
  assert.equal(parseCourierContractRow({ ...row, pickup_index: 999 }), null);
  assert.equal(
    parseCourierContractRow({ ...row, pickup_observed_at: 0 }),
    null,
  );
  assert.equal(
    parseCourierContractRow({ ...row, drop_observed_at: NOW - 1 }),
    null,
  );
});

test("shift receipt row parsing and payload matching reject damaged or mismatched records", () => {
  const row = {
    user_id: "u_1",
    settlement_id: "s_0123456789abcdef",
    job: "patrol",
    right_count: TICKETS,
    tips: 5,
    ladder: "street",
    xp_awarded: 40,
    created_at: NOW,
  };
  const receipt = parseShiftReceiptRow(row);
  assert.deepEqual(receipt, {
    userId: "u_1",
    settlementId: "s_0123456789abcdef",
    job: "patrol",
    right: TICKETS,
    tips: 5,
    ladder: "street",
    xpAwarded: 40,
    createdAt: NOW,
  });
  assert.ok(receipt);
  assert.equal(
    matchesShiftReceipt(receipt, "patrol", { right: TICKETS, tips: 5 }),
    true,
  );
  assert.equal(
    matchesShiftReceipt(receipt, "barista", { right: TICKETS, tips: 5 }),
    false,
  );
  assert.equal(
    matchesShiftReceipt(receipt, "patrol", { right: TICKETS - 1, tips: 5 }),
    false,
  );
  assert.equal(
    matchesShiftReceipt(receipt, "patrol", { right: TICKETS, tips: 4 }),
    false,
  );
  for (const bad of [
    null,
    { ...row, user_id: "" },
    { ...row, settlement_id: "bad" },
    { ...row, job: "sushi" },
    { ...row, right_count: TICKETS + 1 },
    { ...row, tips: -1 },
    { ...row, ladder: "hustle" },
    { ...row, xp_awarded: -1 },
    { ...row, created_at: -1 },
  ])
    assert.equal(parseShiftReceiptRow(bad), null, JSON.stringify(bad));
});

test("live car meets are reachable at the active forecourt and pay Fame once", () => {
  const now = 17 * 15 * 60 * 1000;
  const meet = meetAt(now);
  const s = freshState();
  const joined = applyCityEvent(s, "car-meet", meet.slot, now);
  assert.equal(joined.xp, 20);
  assert.equal(joined.state.xp.fame, 20);
  assert.equal(applyCityEvent(joined.state, "car-meet", meet.slot, now).xp, 0);
  assert.equal(applyCityEvent(s, "car-meet", meet.slot + 1, now).xp, 0);
});

test("an imported guest's car-meet claim isn't paid again, and a newer one stays", () => {
  const now = 17 * 15 * 60 * 1000;
  const meet = meetAt(now);
  const save = createDefaultSave("Mango");
  save.progression.xp.fame = 20;
  save.progression.city = { "car-meet": meet.slot };
  const merged = importGuestProgress(freshState(), save);
  assert.equal(merged.city["car-meet"], meet.slot);
  assert.equal(applyCityEvent(merged, "car-meet", meet.slot, now).xp, 0);
  const newer = { ...freshState(), city: { "car-meet": meet.slot + 3 } };
  assert.equal(
    importGuestProgress(newer, save).city["car-meet"],
    meet.slot + 3,
  );
});

test("legacy guest journals block a repeat account reward for the same meet", () => {
  const now = 17 * 15 * 60 * 1000;
  const { slot } = meetAt(now);
  const save = createDefaultSave("Legacy Guest");
  save.carMeets = { slot, attended: 1 };
  save.progression.xp.fame = 20;
  const adopted = importGuestProgress(freshState(), save);
  assert.equal(applyCityEvent(adopted, "car-meet", slot, now).xp, 0);
});

test("a live account check-in needs a recorded parked car and an on-foot room pose", () => {
  const now = 17 * 15 * 60 * 1000;
  const meet = meetAt(now);
  const car = {
    id: "quill-lite",
    color: "#ff4fb3",
    yaw: 0,
    fuel: 1,
    at: meet.at,
  };
  const pose = { x: meet.at[0], z: meet.at[1], action: "idle" };
  assert.equal(parkedCarMeetReachable(meet.slot, now, pose, car), true);
  assert.equal(parkedCarMeetReachable(meet.slot, now, null, car), false);
  assert.equal(parkedCarMeetReachable(meet.slot, now, pose, null), false);
  assert.equal(
    parkedCarMeetReachable(meet.slot, now, { ...pose, action: "ride" }, car),
    false,
  );
  assert.equal(
    parkedCarMeetReachable(
      meet.slot,
      now,
      { ...pose, action: "c:ff4fb300quill-lite" },
      car,
    ),
    false,
  );
  assert.equal(
    parkedCarMeetReachable(meet.slot, now, { ...pose, x: pose.x + 9 }, car),
    false,
  );
  assert.equal(parkedCarMeetReachable(meet.slot + 1, now, pose, car), false);
});

test("accounts settle the first restored antique once across repeated uploads", () => {
  const save = createDefaultSave("Restorer");
  save.restoration = { stage: "finished", finish: "walnut" };
  const first = applyHobbyMilestones(freshState(), save);
  assert.deepEqual(first.xp, { hustle: 20 });
  assert.deepEqual(applyHobbyMilestones(first.state, save).xp, {});
  save.progression = {
    ...save.progression,
    xp: first.state.xp,
    hobbies: first.state.hobbies,
  };
  const imported = importGuestProgress(freshState(), save);
  assert.deepEqual(applyHobbyMilestones(imported, save).xp, {});
});

test("server deals contracts, validates selection, and pays a matching score bonus once", () => {
  const initial = freshState();
  assert.equal(
    applyContractAction(initial, { action: "accept", id: "bowling#1" }, NOW),
    null,
  );
  const opened = applyContractAction(initial, { action: "open" }, NOW);
  assert.ok(opened?.contracts);
  assert.equal(opened.contracts.board.contracts.length, 4);
  assert.strictEqual(
    applyContractAction(opened, { action: "open" }, NOW + 1),
    opened,
  );
  assert.equal(
    applyContractAction(opened, { action: "accept", id: "bogus" }, NOW),
    null,
  );
  const offer = opened.contracts.board.contracts[0];
  assert.ok(offer);
  const accepted = applyContractAction(
    opened,
    { action: "accept", id: offer.id },
    NOW,
  );
  assert.ok(accepted?.contracts);
  assert.equal(
    applyContractAction(accepted, { action: "accept", id: offer.id }, NOW),
    accepted,
  );
  const declined = applyContractAction(
    accepted,
    { action: "decline", id: offer.id },
    NOW,
  );
  assert.ok(declined?.contracts);
  assert.equal(declined.contracts.accepted, null);
  const score = PRIZE_TABLES[offer.game].grades[0];
  const stale = applyScore(accepted, offer.game, score, NOW, "stale");
  assert.ok(stale);
  assert.equal(stale.contract, undefined);
  assert.equal(stale.state.contracts?.accepted, offer.id);
  const done = applyScore(stale.state, offer.game, score, NOW, offer.id);
  assert.ok(done);
  assert.deepEqual(done.contract, {
    ladder: offer.ladder,
    xp: offer.xp.amount,
  });
  assert.equal(done.state.contracts?.accepted, null);
  assert.equal(done.state.contracts?.lastCompleted, offer.game);
  const replay = applyScore(done.state, offer.game, score, NOW, offer.id);
  assert.ok(replay);
  assert.equal(replay.contract, undefined);
  assert.equal(
    applyContractAction(done.state, { action: "decline", id: offer.id }, NOW),
    null,
  );
  const cap = applyScore(
    { ...accepted, day: dayOf(NOW), dayXp: DAILY_XP_CAP },
    offer.game,
    score,
    NOW,
    offer.id,
  );
  assert.ok(cap);
  assert.deepEqual(cap.contract, { ladder: offer.ladder, xp: 0 });
  const base = applyScore(accepted, offer.game, score, NOW);
  assert.ok(base);
  const partial = applyScore(
    { ...accepted, day: dayOf(NOW), dayXp: DAILY_XP_CAP - base.xp - 1 },
    offer.game,
    score,
    NOW,
    offer.id,
  );
  assert.ok(partial);
  assert.equal(partial.xp, base.xp);
  assert.deepEqual(partial.contract, { ladder: offer.ladder, xp: 1 });
  assert.equal(partial.capped, true);
});

// A finished clue chain uses the ordinary account milestone ledger, not client XP.
test("secret chain pays its known Fame milestone exactly once for an account", () => {
  const save = createDefaultSave("Mango");
  save.secretChains = {
    steps: { lantern: 4 },
    keepsakes: ["Brass lantern keepsake"],
  };
  const first = applyHobbyMilestones(freshState(), save);
  assert.equal(first.xp.fame, 50);
  assert.ok(first.state.hobbies.includes("secret:lantern"));
  assert.deepEqual(applyHobbyMilestones(first.state, save).xp, {});
});

test("each rotating pop-up pays its ladder once only while reachable and live", () => {
  for (const kind of POPUP_KINDS) {
    const slot = popupSlotFrom(kind, 1000);
    const now = (popupStart(slot) + 1) * 1000;
    const where = popupSite(slot).where;
    const first = applyCityEvent(freshState(), kind, slot, now);
    assert.equal(first.ladder, CITY_EVENT_LADDER[kind]);
    assert.equal(first.xp, CITY_EVENT_XP[kind]);
    assert.equal(applyCityEvent(first.state, kind, slot, now).xp, 0);
    assert.equal(applyCityEvent(freshState(), kind, slot, now + 600_000).xp, 0);
    assert.equal(cityEventReachable(kind, slot, now, where), true);
    assert.equal(cityEventReachable(kind, slot, now, [999, 999]), false);
    assert.equal(cityEventReachable(kind, slot, now + 600_000, where), false);
  }
});
