// Tests for src/net/hotspots.ts: tier filtering, status truth, travel routes,
// upcoming session selection, and solo suggestions.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STALE_HOTSPOTS_MS,
  filterHotspots,
  hotspotStatus,
  hotspotTrip,
  pickUpcomingSessions,
  soloSuggestions,
} from "./hotspots.ts";

test("filterHotspots excludes restricted rooms and walk-ins on teen tier", () => {
  const input = [
    {
      roomId: "city" as const,
      hostRoom: "city" as const,
      count: 4,
      copy: 1,
      full: false,
    },
    {
      roomId: "green-haze" as const,
      hostRoom: "green-haze" as const,
      count: 3,
      copy: 1,
      full: false,
    },
    {
      roomId: "ramen-shop" as const,
      hostRoom: "city" as const,
      count: 2,
      copy: 1,
      full: false,
    },
  ];
  assert.deepEqual(
    filterHotspots(input, false).map((v) => v.roomId),
    ["city", "ramen-shop"],
  );
  assert.deepEqual(
    filterHotspots(input, true).map((v) => v.roomId),
    ["city", "green-haze", "ramen-shop"],
  );
});

test("hotspotStatus reports truthful offline, loading, error, stale, empty, and live states", () => {
  const now = 100_000;
  assert.equal(
    hotspotStatus({
      online: false,
      loading: false,
      failed: false,
      data: null,
      venues: [],
      now,
    }),
    "offline",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: true,
      failed: false,
      data: null,
      venues: [],
      now,
    }),
    "loading",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: false,
      failed: true,
      data: null,
      venues: [],
      now,
    }),
    "error",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: false,
      failed: false,
      data: { updatedAt: now - STALE_HOTSPOTS_MS - 1, total: 2, venues: [] },
      venues: [
        { roomId: "plaza", hostRoom: "plaza", count: 2, copy: 1, full: false },
      ],
      now,
    }),
    "stale",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: false,
      failed: false,
      data: { updatedAt: now, total: 0, venues: [] },
      venues: [],
      now,
    }),
    "empty",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: false,
      failed: false,
      data: { updatedAt: now, total: 3, venues: [] },
      venues: [
        { roomId: "plaza", hostRoom: "plaza", count: 3, copy: 1, full: false },
      ],
      now,
    }),
    "live",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: false,
      failed: true,
      data: { updatedAt: now, total: 1, venues: [] },
      venues: [],
      now,
    }),
    "stale",
  );
  assert.equal(
    hotspotStatus({
      online: true,
      loading: false,
      failed: false,
      data: null,
      venues: [],
      now,
    }),
    "loading",
  );
});

test("hotspotTrip reuses normal room and walk-in arrival routes", () => {
  const standalone = hotspotTrip("plaza", {
    roomId: "bowling",
    hostRoom: "bowling",
    count: 2,
    copy: 1,
    full: false,
  });
  assert.equal(standalone.switchCopy, false);
  assert.deepEqual(standalone.travel, { room: "bowling" });

  const sameRoom = hotspotTrip("bowling", {
    roomId: "bowling",
    hostRoom: "bowling",
    count: 2,
    copy: 2,
    full: false,
  });
  assert.equal(sameRoom.switchCopy, true);

  const walkIn = hotspotTrip("plaza", {
    roomId: "ramen-shop",
    hostRoom: "city",
    count: 2,
    copy: 1,
    full: false,
  });
  assert.equal(walkIn.switchCopy, false);
  assert.equal(walkIn.travel?.room, "city");
  assert.ok(walkIn.travel?.spawn);
});

test("pickUpcomingSessions puts live sessions first and bounds the list", () => {
  const sessions = pickUpcomingSessions({
    nightMs: Date.UTC(2027, 0, 1, 21, 0),
    contestMs: Date.UTC(2027, 0, 1, 21, 0),
    showSec: 120,
    paradeSec: 0,
    prideSec: 3600,
    adultOk: false,
    limit: 4,
  });
  assert.equal(sessions.length, 4);
  assert.equal(sessions[0]?.on, true);
  // Every session keeps a readable label and timing string.
  for (const s of sessions) {
    assert.ok(s.label.length > 0);
    assert.ok(s.when.length > 0);
  }
});

test("soloSuggestions surfaces nearby room games and accessible fallback venues", () => {
  const inArcade = soloSuggestions(
    "arcade-bar",
    Date.UTC(2027, 0, 1, 12, 0),
    false,
  );
  assert.ok(inArcade.nearby.length > 0);
  assert.ok(inArcade.nearby.every((spot) => spot.room === "arcade-bar"));

  const inEmpty = soloSuggestions("plaza", Date.UTC(2027, 0, 1, 12, 0), false);
  assert.ok(inEmpty.nearby.length >= 1);
  assert.ok(inEmpty.destinations.every((room) => room !== "green-haze"));
  assert.ok(inEmpty.destinations.length > 0);
});

test("hotspot filters never expose private rooms or impossible host pairs", () => {
  const entries = [
    {
      roomId: "apartment",
      hostRoom: "apartment",
      count: 1,
      copy: 1,
      full: false,
    },
    { roomId: "jail", hostRoom: "jail", count: 1, copy: 1, full: false },
    { roomId: "plaza", hostRoom: "apartment", count: 1, copy: 1, full: false },
    { roomId: "plaza", hostRoom: "city", count: 1, copy: 1, full: false },
    { roomId: "karaoke", hostRoom: "city", count: 1, copy: 1, full: false },
  ] as const;
  assert.deepEqual(filterHotspots(entries, true), [entries[4]]);
});

test("upcoming sessions correctly label on-now and queued quick events and contests", () => {
  const ms = Date.UTC(2027, 0, 2, 16, 30);
  const input = {
    nightMs: ms,
    contestMs: ms,
    showSec: 0,
    paradeSec: 120,
    prideSec: 0,
    adultOk: true,
    limit: 100,
  };
  const sessions = pickUpcomingSessions(input);
  assert.equal(sessions.find((s) => s.key === "quick:fireworks")?.on, true);
  assert.equal(sessions.find((s) => s.key === "quick:pride")?.when, "on now");
  assert.equal(sessions.find((s) => s.key === "quick:parade")?.on, false);
  const contest = sessions.find((s) => s.key === "contest:marina-derby");
  assert.ok(contest?.on);
  assert.equal(contest.roomId, "marina");
  assert.deepEqual(pickUpcomingSessions({ ...input, limit: 0 }), []);
  assert.deepEqual(soloSuggestions("green-haze", ms, false).nearby, []);
});
