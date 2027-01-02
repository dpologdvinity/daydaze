// Tests for server/src/directoryCore.ts: room copy assignment and listing.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_HOTSPOTS,
  aggregateHotspots,
  listCopies,
  shouldFlushRestoredRoom,
  shouldReportRoom,
  withVenueCounts,
} from "./directoryCore.ts";

test("an empty room lists copy 1 and picks it", () => {
  assert.deepEqual(listCopies([], 60), {
    copies: [{ copy: 1, count: 0, full: false }],
    pick: 1,
  });
});

test("the least-full copy with space is picked, lowest number on ties", () => {
  const reports = [
    { copy: 2, count: 10 },
    { copy: 1, count: 40 },
    { copy: 3, count: 10 },
  ];
  assert.deepEqual(listCopies(reports, 60), {
    copies: [
      { copy: 1, count: 40, full: false },
      { copy: 2, count: 10, full: false },
      { copy: 3, count: 10, full: false },
    ],
    pick: 2,
  });
});

test("when every copy is full a new copy is opened", () => {
  const result = listCopies(
    [
      { copy: 1, count: 60 },
      { copy: 2, count: 61 },
    ],
    60,
  );
  assert.deepEqual(result, {
    copies: [
      { copy: 1, count: 60, full: true },
      { copy: 2, count: 61, full: true },
      { copy: 3, count: 0, full: false },
    ],
    pick: 3,
  });
});

test("empty copies are hidden unless they are copy 1 or the pick", () => {
  assert.deepEqual(
    listCopies(
      [
        { copy: 1, count: 60 },
        { copy: 2, count: 0 },
        { copy: 3, count: 0 },
        { copy: 4, count: 5 },
      ],
      60,
    ),
    {
      copies: [
        { copy: 1, count: 60, full: true },
        { copy: 2, count: 0, full: false },
        { copy: 4, count: 5, full: false },
      ],
      pick: 2,
    },
  );
});

test("withVenueCounts adds each copy's venue subset and leaves full and pick alone", () => {
  const listing = listCopies([{ copy: 1, count: 60 }], 60);
  const out = withVenueCounts(listing, [
    { copy: 1, venue: "ramen-shop", count: 3 },
    { copy: 3, venue: "karaoke", count: 1 },
    { copy: 1, venue: "pulse", count: 0 },
  ]);
  assert.deepEqual(out.copies[0]?.venues, { "ramen-shop": 3 });
  // a copy without anyone in a venue has no venues field
  assert.equal(out.copies[1]?.venues, undefined);
  // a quiet venue in a full copy: the copy is still full
  assert.equal(out.copies[0]?.full, true);
  assert.equal(out.pick, listing.pick);
});

test("shouldReportRoom refreshes a restored venue revision without a transition (#1426)", () => {
  // No change and already reported.
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 1,
      reportFailedAt: null,
      now: 10_000,
    }),
    false,
  );
  // After hibernation restore, venueRevision jumped from 0 to 1 before the message.
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 0,
      reportFailedAt: null,
      now: 10_000,
    }),
    true,
  );
  // Apartments are never listed in the Directory.
  assert.equal(
    shouldReportRoom({
      isListed: false,
      occupancyChanged: true,
      venueBefore: 0,
      venueAfter: 1,
      reportedVenueRevision: 0,
      reportFailedAt: null,
      now: 10_000,
    }),
    false,
  );
  // Occupancy or in-message venue transitions report immediately.
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: true,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 1,
      reportFailedAt: 9_000,
      now: 10_000,
    }),
    true,
  );
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 2,
      reportedVenueRevision: 1,
      reportFailedAt: 9_000,
      now: 10_000,
    }),
    true,
  );
  // A failed report backs off for 5 s unless a new transition occurs.
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 0,
      reportFailedAt: 5_000,
      now: 10_000,
    }),
    false,
  );
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 0,
      reportFailedAt: 5_000,
      now: 10_001,
    }),
    true,
  );
  // Unconfirmed wake/restore at revision 0 still reports until confirmed.
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 0,
      venueAfter: 0,
      reportedVenueRevision: null,
      reportFailedAt: null,
      now: 10_000,
    }),
    true,
  );
  // While a report for revision 1 is in flight, identical state does not queue
  // another write, while newer venue revisions or occupancy changes do.
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 0,
      inFlightVenueRevision: 1,
      reportFailedAt: null,
      now: 10_000,
    }),
    false,
  );
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: false,
      venueBefore: 1,
      venueAfter: 2,
      reportedVenueRevision: 0,
      inFlightVenueRevision: 1,
      reportFailedAt: null,
      now: 10_000,
    }),
    true,
  );
  assert.equal(
    shouldReportRoom({
      isListed: true,
      occupancyChanged: true,
      venueBefore: 1,
      venueAfter: 1,
      reportedVenueRevision: 0,
      inFlightVenueRevision: 1,
      reportFailedAt: null,
      now: 10_000,
    }),
    true,
  );
});

test("shouldFlushRestoredRoom flushes listed rooms with restored sockets", () => {
  assert.equal(
    shouldFlushRestoredRoom({ isListed: true, restoredCount: 1 }),
    true,
  );
  assert.equal(
    shouldFlushRestoredRoom({ isListed: true, restoredCount: 0 }),
    false,
  );
  assert.equal(
    shouldFlushRestoredRoom({ isListed: false, restoredCount: 2 }),
    false,
  );
});

test("aggregateHotspots summarizes occupied public rooms and walk-in venues", () => {
  const result = aggregateHotspots({
    copyRows: [
      { roomId: "city", copy: 1, count: 5 },
      { roomId: "city", copy: 2, count: 2 },
      { roomId: "plaza", copy: 1, count: 3 },
      { roomId: "karaoke", copy: 1, count: 0 },
    ],
    venueRows: [
      { roomId: "city", copy: 1, venue: "ramen-shop", count: 3 },
      { roomId: "city", copy: 2, venue: "ramen-shop", count: 1 },
      { roomId: "city", copy: 1, venue: "pulse", count: 2 },
    ],
    capacity: 60,
    adultOk: false,
    now: 123_456,
  });
  assert.equal(result.updatedAt, 123_456);
  // Only public occupied destinations; zero-count karaoke omitted.
  assert.deepEqual(
    result.venues.map((v) => ({
      roomId: v.roomId,
      hostRoom: v.hostRoom,
      count: v.count,
      copy: v.copy,
      full: v.full,
    })),
    [
      { roomId: "city", hostRoom: "city", count: 7, copy: 1, full: false },
      {
        roomId: "ramen-shop",
        hostRoom: "city",
        count: 4,
        copy: 1,
        full: false,
      },
      { roomId: "plaza", hostRoom: "plaza", count: 3, copy: 1, full: false },
      { roomId: "pulse", hostRoom: "city", count: 2, copy: 1, full: false },
    ],
  );
  // Total reflects whole-copy occupancy (7 city + 3 plaza = 10), not double-counting walk-in venues.
  assert.equal(result.total, 10);
});

test("aggregateHotspots excludes restricted adult rooms and walk-ins on teen tier", () => {
  const teen = aggregateHotspots({
    copyRows: [
      { roomId: "city", copy: 1, count: 4 },
      { roomId: "green-haze", copy: 1, count: 6 },
    ],
    venueRows: [
      { roomId: "city", copy: 1, venue: "green-haze", count: 2 },
      { roomId: "city", copy: 1, venue: "ramen-shop", count: 2 },
    ],
    capacity: 60,
    adultOk: false,
    now: 1000,
  });
  assert.equal(
    teen.venues.some((v) => v.roomId === "green-haze"),
    false,
  );
  assert.equal(teen.total, 4);

  const adult = aggregateHotspots({
    copyRows: [
      { roomId: "city", copy: 1, count: 4 },
      { roomId: "green-haze", copy: 1, count: 6 },
    ],
    venueRows: [{ roomId: "city", copy: 1, venue: "green-haze", count: 2 }],
    capacity: 60,
    adultOk: true,
    now: 1000,
  });
  assert.equal(
    adult.venues.some((v) => v.roomId === "green-haze"),
    true,
  );
  assert.equal(adult.total, 10);
});

test("aggregateHotspots prefers an open occupied copy and flags full when none have space", () => {
  const result = aggregateHotspots({
    copyRows: [
      { roomId: "plaza", copy: 1, count: 60 },
      { roomId: "plaza", copy: 2, count: 12 },
      { roomId: "bowling", copy: 1, count: 60 },
    ],
    venueRows: [],
    capacity: 60,
    adultOk: false,
    now: 5000,
  });
  const plaza = result.venues.find((v) => v.roomId === "plaza");
  assert.deepEqual(plaza, {
    roomId: "plaza",
    hostRoom: "plaza",
    count: 72,
    copy: 2,
    full: false,
  });
  const bowling = result.venues.find((v) => v.roomId === "bowling");
  assert.deepEqual(bowling, {
    roomId: "bowling",
    hostRoom: "bowling",
    count: 60,
    copy: 1,
    full: true,
  });
});

test("aggregateHotspots ignores invalid counts/copies and bounds the list", () => {
  const result = aggregateHotspots({
    copyRows: [
      { roomId: "city", copy: 1, count: -1 },
      { roomId: "city", copy: 0, count: 5 },
      { roomId: "city", copy: 100, count: 5 },
      { roomId: "plaza", copy: 1, count: 1 },
      { roomId: "bowling", copy: 1, count: 2 },
      { roomId: "karaoke", copy: 1, count: 3 },
      { roomId: "marina", copy: 1, count: 4 },
      { roomId: "gym", copy: 1, count: 5 },
      { roomId: "dome", copy: 1, count: 6 },
      { roomId: "museum", copy: 1, count: 7 },
      { roomId: "aquarium", copy: 1, count: 8 },
      { roomId: "ice-rink", copy: 1, count: 9 },
      { roomId: "skatepark", copy: 1, count: 10 },
      { roomId: "stadium", copy: 1, count: 11 },
      { roomId: "gridiron", copy: 1, count: 12 },
      { roomId: "catwalk", copy: 1, count: 13 },
    ],
    venueRows: [],
    capacity: 60,
    adultOk: false,
    now: 9000,
  });
  assert.equal(result.venues.length, MAX_HOTSPOTS);
  assert.equal(result.venues[0]?.roomId, "catwalk");
  assert.equal(result.venues[0]?.count, 13);
});

test("aggregateHotspots excludes private, invalid and orphaned venue presence", () => {
  const result = aggregateHotspots({
    copyRows: [
      { roomId: "city", copy: 1, count: 3 },
      { roomId: "plaza", copy: 1, count: 2 },
      { roomId: "apartment", copy: 1, count: 4 },
      { roomId: "jail", copy: 1, count: 3 },
      { roomId: "unknown", copy: 1, count: 2 },
      { roomId: "karaoke", copy: 1, count: 2 },
    ],
    venueRows: [
      { roomId: "city", copy: 1, venue: "karaoke", count: 1 },
      { roomId: "city", copy: 1, venue: "ramen-shop", count: 2 },
      { roomId: "city", copy: 2, venue: "pulse", count: 1 },
      { roomId: "city", copy: 1, venue: "pulse", count: 4 },
      { roomId: "city", copy: 1, venue: "apartment", count: 1 },
      { roomId: "city", copy: 1, venue: "plaza", count: 1 },
      { roomId: "city", copy: 1, venue: "unknown", count: 1 },
      { roomId: "city", copy: 1, venue: "city", count: 1 },
      { roomId: "city", copy: 0, venue: "pulse", count: 1 },
      { roomId: "city", copy: 1, venue: "pulse", count: 0 },
      { roomId: "plaza", copy: 1, venue: "karaoke", count: 1 },
      { roomId: "apartment", copy: 1, venue: "karaoke", count: 1 },
    ],
    capacity: 3,
    adultOk: true,
    now: 5000,
  });
  assert.equal(result.total, 7);
  assert.deepEqual(
    result.venues.map(({ roomId }) => roomId),
    ["city", "karaoke", "plaza", "ramen-shop"],
  );
  assert.deepEqual(
    result.venues.find(({ roomId }) => roomId === "ramen-shop"),
    { roomId: "ramen-shop", hostRoom: "city", count: 2, copy: 1, full: true },
  );
  assert.equal(
    result.venues.find(({ roomId }) => roomId === "karaoke")?.hostRoom,
    "karaoke",
  );
});
