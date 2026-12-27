// Club nights: their weekly UTC schedule, no two sharing a club at once,
// countdowns to each night and its end, and a club playing its night.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CLUB_NIGHTS,
  eventSituation,
  formatWait,
  eventTrack,
  NIGHT_DECORS,
  nightOn,
  nightsAt,
  schedule,
} from "./events.ts";
import { djBank } from "../dialogue/dj.ts";
import { regularBank } from "../dialogue/regular.ts";
import { ROOMS } from "../core/rooms.ts";
import { isOneOf, must } from "../core/typed.ts";

const at = (iso: string) => Date.parse(iso);
const night = (id: string) => must(CLUB_NIGHTS.find((n) => n.id === id));

test("Y2K night runs Friday 23:00 to Saturday 05:00 UTC", () => {
  const y2k = night("y2k-night");
  assert.equal(nightOn(y2k, at("2026-10-23T22:59:00Z")), false);
  assert.equal(nightOn(y2k, at("2026-10-23T23:00:00Z")), true);
  assert.equal(nightOn(y2k, at("2026-10-24T04:59:00Z")), true);
  assert.equal(nightOn(y2k, at("2026-10-24T05:00:00Z")), false);
  // a Thursday at the same hour is chiptune's, not Y2K's
  assert.equal(nightOn(y2k, at("2026-10-22T23:30:00Z")), false);
});

test("Latin night comes twice a week, Wednesday and Saturday", () => {
  const latin = night("latin-night");
  assert.equal(nightOn(latin, at("2026-10-21T23:30:00Z")), true);
  assert.equal(nightOn(latin, at("2026-10-24T23:30:00Z")), true);
  assert.equal(nightOn(latin, at("2026-10-25T23:30:00Z")), false);
});

test("no two nights share a club at the same time", () => {
  for (let h = 0; h < 7 * 24; h++) {
    const t = at("2026-10-18T00:30:00Z") + h * 3_600_000;
    const seen = new Set<string>();
    for (const n of CLUB_NIGHTS)
      if (nightOn(n, t))
        for (const c of n.clubs) {
          assert.ok(!seen.has(c), `${c} double-booked at hour ${h}`);
          seen.add(c);
        }
  }
});

test("the schedule counts down to each night, and down to its end once on", () => {
  // Thursday 21:00 UTC: chiptune in 2 h; Y2K a day and 2 h out
  const rows = schedule(at("2026-10-22T21:00:00Z"));
  const chip = must(rows.find((r) => r.id === "chiptune-night"));
  assert.deepEqual([chip.on, chip.inMs], [false, 2 * 3_600_000]);
  const y2k = must(rows.find((r) => r.id === "y2k-night"));
  assert.equal(y2k.inMs, 26 * 3_600_000);
  // soonest first
  assert.equal(rows[0]?.id, "chiptune-night");
  // during it: on, with the time left
  const on = must(
    schedule(at("2026-10-23T01:00:00Z")).find((r) => r.id === "chiptune-night"),
  );
  assert.deepEqual([on.on, on.inMs, on.leftMs], [true, 0, 4 * 3_600_000]);
});

test("a club on its night plays the night's music and NPCs talk about it", () => {
  const friday = at("2026-10-23T23:30:00Z");
  assert.deepEqual(
    nightsAt("pulse", friday).map((n) => n.id),
    ["y2k-night"],
  );
  assert.equal(eventTrack("pulse", friday), "sugar-rush-pop");
  assert.equal(eventSituation("pulse", friday, false), "event-y2k-night");
  // a room that isn't in on it: nothing
  assert.equal(eventTrack("ice-rink", friday), null);
  assert.equal(eventSituation("ice-rink", friday, false), null);
  // Pride night (its own quick cycle) wins in a Pride club
  assert.equal(eventSituation("pulse", friday, true), "event-pride-night");
});

test("waits read as days and hours, hours and minutes, or minutes", () => {
  const m = 60_000;
  assert.equal(formatWait(2 * 1440 * m + 3 * 60 * m + 40 * m), "2d 3h");
  assert.equal(formatWait(3 * 60 * m + 12 * m), "3h 12m");
  assert.equal(formatWait(12 * m + 30_000), "13m");
  assert.equal(formatWait(10_000), "1m");
  assert.equal(formatWait(0), "now");
});

test("every evening of the week has several club nights", () => {
  assert.ok(CLUB_NIGHTS.length >= 15, `${CLUB_NIGHTS.length} nights`);
  for (let day = 0; day < 7; day++)
    assert.ok(
      CLUB_NIGHTS.filter((n) => n.days.includes(day)).length >= 2,
      `day ${day}`,
    );
});

test("on every night, the regulars and the DJ have plenty to say about it", () => {
  for (const n of CLUB_NIGHTS)
    for (const bank of [regularBank, djBank])
      assert.ok(
        (bank[n.situation]?.length ?? 0) >= 10,
        `${n.id}: ${bank[n.situation]?.length ?? 0} lines`,
      );
});

test("thirty-six nights, spread over the week, each with its own situation and a known venue", () => {
  assert.ok(CLUB_NIGHTS.length >= 36, `${CLUB_NIGHTS.length} nights`);
  assert.equal(new Set(CLUB_NIGHTS.map((n) => n.id)).size, CLUB_NIGHTS.length);
  assert.equal(
    new Set(CLUB_NIGHTS.map((n) => n.situation)).size,
    CLUB_NIGHTS.length,
  );
  assert.equal(
    new Set(CLUB_NIGHTS.map((n) => n.label)).size,
    CLUB_NIGHTS.length,
  );
  for (const n of CLUB_NIGHTS) {
    assert.ok(n.clubs.length >= 1, n.id);
    for (const c of n.clubs) assert.ok(ROOMS[c], `${n.id}: no room ${c}`);
    assert.match(n.color, /^#[0-9a-f]{6}$/, n.id);
    assert.equal(n.situation, `event-${n.id}`, n.id);
  }
  // every day of the week has four or more
  for (let day = 0; day < 7; day++)
    assert.ok(
      CLUB_NIGHTS.filter((n) => n.days.includes(day)).length >= 4,
      `day ${day}`,
    );
});

test("the new nights change their rooms: decor, light and music", () => {
  const added = CLUB_NIGHTS.slice(18);
  assert.ok(added.length >= 15, `${added.length} new nights`);
  const decors = new Set<string>();
  for (const n of added) {
    assert.ok(n.decor, `${n.id} has no decor`);
    assert.ok(isOneOf(NIGHT_DECORS, n.decor));
    decors.add(n.decor);
  }
  // not one look repeated for every night
  assert.ok(decors.size >= 10, `${decors.size} decors`);
  // and not every night plays the same record
  assert.ok(new Set(added.map((n) => n.track)).size >= 5);
});

test("drag brunch is a daytime show: Sunday 16:00 to 20:00 UTC, over before the night's start", () => {
  const brunch = night("drag-brunch");
  assert.equal(nightOn(brunch, at("2026-10-25T15:59:00Z")), false);
  assert.equal(nightOn(brunch, at("2026-10-25T16:00:00Z")), true);
  assert.equal(nightOn(brunch, at("2026-10-25T19:59:00Z")), true);
  assert.equal(nightOn(brunch, at("2026-10-25T20:00:00Z")), false);
  assert.equal(nightOn(brunch, at("2026-10-26T01:00:00Z")), false);
  // its countdown counts to 16:00, and to 20:00 once on
  const before = must(
    schedule(at("2026-10-25T10:00:00Z")).find((r) => r.id === "drag-brunch"),
  );
  assert.equal(before.inMs, 6 * 3_600_000);
  const on = must(
    schedule(at("2026-10-25T17:00:00Z")).find((r) => r.id === "drag-brunch"),
  );
  assert.equal(on.leftMs, 3 * 3_600_000);
});

test("the sapphic speed-friending is at the Violet Hour, the sapphic bar", () => {
  assert.deepEqual(night("speed-friending").clubs, ["violet-hour"]);
});
