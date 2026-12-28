// Tests for server/src/courierTracker.ts: active route tracking, ordering,
// deduplication, pending milestone retention on failed writes, and pruning.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COURIER_DROPS,
  COURIER_PICKUPS,
  pickCourierDrop,
} from "../../src/game/city/events/courier.ts";
import {
  COURIER_SETTLE_GRACE_MS,
  type ActiveCourierWatch,
} from "./progressCore.ts";
import { CourierTracker } from "./courierTracker.ts";

const NOW = Date.UTC(2026, 10, 18, 12);

function makeWatch(
  overrides: Partial<ActiveCourierWatch> = {},
): ActiveCourierWatch {
  const drop = pickCourierDrop(COURIER_PICKUPS[0].at, 0);
  assert.ok(drop !== null);
  return {
    id: "c_0123456789abcdef",
    userId: "u_runner",
    pickup: 0,
    drop,
    endsAt: NOW + 150_000,
    pickupObservedAt: null,
    dropObservedAt: null,
    ...overrides,
  };
}

test("CourierTracker observes pickup then drop in order and clears after persistence", () => {
  const tracker = new CourierTracker();
  const watch = makeWatch();
  const pickupAt = COURIER_PICKUPS[watch.pickup].at;
  const dropAt = COURIER_DROPS[watch.drop].at;

  tracker.track(watch);
  assert.equal(tracker.has(watch.userId, watch.id), true);
  assert.equal(tracker.has("u_other", watch.id), false);

  // Unknown user produces no pending writes.
  assert.deepEqual(tracker.observe("u_other", dropAt[0], dropAt[1], NOW), []);

  // Visiting drop before pickup is ignored.
  assert.deepEqual(
    tracker.observe(watch.userId, dropAt[0], dropAt[1], NOW),
    [],
  );
  assert.deepEqual(tracker.observedFor(watch.userId, watch.id), {
    pickupObservedAt: null,
    dropObservedAt: null,
  });

  // Visiting pickup records pickup milestone.
  const picked = tracker.observe(
    watch.userId,
    pickupAt[0],
    pickupAt[1],
    NOW + 1000,
  );
  assert.deepEqual(picked, [
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "pickup",
      observedAt: NOW + 1000,
    },
  ]);

  // Moving to drop while pickup is still pending emits pickup before drop.
  const both = tracker.observe(
    watch.userId,
    dropAt[0],
    dropAt[1],
    NOW + 25_000,
  );
  assert.deepEqual(both, [
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "pickup",
      observedAt: NOW + 1000,
    },
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "drop",
      observedAt: NOW + 25_000,
    },
  ]);

  // Pending drop survives forget() and prune() past grace so retries keep its timestamp.
  tracker.forget(watch.userId);
  tracker.prune(watch.endsAt + COURIER_SETTLE_GRACE_MS + 60_000);
  assert.equal(tracker.has(watch.userId, watch.id), true);
  assert.deepEqual(tracker.pendingAll(watch.userId, watch.id), both);
  assert.deepEqual(tracker.pendingAll(watch.userId, "c_missing0000000"), []);

  // Later movement does not overwrite the original drop completion timestamp.
  const retry = tracker.observe(
    watch.userId,
    dropAt[0],
    dropAt[1],
    watch.endsAt + COURIER_SETTLE_GRACE_MS + 60_000,
  );
  assert.deepEqual(retry, both);

  // Clearing pickup keeps entry until drop is also persisted.
  tracker.markPersisted(watch.userId, watch.id, "pickup");
  assert.equal(tracker.has(watch.userId, watch.id), true);
  assert.deepEqual(tracker.pendingAll(), [both[1]]);

  // Clearing drop removes the completed entry.
  tracker.markPersisted(watch.userId, watch.id, "drop");
  assert.equal(tracker.has(watch.userId, watch.id), false);
  assert.equal(tracker.observedFor(watch.userId, watch.id), null);
  assert.deepEqual(tracker.pendingAll(), []);
});

test("CourierTracker reconciles persisted D1 state without losing pending milestones", () => {
  const tracker = new CourierTracker();
  const watch = makeWatch({ pickupObservedAt: NOW });
  const dropAt = COURIER_DROPS[watch.drop].at;

  // Already-completed D1 rows are ignored on initial track.
  tracker.track({
    ...watch,
    id: "c_done0000000000",
    dropObservedAt: NOW + 5000,
  });
  assert.equal(tracker.has(watch.userId, "c_done0000000000"), false);

  tracker.track(watch);
  tracker.observe(watch.userId, dropAt[0], dropAt[1], NOW + 20_000);

  // Re-hydrating an unflushed row from D1 keeps the local pending drop timestamp.
  tracker.track({ ...watch, pickupObservedAt: NOW, dropObservedAt: null });
  assert.deepEqual(tracker.observedFor(watch.userId, watch.id), {
    pickupObservedAt: NOW,
    dropObservedAt: NOW + 20_000,
  });

  // Re-hydrating once D1 confirms drop clears pending and removes the entry.
  tracker.track({
    ...watch,
    pickupObservedAt: NOW,
    dropObservedAt: NOW + 20_000,
  });
  assert.equal(tracker.has(watch.userId, watch.id), false);

  // Reconciling a pending pickup with a persisted pickup clears pending pickup.
  const second = makeWatch({ id: "c_second00000000", pickupObservedAt: null });
  tracker.track(second);
  const pickupAt = COURIER_PICKUPS[second.pickup].at;
  tracker.observe(second.userId, pickupAt[0], pickupAt[1], NOW + 1000);
  tracker.track({ ...second, pickupObservedAt: NOW + 900 });
  assert.deepEqual(tracker.pendingAll(second.userId, second.id), []);
  assert.equal(
    tracker.observedFor(second.userId, second.id)?.pickupObservedAt,
    NOW + 900,
  );
  // Forget removes entries that have no pending writes.
  tracker.forget(second.userId);
  assert.equal(tracker.has(second.userId, second.id), false);
});

test("CourierTracker prunes expired contracts with no pending writes and handles partial lists", () => {
  const tracker = new CourierTracker();
  const expired = makeWatch({ id: "c_expired0000000" });
  const active = makeWatch({
    id: "c_active00000000",
    endsAt: NOW + 300_000,
    pickupObservedAt: NOW,
  });
  tracker.track(expired);
  tracker.track(active);

  tracker.prune(expired.endsAt + COURIER_SETTLE_GRACE_MS + 1);
  assert.equal(tracker.has(expired.userId, expired.id), false);
  assert.equal(tracker.has(active.userId, active.id), true);

  // markPersisted on unknown user/claim is a safe no-op.
  tracker.markPersisted("u_missing", "c_missing0000000", "pickup");
  tracker.forget("u_missing");
  tracker.forget(active.userId);
  assert.equal(tracker.has(active.userId, active.id), false);
});

test("CourierTracker restores durably persisted pending milestones and reconciles route metadata", () => {
  const tracker = new CourierTracker();
  const watch = makeWatch({ id: "c_restore0000000", pickupObservedAt: null });

  // Restore drop before pickup; tracker orders pickup ahead of drop.
  tracker.restorePending([
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "drop",
      observedAt: NOW + 20_000,
    },
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "pickup",
      observedAt: NOW + 1000,
    },
  ]);
  assert.deepEqual(tracker.observedFor(watch.userId, watch.id), {
    pickupObservedAt: NOW + 1000,
    dropObservedAt: NOW + 20_000,
  });
  assert.deepEqual(tracker.pendingAll(watch.userId, watch.id), [
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "pickup",
      observedAt: NOW + 1000,
    },
    {
      id: watch.id,
      userId: watch.userId,
      milestone: "drop",
      observedAt: NOW + 20_000,
    },
  ]);

  // Reconciling with the DB watch restores metadata without dropping pending timestamps.
  tracker.track({ ...watch, pickupObservedAt: null, dropObservedAt: null });
  assert.deepEqual(tracker.observedFor(watch.userId, watch.id), {
    pickupObservedAt: NOW + 1000,
    dropObservedAt: NOW + 20_000,
  });
  tracker.markPersisted(watch.userId, watch.id, "pickup");
  tracker.markPersisted(watch.userId, watch.id, "drop");
  assert.equal(tracker.has(watch.userId, watch.id), false);

  // Restoring a pending pickup then hydrating metadata lets observe() advance to drop.
  const second = makeWatch({ id: "c_restore_pick00", pickupObservedAt: null });
  tracker.restorePending([
    {
      id: second.id,
      userId: second.userId,
      milestone: "pickup",
      observedAt: NOW + 500,
    },
  ]);
  tracker.track({ ...second, pickupObservedAt: null, dropObservedAt: null });
  const dropAt = COURIER_DROPS[second.drop].at;
  const out = tracker.observe(second.userId, dropAt[0], dropAt[1], NOW + 9000);
  assert.deepEqual(out, [
    {
      id: second.id,
      userId: second.userId,
      milestone: "pickup",
      observedAt: NOW + 500,
    },
    {
      id: second.id,
      userId: second.userId,
      milestone: "drop",
      observedAt: NOW + 9000,
    },
  ]);
});
