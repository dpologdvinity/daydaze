// The complete approved festival program has stable IDs, valid locations and
// recurring occurrence identities, but cannot advertise unreleased content.
// cspell:ignore patricks
import assert from "node:assert/strict";
import { test } from "node:test";
import { isRoomId } from "../../core/roomTypes.ts";
import { CITY_PLACES } from "../../city/places.ts";
import { FESTIVALS } from "./registry.ts";
import {
  occurrencesForYear,
  festivalSchedule,
  festivalPreviewSchedule,
} from "./schedule.ts";

const ids = [
  "boardwalk-fair",
  "haunted-october",
  "halloween-night",
  "winter-rink-market",
  "lunar-new-year",
  "valentine-masquerade",
  "carnival",
  "flower-festival",
  "cherry-blossom",
  "st-patricks-hunt",
  "easter-hunt",
  "earth-day",
  "fashion-week",
  "pride",
  "beach-festival",
  "fireworks-festival",
  "mermaid-festival",
  "outdoor-music",
  "oktoberfest",
  "night-food",
  "harvest-market",
  "holiday-market",
  "city-lights",
  "new-years-eve",
  "city-anniversary",
  "yacht-week",
  "film-festival",
  "comic-convention",
  "midnight-shopping",
  "formal-weekend",
  "food-truck-championship",
  "beauty-expo",
  "car-culture",
  "pet-festival",
  "art-festival",
  "sports-championship",
  "retro-weekend",
  "mystery-weekend",
  "meteor-shower",
  "traveling-attractions",
];

test("every approved festival has a unique ID and recognized placement candidates", () => {
  assert.deepEqual(FESTIVALS.map((f) => f.id).sort(), ids.sort());
  for (const festival of FESTIVALS) {
    assert.equal(
      festival.status,
      festival.id === "halloween-night" ? "enabled" : "planned",
    );
    assert.ok(festival.locations.length > 0);
    for (const location of festival.locations)
      assert.ok(
        location.kind === "room"
          ? isRoomId(location.room)
          : CITY_PLACES.some((p) => p.id === location.neighborhood),
      );
    assert.ok(festival.version > 0);
  }
});

test("calendar expansion gives each annual or quarterly occurrence a unique date key", () => {
  const all = FESTIVALS.flatMap((f) => occurrencesForYear(f, 2027));
  assert.equal(new Set(all.map((o) => o.id)).size, 49);
  assert.equal(all.length, 49);
  assert.deepEqual(
    all
      .filter((o) => o.definitionId === "sports-championship")
      .map((o) => o.id),
    [
      "sports-championship:2027-01-01",
      "sports-championship:2027-04-02",
      "sports-championship:2027-07-02",
      "sports-championship:2027-10-01",
    ],
  );
  assert.ok(all.some((o) => o.id === "fashion-week:2027-09-10"));
  assert.ok(all.some((o) => o.id === "lunar-new-year:2027-02-06"));
});

test("planned entries are visible only in an explicit planned preview", () => {
  const now = Date.UTC(2027, 9, 31, 20);
  assert.deepEqual(
    festivalSchedule(now, "teen").map((r) => r.occurrence.definitionId),
    ["halloween-night"],
  );
  assert.deepEqual(
    festivalPreviewSchedule(now, "teen", false).map(
      (r) => r.occurrence.definitionId,
    ),
    ["halloween-night"],
  );
  const preview = festivalPreviewSchedule(now, "teen", true);
  assert.ok(
    preview.some(
      (r) => r.occurrence.id === "haunted-october:2027-10-15" && r.on,
    ),
  );
  assert.ok(
    preview.some(
      (r) => r.occurrence.id === "halloween-night:2027-10-31" && r.on,
    ),
  );
  assert.ok(
    preview.every(
      (row) =>
        row.status ===
        (row.occurrence.definitionId === "halloween-night"
          ? "enabled"
          : "planned"),
    ),
  );
});
