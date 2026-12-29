// Service hours and full shift lifecycle for order sessions (contest vs job).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_TIP,
  ORDER_POINTS,
  TICKETS,
  ticket,
  type Station,
} from "../../../game/economy/orders.ts";
import { setDevHour } from "../../city/weather/daylight.ts";
import { answerCook, cookOff } from "../../net/cookOff.ts";
import { prizeDesk } from "../../ui/state/prizeDesk.ts";
import { shiftDesk } from "../../ui/state/shiftDesk.ts";
import { cookOffSession as session } from "../shops/food/cookOffSession.ts";
import { createOrderSession } from "./orderSession.ts";

const TEST_STATION: Station = {
  ingredients: [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
  ],
  menu: [
    { name: "Solo", recipe: ["a"] },
    { name: "Pair", recipe: ["a", "b"] },
  ],
};

function resetDesks() {
  prizeDesk.set({ pending: null });
  shiftDesk.set({ pending: null, slip: null });
}

test("a cook-off accepted before closing can start after closing", (t) => {
  t.after(() => {
    setDevHour(null);
    session.leave();
    cookOff.set({ invite: null, match: null, note: "" });
    resetDesks();
  });
  setDevHour(22.9);
  // The relay recorded an accepted match during the service window.
  cookOff.set({
    match: { id: "rival", name: "Rival", seed: 42, theirs: null },
  });
  setDevHour(23);
  session.start(100, 10);
  assert.equal(session.store.get().on, false);
  session.start(100, 42);
  assert.equal(session.store.get().on, true);
  assert.equal(session.store.get().shift.seed, 42);
  session.leave();
  cookOff.set({ match: null });
  session.start(100, 42);
  assert.equal(session.store.get().on, false);
  cookOff.set({ invite: { id: "rival", name: "Rival", seed: 43 } });
  answerCook(true);
  assert.equal(cookOff.get().match, null);
  assert.equal(cookOff.get().invite, null);
});

test("contest shift pours, empties, serves tickets, and awards prize without clocking out a job", (t) => {
  const contest = createOrderSession(TEST_STATION, "cook-off");
  t.after(() => {
    contest.leave();
    resetDesks();
  });
  resetDesks();
  assert.equal(contest.job, null);

  // handOver is a no-op before a shift starts
  contest.handOver(1000);
  assert.equal(contest.store.get().shift.served, 0);

  shiftDesk.set({
    slip: {
      job: "barista",
      coins: 10,
      xp: 5,
      clean: false,
      slow: false,
      night: false,
      promotion: null,
      bonus: 0,
    },
  });
  contest.start(1000, 7);
  assert.equal(shiftDesk.get().slip, null);

  // add / empty cup manipulation and ignoring unknown ingredients
  contest.add("nope");
  assert.deepEqual(contest.store.get().shift.cup, []);
  contest.add("a");
  assert.deepEqual(contest.store.get().shift.cup, ["a"]);
  contest.empty();
  assert.deepEqual(contest.store.get().shift.cup, []);

  // serve first ticket wrong -> no tip, no payout yet
  const firstTicket = ticket(TEST_STATION, 7, 0);
  contest.handOver(1000);
  assert.deepEqual(contest.store.get().last, {
    name: firstTicket.name,
    right: false,
    tip: 0,
    shift: contest.store.get().shift,
  });
  assert.equal(prizeDesk.get().pending, null);
  assert.equal(shiftDesk.get().pending, null);

  // serve remaining tickets accurately and instantly for full tip
  const now = 1000;
  for (let i = 1; i < TICKETS; i++) {
    const order = ticket(TEST_STATION, 7, i);
    for (const id of order.recipe) contest.add(id);
    contest.handOver(now);
  }
  const expectedScore = (TICKETS - 1) * (ORDER_POINTS + MAX_TIP);
  assert.deepEqual(prizeDesk.get().pending, {
    game: "cook-off",
    score: expectedScore,
  });
  assert.equal(shiftDesk.get().pending, null);

  // extra handOver after shiftOver is ignored
  prizeDesk.set({ pending: null });
  contest.handOver(now + 100);
  assert.equal(contest.store.get().shift.served, TICKETS);
  assert.equal(prizeDesk.get().pending, null);
});

test("workplace job shift awards both the prize and shiftDesk clock-out payload", (t) => {
  const jobSession = createOrderSession(
    TEST_STATION,
    "barista",
    "kamayan-hall",
  );
  t.after(() => {
    setDevHour(null);
    jobSession.leave();
    resetDesks();
  });
  resetDesks();
  assert.equal(jobSession.job, "barista");

  // closed service with default admitted callback denies entry
  setDevHour(23);
  jobSession.start(0, 1);
  assert.equal(jobSession.store.get().on, false);

  setDevHour(12);
  jobSession.start(0);
  const seed = jobSession.store.get().shift.seed;
  for (let i = 0; i < TICKETS; i++) {
    const order = ticket(TEST_STATION, seed, i);
    for (const id of order.recipe) jobSession.add(id);
    jobSession.handOver(0);
  }
  assert.deepEqual(prizeDesk.get().pending, {
    game: "barista",
    score: TICKETS * (ORDER_POINTS + MAX_TIP),
  });
  assert.deepEqual(shiftDesk.get().pending, {
    job: "barista",
    result: { right: TICKETS, tips: TICKETS * MAX_TIP },
  });
});

test("order session fires lifecycle audio callbacks and ignores closed starts or unknown ingredients", (t) => {
  const seen: string[] = [];
  const hooked = createOrderSession(
    TEST_STATION,
    "barista",
    "espresso-lab",
    undefined,
    {
      onStart: () => seen.push("start"),
      onAdd: (id) => seen.push(`add:${id}`),
      onEmpty: () => seen.push("empty"),
      onServe: ({ right, over }) => seen.push(`serve:${right}:${over}`),
      onLeave: () => seen.push("leave"),
    },
  );
  t.after(() => {
    setDevHour(null);
    hooked.leave();
    resetDesks();
  });
  resetDesks();

  setDevHour(23);
  hooked.start(0, 1);
  assert.deepEqual(seen, []);

  setDevHour(12);
  hooked.start(0, 1);
  hooked.add("nope");
  hooked.add("a");
  hooked.empty();
  hooked.handOver(0);
  const seed = hooked.store.get().shift.seed;
  for (let i = 1; i < TICKETS; i++) {
    const order = ticket(TEST_STATION, seed, i);
    for (const id of order.recipe) hooked.add(id);
    hooked.handOver(0);
  }
  hooked.leave();
  assert.equal(seen[0], "start");
  assert.equal(seen[1], "add:a");
  assert.equal(seen[2], "empty");
  assert.equal(seen[3], "serve:false:false");
  assert.equal(seen.at(-2), "serve:true:true");
  assert.equal(seen.at(-1), "leave");
});
