// Tests for server/src/directoryCore.ts: room copy assignment and listing.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  apartmentHostIds,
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

test("a ban reaches the target's own apartment and each mutual friend's, once", () => {
  assert.deepEqual(apartmentHostIds("t", [], []), ["t"]);
  // "x" only sent a request and "y" only received one: neither can host them
  assert.deepEqual(apartmentHostIds("t", ["f", "x", "f"], ["f", "y", "g"]), [
    "t",
    "f",
  ]);
});
