// Marina Derby rules: weekly UTC schedule (including week wrap, year end and
// midnight-straddling helper checks), stable window ids, seeded NPC field,
// placing with ties to the player, idempotent entry, last-call and grace
// periods, single payout, trophy latch before pruning, and save validation.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONTEST_HISTORY,
  CONTESTS,
  DERBY_FEE,
  DERBY_GRACE_MS,
  DERBY_LAST_CALL_MS,
  DERBY_PRIZES,
  DERBY_SHOWED_UP,
  activeWindow,
  canEnterContest,
  cleanContests,
  contestOn,
  contestSchedule,
  contestWindowId,
  enterContest,
  fieldFor,
  formatWindowId,
  hasDerbyTrophy,
  isContestId,
  placing,
  recordContestCatch,
  slotWindowAt,
  type ContestsSave,
} from "./contests.ts";
import { DAY, HOUR, WEEK, intoWeek } from "./events.ts";

const at = (iso: string) => Date.parse(iso);
const emptyContests = (): ContestsSave => ({ windows: {}, trophy: false });

test("events.ts exports DAY, WEEK, HOUR, and intoWeek accurately", () => {
  assert.equal(HOUR, 3_600_000);
  assert.equal(DAY, 24 * HOUR);
  assert.equal(WEEK, 7 * DAY);
  // 2026-12-20 is a Sunday
  assert.equal(intoWeek(at("2026-12-20T00:00:00Z")), 0);
  assert.equal(intoWeek(at("2026-12-21T02:30:00Z")), DAY + 2.5 * HOUR);
  // Saturday 23:59:59Z is 1 second before week wrap
  assert.equal(intoWeek(at("2026-12-19T23:59:59Z")), WEEK - 1000);
});

test("derby constants match the cozy-loop spec", () => {
  assert.equal(CONTEST_HISTORY, 8);
  assert.equal(DERBY_FEE, 10);
  assert.equal(DERBY_LAST_CALL_MS, 3 * 60_000);
  assert.equal(DERBY_GRACE_MS, 3 * 60_000);
  assert.deepEqual(DERBY_PRIZES, [120, 60, 30]);
  assert.equal(DERBY_SHOWED_UP, 5);
  assert.equal(isContestId("marina-derby"), true);
  assert.equal(isContestId("nope"), false);
  assert.equal(isContestId(null), false);
  assert.equal(CONTESTS[0]?.where, "at Starboard Marina");
});

test("Marina Derby runs Sat 16:00, Sun 22:00, and Wed 02:00 UTC for one hour", () => {
  // Saturday 2026-12-19 16:00-17:00 UTC
  assert.equal(contestOn("marina-derby", at("2026-12-19T15:59:59Z")), false);
  assert.equal(contestOn("marina-derby", at("2026-12-19T16:00:00Z")), true);
  assert.equal(contestOn("marina-derby", at("2026-12-19T16:59:59Z")), true);
  assert.equal(contestOn("marina-derby", at("2026-12-19T17:00:00Z")), false);

  // Sunday 2026-12-20 22:00-23:00 UTC
  assert.equal(contestOn("marina-derby", at("2026-12-20T21:59:59Z")), false);
  assert.equal(contestOn("marina-derby", at("2026-12-20T22:00:00Z")), true);
  assert.equal(contestOn("marina-derby", at("2026-12-20T22:59:59Z")), true);
  assert.equal(contestOn("marina-derby", at("2026-12-20T23:00:00Z")), false);

  // Wednesday 2026-12-23 02:00-03:00 UTC
  assert.equal(contestOn("marina-derby", at("2026-12-23T01:59:59Z")), false);
  assert.equal(contestOn("marina-derby", at("2026-12-23T02:00:00Z")), true);
  assert.equal(contestOn("marina-derby", at("2026-12-23T02:59:59Z")), true);
  assert.equal(contestOn("marina-derby", at("2026-12-23T03:00:00Z")), false);

  // Non-finite timestamps are never active
  assert.equal(contestOn("marina-derby", Number.NaN), false);
  assert.equal(activeWindow("marina-derby", Number.POSITIVE_INFINITY), null);
});

test("week wrap (Sunday into Monday), year end, and midnight-straddling windows resolve cleanly", () => {
  // Sunday 2026-12-27 23:30 UTC -> next derby is Wednesday 2026-12-30 02:00 UTC (50.5 h)
  const sunLate = at("2026-12-27T23:30:00Z");
  const rowsSun = contestSchedule(sunLate);
  assert.equal(rowsSun.length, 1);
  assert.equal(rowsSun[0]?.on, false);
  assert.equal(rowsSun[0]?.inMs, 50.5 * HOUR);
  assert.equal(rowsSun[0]?.leftMs, 0);

  // Year end: Thursday 2026-12-31 23:30 UTC -> next derby is Saturday 2027-01-02 16:00 UTC (40.5 h)
  const nye = at("2026-12-31T23:30:00Z");
  const rowsNye = contestSchedule(nye);
  assert.equal(rowsNye[0]?.on, false);
  assert.equal(rowsNye[0]?.inMs, 40.5 * HOUR);
  assert.equal(
    contestWindowId("marina-derby", at("2027-01-02T16:15:00Z")),
    "marina-derby:2027-01-02T16Z",
  );

  // Active schedule row reports on=true, inMs=0, and exact leftMs
  const activeRows = contestSchedule(at("2026-12-19T16:20:00Z"));
  assert.equal(activeRows[0]?.on, true);
  assert.equal(activeRows[0]?.inMs, 0);
  assert.equal(activeRows[0]?.leftMs, 40 * 60_000);

  // Helper check: window straddling midnight UTC and Sat->Sun week wrap
  const overnight = [{ day: 6, startHour: 23, hours: 2 }];
  const satNight = slotWindowAt(overnight, at("2026-12-26T23:30:00Z"));
  const sunMorning = slotWindowAt(overnight, at("2026-12-27T00:30:00Z"));
  assert.deepEqual(satNight, {
    startMs: at("2026-12-26T23:00:00Z"),
    endMs: at("2026-12-27T01:00:00Z"),
  });
  assert.deepEqual(sunMorning, satNight);
  assert.equal(slotWindowAt(overnight, at("2026-12-27T01:00:00Z")), null);

  // Helper check: window straddling year-end midnight (2026-12-31T23Z -> 2027-01-01T01Z)
  const yearWrap = [{ day: 4, startHour: 23, hours: 2 }];
  const dec31 = slotWindowAt(yearWrap, at("2026-12-31T23:45:00Z"));
  const jan1 = slotWindowAt(yearWrap, at("2027-01-01T00:15:00Z"));
  assert.deepEqual(dec31, {
    startMs: at("2026-12-31T23:00:00Z"),
    endMs: at("2027-01-01T01:00:00Z"),
  });
  assert.deepEqual(jan1, dec31);
  assert.equal(
    formatWindowId("marina-derby", jan1.startMs),
    "marina-derby:2026-12-31T23Z",
  );
});

test("contestWindowId is stable across an active occurrence and null when closed", () => {
  assert.equal(
    contestWindowId("marina-derby", at("2026-12-19T16:00:00Z")),
    "marina-derby:2026-12-19T16Z",
  );
  assert.equal(
    contestWindowId("marina-derby", at("2026-12-19T16:59:59Z")),
    "marina-derby:2026-12-19T16Z",
  );
  assert.equal(
    contestWindowId("marina-derby", at("2026-12-19T17:00:00Z")),
    null,
  );
});

test("fieldFor is deterministic per windowId, spans 4-28 kg, and 40 kg always wins", () => {
  const id = "marina-derby:2026-12-19T16Z";
  const a = fieldFor(id);
  const b = fieldFor(id);
  assert.equal(a.length, 5);
  assert.deepEqual(a, b);
  // Distinct names, sorted descending by kg
  assert.equal(new Set(a.map((entry) => entry.name)).size, 5);
  for (let i = 1; i < a.length; i++) {
    assert.ok(a[i - 1].kg >= a[i].kg, "field should be sorted descending");
  }

  let leadersInRange = 0;
  const samples = 200;
  for (let i = 0; i < samples; i++) {
    const field = fieldFor(
      `marina-derby:2026-01-${String(i + 1).padStart(3, "0")}T16Z`,
    );
    for (const angler of field) {
      assert.ok(
        angler.kg >= 4 && angler.kg <= 28,
        `${angler.name}: ${angler.kg} out of [4, 28]`,
      );
    }
    const leader = field[0].kg;
    if (leader >= 12 && leader <= 24) leadersInRange++;
    // A 40 kg marlin trip always places 1st
    assert.equal(placing(40, field), 1);
  }
  // Leader is usually between 12 and 24 kg
  assert.ok(
    leadersInRange >= samples * 0.65,
    `only ${leadersInRange}/${samples} leaders in 12..24 kg`,
  );
});

test("placing ranks 1-based and gives ties to the player", () => {
  const field = [
    { name: "A", kg: 20 },
    { name: "B", kg: 15 },
    { name: "C", kg: 12 },
    { name: "D", kg: 8 },
    { name: "E", kg: 5 },
  ];
  assert.equal(placing(25, field), 1);
  assert.equal(placing(20, field), 1);
  assert.equal(placing(19.9, field), 2);
  assert.equal(placing(15, field), 2);
  assert.equal(placing(12, field), 3);
  assert.equal(placing(8, field), 4);
  assert.equal(placing(5, field), 5);
  assert.equal(placing(4.9, field), 6);
  assert.equal(placing(0, field), 6);
});

test("canEnterContest blocks closed windows, last 3 minutes, and already-entered windows", () => {
  const base = emptyContests();
  // Before open
  assert.equal(
    canEnterContest(base, "marina-derby", at("2026-12-19T15:59:59Z")),
    false,
  );
  // Open with plenty of time
  assert.equal(
    canEnterContest(base, "marina-derby", at("2026-12-19T16:00:00Z")),
    true,
  );
  // Just before last call (3m 1ms left)
  assert.equal(
    canEnterContest(base, "marina-derby", at("2026-12-19T16:56:59.999Z")),
    true,
  );
  // Exactly at last call (3m 0s left) and after
  assert.equal(
    canEnterContest(base, "marina-derby", at("2026-12-19T16:57:00Z")),
    false,
  );
  assert.equal(
    canEnterContest(base, "marina-derby", at("2026-12-19T16:59:00Z")),
    false,
  );
  // Already entered (with or without catch)
  const entered = enterContest(base, "marina-derby:2026-12-19T16Z");
  assert.equal(
    canEnterContest(entered, "marina-derby", at("2026-12-19T16:10:00Z")),
    false,
  );
});

test("enterContest is idempotent and never resets an existing record or kg", () => {
  const id = "marina-derby:2026-12-19T16Z";
  const base = emptyContests();
  const entered = enterContest(base, id);
  assert.notEqual(entered, base);
  assert.deepEqual(entered.windows[id], { entered: true, kg: null });

  // Second enter returns the exact same reference
  assert.equal(enterContest(entered, id), entered);

  // Invalid window ids leave state unchanged
  assert.equal(enterContest(base, ""), base);
  assert.equal(enterContest(base, "x".repeat(65)), base);

  // Enter after a recorded catch leaves kg intact and returns same reference
  const done: ContestsSave = {
    windows: { [id]: { entered: true, kg: 18.4 } },
    trophy: false,
  };
  assert.equal(enterContest(done, id), done);
  assert.equal(done.windows[id].kg, 18.4);
});

test("recordContestCatch enforces grace period, pays podium + showed-up once, and latches trophy before pruning", () => {
  const winStart = at("2026-12-19T16:00:00Z");
  const winEnd = at("2026-12-19T17:00:00Z");
  const winId = "marina-derby:2026-12-19T16Z";
  const field = fieldFor(winId);

  const entered = enterContest(emptyContests(), winId);

  // Not entered -> null
  assert.equal(
    recordContestCatch(
      emptyContests(),
      "marina-derby",
      winStart + 1000,
      winStart + 60_000,
      40,
    ),
    null,
  );
  // Negative or non-finite kg -> null
  assert.equal(
    recordContestCatch(
      entered,
      "marina-derby",
      winStart + 1000,
      winStart + 60_000,
      -1,
    ),
    null,
  );
  assert.equal(
    recordContestCatch(
      entered,
      "marina-derby",
      winStart + 1000,
      winStart + 60_000,
      Number.NaN,
    ),
    null,
  );
  // Started outside window -> null
  assert.equal(
    recordContestCatch(
      entered,
      "marina-derby",
      winStart - 1,
      winStart + 60_000,
      40,
    ),
    null,
  );
  // Finished before started -> null
  assert.equal(
    recordContestCatch(
      entered,
      "marina-derby",
      winStart + 60_000,
      winStart + 59_000,
      40,
    ),
    null,
  );
  // Finished past grace period -> null
  assert.equal(
    recordContestCatch(
      entered,
      "marina-derby",
      winEnd - 30_000,
      winEnd + DERBY_GRACE_MS + 1,
      40,
    ),
    null,
  );

  // Finished exactly at grace boundary counts (win pays 120 + 5 = 125 and latches trophy)
  const won = recordContestCatch(
    entered,
    "marina-derby",
    winEnd - 30_000,
    winEnd + DERBY_GRACE_MS,
    40,
  );
  assert.ok(won);
  assert.equal(won.windowId, winId);
  assert.equal(won.place, 1);
  assert.equal(won.coins, 125);
  assert.equal(hasDerbyTrophy(won.contests), true);
  assert.deepEqual(won.contests.windows[winId], { entered: true, kg: 40 });

  // Re-recording the same window returns null (never pays twice)
  assert.equal(
    recordContestCatch(
      won.contests,
      "marina-derby",
      winStart + 10_000,
      winStart + 50_000,
      40,
    ),
    null,
  );

  // 2nd pays 65, 3rd pays 35, 4th-6th pay 5
  const checkPlace = (
    kg: number,
    expectedPlace: number,
    expectedCoins: number,
  ) => {
    const res = recordContestCatch(
      entered,
      "marina-derby",
      winStart + 10_000,
      winStart + 50_000,
      kg,
    );
    assert.ok(res);
    assert.equal(res.place, expectedPlace);
    assert.equal(res.coins, expectedCoins);
  };
  checkPlace(field[1].kg, 2, 65);
  checkPlace(field[2].kg, 3, 35);
  checkPlace(field[3].kg, 4, 5);
  checkPlace(0, 6, 5);

  // Winning an old window latches trophy BEFORE pruning past CONTEST_HISTORY (8)
  const filled: Record<string, { entered: boolean; kg: number | null }> = {};
  for (let i = 1; i <= 8; i++) {
    filled[`marina-derby:2026-12-${String(20 + i).padStart(2, "0")}T16Z`] = {
      entered: true,
      kg: 10,
    };
  }
  const olderWin = recordContestCatch(
    {
      windows: { ...filled, [winId]: { entered: true, kg: null } },
      trophy: false,
    },
    "marina-derby",
    winStart + 1000,
    winStart + 60_000,
    40,
  );
  assert.ok(olderWin);
  assert.equal(olderWin.place, 1);
  assert.equal(Object.keys(olderWin.contests.windows).length, CONTEST_HISTORY);
  assert.equal(winId in olderWin.contests.windows, false);
  assert.equal(hasDerbyTrophy(olderWin.contests), true);
});

test("cleanContests drops malformed entries and prunes oldest windows past 8", () => {
  assert.deepEqual(cleanContests(null), { windows: {}, trophy: false });
  assert.deepEqual(
    cleanContests({
      windows: {
        "": { entered: true, kg: 1 },
        ["a".repeat(65)]: { entered: true, kg: 1 },
        badEntered: { entered: 1, kg: 2 },
        badKg: { entered: true, kg: -1 },
        nanKg: { entered: true, kg: Number.NaN },
        valid: { entered: true, kg: 12.5 },
      },
      trophy: true,
    }),
    { windows: { valid: { entered: true, kg: 12.5 } }, trophy: true },
  );
});
