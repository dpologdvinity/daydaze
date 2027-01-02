// Annual occurrence windows, tier filtering, overlapping calendars and stage
// reservations. Fixtures are real definitions enabled for these pure tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { civilDateId } from "./civilDate.ts";
import {
  FESTIVALS,
  type FestivalDefinition,
  type FestivalId,
} from "./registry.ts";
import {
  activeFestivals,
  eligibleActivities,
  eligibleSessions,
  eligibleVendors,
  festivalPreviewSchedule,
  festivalSchedule,
  occurrencesForYear,
} from "./schedule.ts";
import { schedule as weeklySchedule } from "../events.ts";

function enabled(id: FestivalId): FestivalDefinition {
  const definition = FESTIVALS.find((f) => f.id === id);
  assert.ok(definition);
  return { ...definition, status: "enabled" };
}
const haunt = enabled("haunted-october");
const winter = enabled("winter-rink-market");
const halloween = enabled("halloween-night");
const lunar = enabled("lunar-new-year");
const formal = enabled("formal-weekend");

test("New York midnight is start-inclusive and the following midnight end-exclusive", () => {
  const start = Date.UTC(2027, 9, 15, 4);
  const end = Date.UTC(2027, 10, 1, 4);
  for (const [ms, on] of [
    [start - 1, false],
    [start, true],
    [end - 1, true],
    [end, false],
  ] as const) {
    const [row] = festivalSchedule(ms, "teen", [haunt]);
    assert.equal(row.on, on);
    assert.equal(activeFestivals(ms, "teen", [haunt]).length, on ? 1 : 0);
  }
  assert.equal(festivalSchedule(start - 1, "teen", [haunt])[0].inMs, 1);
  assert.equal(festivalSchedule(end - 1, "teen", [haunt])[0].leftMs, 1);
  assert.equal(
    festivalSchedule(end, "teen", [haunt])[0].occurrence.id,
    "haunted-october:2028-10-15",
  );
});

test("winter retains its December occurrence identity through January and leap day", () => {
  for (const now of [Date.UTC(2028, 0, 1, 17), Date.UTC(2028, 1, 29, 23)]) {
    const [occurrence] = activeFestivals(now, "teen", [winter]);
    assert.equal(occurrence.id, "winter-rink-market:2027-12-21");
    assert.equal(civilDateId(occurrence.lastDate), "2028-02-29");
  }
  assert.equal(
    activeFestivals(Date.UTC(2028, 2, 1, 5), "teen", [winter]).length,
    0,
  );
  const [next] = festivalSchedule(Date.UTC(2027, 11, 31), "teen", [
    enabled("new-years-eve"),
  ]);
  assert.equal(next.occurrence.id, "new-years-eve:2027-12-31");
  assert.equal(next.on, false);
});

test("quarterly occurrences advance independently of the content version", () => {
  const sports = enabled("sports-championship");
  const now = Date.UTC(2027, 5, 30, 17);
  const [next] = festivalSchedule(now, "teen", [sports]);
  assert.equal(next.occurrence.id, "sports-championship:2027-07-02");
  assert.equal(
    festivalSchedule(now, "teen", [{ ...sports, version: 2 }])[0].occurrence.id,
    next.occurrence.id,
  );
  assert.equal(
    festivalSchedule(now, "teen", [{ ...sports, version: 2 }])[0].occurrence
      .version,
    2,
  );
});

test("overlapping annual and weekly events remain available with stable order", () => {
  const now = Date.UTC(2027, 9, 31, 23, 30);
  const definitions = [
    halloween,
    haunt,
    winter,
    enabled("holiday-market"),
    enabled("city-lights"),
  ];
  assert.deepEqual(
    festivalSchedule(now, "teen", definitions).map(
      (r) => r.occurrence.definitionId,
    ),
    [
      "haunted-october",
      "halloween-night",
      "holiday-market",
      "city-lights",
      "winter-rink-market",
    ],
  );
  const weekly = weeklySchedule(now);
  assert.ok(weekly.some((row) => row.on));
  assert.equal(activeFestivals(now, "teen", definitions).length, 2);
  assert.deepEqual(weeklySchedule(now), weekly);
  const commonRule = haunt.rule;
  assert.deepEqual(
    festivalSchedule(now, "teen", [
      { ...halloween, rule: commonRule, sessions: [] },
      haunt,
    ]).map((r) => r.occurrence.definitionId),
    ["halloween-night", "haunted-october"],
  );
});

test("teen schedule filters adult definitions, nested metadata and age-gated locations", () => {
  const publicSession = halloween.sessions[0];
  const mixed: FestivalDefinition = {
    ...halloween,
    locations: [...halloween.locations, { kind: "room", room: "green-haze" }],
    activities: [
      { id: "costumes", minimumTier: "teen" },
      { id: "restricted", minimumTier: "adult" },
    ],
    vendors: [
      { id: "soda", minimumTier: "teen" },
      { id: "alcohol", minimumTier: "adult" },
    ],
    sessions: [
      publicSession,
      { ...publicSession, id: "restricted", minimumTier: "adult" },
      {
        ...publicSession,
        id: "restricted-room",
        location: { kind: "room", room: "green-haze" },
      },
    ],
  };
  const adultOnly: FestivalDefinition = { ...formal, minimumTier: "adult" };
  const now = Date.UTC(2027, 10, 1, 0);
  const [row] = festivalSchedule(now, "teen", [mixed, adultOnly]);
  assert.equal(festivalSchedule(now, "teen", [mixed, adultOnly]).length, 1);
  assert.deepEqual(row.locations, halloween.locations);
  assert.deepEqual(
    row.activities.map((a) => a.id),
    ["costumes"],
  );
  assert.deepEqual(
    row.vendors.map((v) => v.id),
    ["soda"],
  );
  assert.deepEqual(
    row.sessions.map((s) => s.sessionId),
    ["costume-gala"],
  );
  assert.deepEqual(
    eligibleActivities(row.occurrence, "teen", [mixed]).map((a) => a.id),
    ["costumes"],
  );
  assert.deepEqual(
    eligibleVendors(row.occurrence, "teen", [mixed]).map((v) => v.id),
    ["soda"],
  );
  assert.deepEqual(
    eligibleSessions(row.occurrence, "teen", [mixed]).map((s) => s.sessionId),
    ["costume-gala"],
  );
  assert.equal(
    festivalPreviewSchedule(now, "teen", true, [adultOnly]).length,
    0,
  );
  assert.equal(festivalSchedule(now, "adult", [mixed, adultOnly]).length, 2);
  assert.equal(eligibleSessions(row.occurrence, "adult", [mixed]).length, 3);
});

test("planned preview metadata cannot be used with live selectors", () => {
  const now = Date.UTC(2027, 9, 31, 20);
  const planned = {
    ...halloween,
    status: "planned",
    activities: [{ id: "costumes", minimumTier: "teen" }],
  } as const;
  const [row] = festivalPreviewSchedule(now, "teen", true, [planned]);
  assert.equal(row.status, "planned");
  assert.equal(row.sessions.length, 1);
  assert.equal(row.activities.length, 1);
  assert.deepEqual(festivalSchedule(now, "teen", [planned]), []);
  assert.deepEqual(activeFestivals(now, "teen", [planned]), []);
  assert.deepEqual(eligibleSessions(row.occurrence, "teen", [planned]), []);
  assert.deepEqual(eligibleActivities(row.occurrence, "teen", [planned]), []);
});

test("unverified lunar dates cannot become live eligibility", () => {
  const now = Date.UTC(2036, 1, 1, 17);
  assert.equal(festivalSchedule(now, "teen", [lunar]).length, 0);
  assert.equal(
    festivalPreviewSchedule(now, "teen", false, [lunar])[0]?.occurrence
      .verified,
    false,
  );
  const [preview] = festivalPreviewSchedule(now, "teen", true, [lunar]);
  assert.equal(preview.occurrence.verified, false);
  assert.deepEqual(eligibleActivities(preview.occurrence, "teen", [lunar]), []);
});

test("overnight market sessions retain opening-date identities and final close", () => {
  const market = enabled("midnight-shopping");
  const [occurrence] = occurrencesForYear(market, 2027);
  const sessions = eligibleSessions(occurrence, "teen", [market]);
  assert.equal(sessions.length, 3);
  assert.equal(
    sessions[0].id,
    "midnight-shopping:2027-12-03:night-market:2027-12-03",
  );
  assert.equal(sessions[2].startMs, Date.UTC(2027, 11, 6, 3));
  assert.equal(sessions[2].endMs, Date.UTC(2027, 11, 6, 7));
  assert.equal(occurrence.endMs, sessions[2].endMs);
  assert.equal(
    activeFestivals(occurrence.endMs - 1, "teen", [market]).length,
    1,
  );
  assert.equal(activeFestivals(occurrence.endMs, "teen", [market]).length, 0);
});

test("live metadata requires a canonical verified occurrence and an eligible location", () => {
  const definition: FestivalDefinition = {
    ...lunar,
    activities: [{ id: "lantern", minimumTier: "teen" }],
  };
  const [provisional] = occurrencesForYear(definition, 2036);
  assert.deepEqual(
    eligibleActivities({ ...provisional, verified: true }, "teen", [
      definition,
    ]),
    [],
  );
  const [valid] = occurrencesForYear(definition, 2027);
  assert.equal(eligibleActivities(valid, "teen", [definition]).length, 1);
  assert.deepEqual(
    eligibleActivities({ ...valid, endMs: valid.endMs + 1 }, "teen", [
      definition,
    ]),
    [],
  );
  assert.deepEqual(
    eligibleActivities(valid, "teen", [
      { ...definition, locations: [{ kind: "room", room: "green-haze" }] },
    ]),
    [],
  );
});

test("a session outside the parent window cannot reserve resources", () => {
  const [session] = halloween.sessions;
  const definition: FestivalDefinition = {
    ...halloween,
    sessions: [
      {
        ...session,
        day: { kind: "date", boundary: { kind: "fixed", month: 11, day: 1 } },
      },
      { ...session, end: { durationMs: 0 } },
    ],
  };
  const [occurrence] = occurrencesForYear(definition, 2027);
  assert.deepEqual(eligibleSessions(occurrence, "teen", [definition]), []);
});
