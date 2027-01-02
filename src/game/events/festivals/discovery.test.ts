// Festival discovery: public routes, overlapping occurrences, expiry and reminders.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CITY_PLACES } from "../../city/places.ts";
import { ROOMS } from "../../rooms.ts";
import { FESTIVALS, type FestivalDefinition } from "./registry.ts";
import { festivalSchedule, festivalPreviewSchedule } from "./schedule.ts";
import {
  festivalRoute,
  festivalMarkers,
  nearbyFestivalLabels,
  festivalHeadlines,
  updateReminders,
  parseReminders,
  toggleReminder,
} from "./discovery.ts";

const start = Date.UTC(2027, 11, 31, 20);
const definitions = FESTIVALS.filter(
  (f) => f.id === "holiday-market" || f.id === "new-years-eve",
).map((f): FestivalDefinition => ({ ...f, status: "enabled" }));
const rows = festivalSchedule(start, "teen", definitions);

test("locations use real street entrances including chained standalone trips", () => {
  assert.deepEqual(
    festivalRoute({ kind: "neighborhood", neighborhood: "fairground" }, "teen")
      ?.spawn,
    CITY_PLACES.find((p) => p.id === "fairground")?.spawn,
  );
  const plaza = festivalRoute({ kind: "room", room: "plaza" }, "teen");
  assert.ok(plaza);
  assert.ok(
    (["amusement-park", "water-park", "speedway"] as const).some((room) => {
      const entry = festivalRoute({ kind: "room", room }, "teen");
      return entry?.spawn.position.every(
        (v, i) => v === plaza.spawn.position[i],
      );
    }),
  );
  assert.match(plaza.directions, /plaza/i);
  assert.deepEqual(
    festivalRoute({ kind: "room", room: "city" }, "teen")?.spawn,
    ROOMS.city.spawn,
  );
  assert.deepEqual(
    festivalRoute({ kind: "room", room: "reef-dive" }, "teen")?.spawn,
    festivalRoute({ kind: "room", room: "open-water" }, "teen")?.spawn,
  );
  const yacht = festivalRoute({ kind: "room", room: "yacht" }, "teen");
  assert.deepEqual(
    yacht?.spawn,
    festivalRoute({ kind: "room", room: "marina" }, "teen")?.spawn,
  );
  assert.match(yacht?.directions ?? "", /marina.*board the starlight/i);
  assert.equal(
    festivalRoute({ kind: "room", room: "green-haze" }, "teen"),
    null,
  );
  assert.deepEqual(
    festivalRoute({ kind: "room", room: "green-haze" }, "adult")?.spawn,
    ROOMS["green-haze"].portals.find((p) => p.target === "city")?.targetSpawn,
  );
  assert.equal(
    festivalRoute({ kind: "room", room: "apartment" }, "adult"),
    null,
  );
});

test("active overlap preserves events and groups markers sharing a sidewalk", () => {
  assert.equal(rows.length, 2);
  const markers = festivalMarkers(rows, "teen");
  assert.ok(
    markers.some(
      (m) =>
        m.labels.includes("Holiday market") &&
        m.labels.includes("New Year's Eve"),
    ),
  );
  assert.ok(markers.some((m) => m.labels.length === 1));
  assert.deepEqual(nearbyFestivalLabels(markers, "beachside"), [
    "New Year's Eve",
  ]);
  assert.deepEqual(nearbyFestivalLabels(markers, "little-manila"), []);
  const later = festivalSchedule(Date.UTC(2027, 12, 8), "teen", definitions);
  assert.deepEqual(festivalMarkers(later, "teen"), []);
  assert.equal(festivalHeadlines(rows).length, 2);
  assert.deepEqual(festivalHeadlines(later), []);
  assert.match(
    festivalHeadlines([{ ...rows[0], on: false, inMs: 1000 }])[0],
    /starts within a day/,
  );
  assert.deepEqual(
    festivalHeadlines([
      { ...rows[0], occurrence: { ...rows[0].occurrence, verified: false } },
    ]),
    [],
  );
  assert.deepEqual(
    festivalMarkers(
      [{ ...rows[0], locations: [{ kind: "room", room: "apartment" }] }],
      "teen",
    ),
    [],
  );
  assert.equal(festivalMarkers([rows[0], rows[0]], "teen")[0].labels.length, 1);
  const planned = festivalPreviewSchedule(start, "teen", true, FESTIVALS);
  assert.ok(festivalMarkers(planned, "teen").length > 0);
  assert.deepEqual(festivalHeadlines(planned), []);
});

test("reminders are opt-in, deduplicated, expiring, and scope to one occurrence", () => {
  const first = rows[0].occurrence.id;
  assert.deepEqual(updateReminders({}, rows), { state: {}, due: [] });
  const saved = toggleReminder({}, first, true);
  const due = updateReminders(saved, rows);
  assert.deepEqual(due.due, [rows[0]]);
  assert.deepEqual(due.state, { [first]: "seen" });
  assert.deepEqual(updateReminders(due.state, rows).due, []);
  assert.deepEqual(toggleReminder(due.state, first, false), {});
  assert.deepEqual(toggleReminder(due.state, first, true), due.state);
  assert.deepEqual(updateReminders(due.state, []).state, {});
  assert.deepEqual(updateReminders(saved, [{ ...rows[0], on: false }]), {
    state: saved,
    due: [],
  });
  assert.deepEqual(
    updateReminders(saved, [{ ...rows[0], status: "planned" }]),
    { state: {}, due: [] },
  );
  assert.deepEqual(parseReminders(null), {});
  assert.deepEqual(parseReminders("oops"), {});
  assert.deepEqual(
    parseReminders(
      JSON.stringify({
        "holiday-market:2027-02-30": "seen",
        "holiday-market:bad": "pending",
        "holiday-market:2027-12-01:extra": "pending",
      }),
    ),
    {},
  );
  assert.deepEqual(toggleReminder({}, "invalid", true), {});
  assert.deepEqual(parseReminders("[]"), {});
  assert.deepEqual(
    parseReminders(
      JSON.stringify({ [first]: "seen", bad: "pending", other: "no" }),
    ),
    { [first]: "seen" },
  );
});
