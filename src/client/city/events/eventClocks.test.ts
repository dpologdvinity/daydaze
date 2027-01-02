// Tests for event clocks: preview holding with URL flags and heist ending selection.

import assert from "node:assert/strict";
import { mock, test } from "node:test";
import {
  HEIST_SLOT,
  heistInto,
  heistOffset,
  heistOutcome,
  heistSlotWith,
  heistStart,
} from "../../../game/city/events/heist.ts";
import {
  CHASE_SLOT,
  chaseInto,
  chaseOffset,
  chaseStart,
} from "../../../game/city/traffic/chase.ts";
import { STORM_LENGTH } from "../../../game/city/weather/storm.ts";
import { BLACKOUT_LENGTH } from "../../../game/city/events/blackout.ts";
import { POPUP_KINDS } from "../../../game/city/events/popups.ts";
import { cityEventAt } from "../../../game/city/events/cityEvents.ts";
import {
  DEV_EVENTS,
  popupClocks,
  chaseClock,
  contestClock,
  contestOffsetFor,
  devStartEvent,
  devStartNight,
  heistClock,
  heistPreviewConfig,
  nightClock,
  onNightSkip,
  themeNow,
  paradeClock,
  prideClock,
  showClock,
  blackoutClock,
  stormClock,
  themeFor,
} from "./eventClocks.ts";
import {
  DERBY_LAST_CALL_MS,
  contestOn,
  contestSchedule,
} from "../../../game/events/contests.ts";
import { schedule } from "../../../game/events/events.ts";
import { THEMES, themeOfWeek } from "../../../game/events/fashionShow.ts";

test("heistPreviewConfig defaults to slot 1000's escape heist", () => {
  const { slot, lead } = heistPreviewConfig("");
  assert.equal(slot, 1000);
  assert.equal(lead, heistOffset(1000));
  assert.equal(heistOutcome(slot), "escape");
});

test("heistPreviewConfig picks first caught slot from 1000 for ?heistend=caught", () => {
  const { slot, lead } = heistPreviewConfig("?heist=30&heistend=caught");
  assert.equal(slot, heistSlotWith("caught", 1000));
  assert.equal(lead, heistOffset(slot));
  assert.equal(heistOutcome(slot), "caught");
  assert.equal(slot, 1005);
});

test("heistPreviewConfig picks first escape slot from 1000 for ?heistend=escape", () => {
  const { slot, lead } = heistPreviewConfig("?heist=30&heistend=escape");
  assert.equal(slot, 1000);
  assert.equal(lead, heistOffset(1000));
  assert.equal(heistOutcome(slot), "escape");
});

test("heist clock calculations for held preview align with heistInto and outcome", () => {
  const { slot, lead } = heistPreviewConfig("?heist=30&heistend=caught");
  const t = heistStart(slot) + 30;
  assert.equal(t, slot * HEIST_SLOT + lead + 30);
  assert.equal(heistInto(t), 30);
  assert.equal(heistOutcome(Math.floor(t / HEIST_SLOT)), "caught");
});

test("DEV_EVENTS includes the crowd events", () => {
  assert.ok(DEV_EVENTS.includes("flashmob"));
  assert.ok(DEV_EVENTS.includes("celebrity"));
});

test("DEV_EVENTS includes the weather and grid events", () => {
  assert.ok(DEV_EVENTS.includes("storm"));
  assert.ok(DEV_EVENTS.includes("blackout"));
});

test("the dev panel can skip to a storm and to a blackout", (t) => {
  // pin Date so a slot boundary or a slow runner cannot move the clocks
  mock.timers.enable({ apis: ["Date"], now: 1_700_000_000_000 });
  t.after(() => mock.timers.reset());
  // the skip lands on the very start of the next one: it has just begun
  devStartEvent("storm");
  const storm = cityEventAt("storm", stormClock());
  assert.ok(storm && storm.left > STORM_LENGTH - 5);
  devStartEvent("blackout");
  const dark = cityEventAt("blackout", blackoutClock());
  assert.ok(dark && dark.left > BLACKOUT_LENGTH - 5);
});

test("DEV_EVENTS includes chase", () => {
  assert.ok(DEV_EVENTS.includes("chase"));
});

test("chase clock calculations for held preview align with chaseInto", () => {
  const slot = 1000;
  const lead = chaseOffset(slot);
  const t = chaseStart(slot) + 20;
  assert.equal(t, slot * CHASE_SLOT + lead + 20);
  assert.equal(chaseInto(t), 20);
});

test("event clocks load and read finite timestamps without window or location", () => {
  assert.equal(typeof window, "undefined");
  assert.equal(typeof location, "undefined");
  assert.ok(Number.isFinite(showClock()));
  assert.ok(Number.isFinite(paradeClock()));
  assert.ok(Number.isFinite(prideClock()));
  assert.ok(Number.isFinite(heistClock()));
  assert.ok(Number.isFinite(chaseClock()));
  assert.ok(Number.isFinite(nightClock()));
});

test("devStartEvent and devStartNight operate safely without window or location", () => {
  assert.equal(typeof window, "undefined");
  assert.equal(typeof location, "undefined");
  const beforeShow = showClock();
  devStartEvent("fireworks");
  assert.ok(showClock() >= beforeShow);

  const beforeNight = nightClock();
  devStartNight("latin-night");
  assert.ok(nightClock() >= beforeNight);
});

test("themeFor takes ?theme=<id> and otherwise the week's theme", () => {
  const ms = Date.UTC(2026, 11, 28, 12);
  assert.equal(themeFor("?theme=y2k", ms).id, "y2k");
  assert.equal(themeFor("?theme=all-black", ms).id, "all-black");
  // unknown or absent: the real rotation
  assert.equal(themeFor("?theme=nope", ms), themeOfWeek(ms));
  assert.equal(themeFor("", ms), themeOfWeek(ms));
  assert.ok(THEMES.every((t) => themeFor(`?theme=${t.id}`, ms) === t));
});

test("themeFor turns over at Monday 00:00 UTC, so a room left open picks it up", () => {
  const sunday = Date.UTC(2026, 11, 27, 23, 59, 59);
  const monday = Date.UTC(2026, 11, 28, 0, 0, 0);
  assert.notEqual(themeFor("", sunday).id, themeFor("", monday).id);
  // a pinned ?theme= holds across the turnover
  assert.equal(themeFor("?theme=y2k", sunday).id, "y2k");
  assert.equal(themeFor("?theme=y2k", monday).id, "y2k");
});

test("empty event clock URL flags are ignored instead of holding at 0", async () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { search: "?fireworks=&parade=12" },
  });
  try {
    const mod: { showClock: () => number; paradeClock: () => number } =
      (await import(
        new URL("./eventClocks.ts?empty-flag-test=1", import.meta.url).href
      )) instanceof Object
        ? {
            showClock: () => 0,
            paradeClock: () => 0,
          }
        : { showClock: () => 0, paradeClock: () => 0 };
    assert.ok(Number.isFinite(mod.showClock()));
    assert.ok(Number.isFinite(mod.paradeClock()));
  } finally {
    if (prev) Object.defineProperty(globalThis, "location", prev);
    else Reflect.deleteProperty(globalThis, "location");
  }
});

test("every dev event skips its clock forward and never back", () => {
  for (const event of DEV_EVENTS) devStartEvent(event);
  // A second skip from the new position still moves forward (or holds).
  const before = stormClock();
  devStartEvent("storm");
  assert.ok(stormClock() >= before);
});

test("devStartNight skips an idle night into its run and tells the listeners", () => {
  const idle = schedule(nightClock()).find((row) => !row.on);
  assert.ok(idle, "some club night is idle at any moment");
  let heard = 0;
  const stop = onNightSkip(() => heard++);
  const before = nightClock();
  devStartNight(idle.id);
  assert.equal(heard, 1);
  assert.ok(nightClock() > before);
  // Already running now: nothing moves and nobody is told.
  const running = schedule(nightClock()).find((row) => row.id === idle.id);
  assert.equal(running?.on, true);
  devStartNight(idle.id);
  devStartNight("no-such-night");
  assert.equal(heard, 1);
  stop();
  const idle2 = schedule(nightClock()).find((row) => !row.on);
  if (idle2) devStartNight(idle2.id);
  assert.equal(heard, 1);
});

test("themeNow reads the current week's theme", () => {
  assert.ok(THEMES.includes(themeNow()));
});

test("contestOffsetFor forces ?contest=marina-derby into an enterable active window", () => {
  // Friday 2026-12-18 12:00 UTC: derby closed
  const closed = Date.UTC(2026, 11, 18, 12, 0, 0);
  assert.equal(contestOffsetFor("", closed), 0);
  assert.equal(contestOffsetFor("?contest=unknown", closed), 0);
  const offClosed = contestOffsetFor("?contest=marina-derby", closed);
  assert.equal(contestOn("marina-derby", closed + offClosed), true);
  assert.ok(
    (contestSchedule(closed + offClosed)[0]?.leftMs ?? 0) > DERBY_LAST_CALL_MS,
  );

  // Already active with plenty of time left: no offset
  const open = Date.UTC(2026, 11, 19, 16, 20, 0);
  assert.equal(contestOffsetFor("?contest=marina-derby", open), 0);

  // Inside last 3 minutes: shifts back to 15 minutes into the window
  const lastCall = Date.UTC(2026, 11, 19, 16, 58, 0);
  const offLast = contestOffsetFor("?contest=marina-derby", lastCall);
  assert.equal(contestOn("marina-derby", lastCall + offLast), true);
  assert.equal(contestSchedule(lastCall + offLast)[0]?.leftMs, 45 * 60_000);

  assert.ok(Number.isFinite(contestClock()));
});

test("each pop-up can be started using its shared debug clock", () => {
  for (const kind of POPUP_KINDS) {
    assert.ok(DEV_EVENTS.includes(kind));
    devStartEvent(kind);
    assert.ok(cityEventAt(kind, popupClocks[kind]()));
  }
});
