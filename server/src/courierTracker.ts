// Pure in-memory tracker for active courier contracts watched by a city
// RoomInstance. Tracks server-observed pickup/drop milestones and retains
// failed D1 writes with their original timestamps until flushed. Rules for what
// counts as a pickup or drop live in progressCore.ts; roomInstance.ts feeds
// this tracker positions and writes the results through progressStore.ts.
// State is per Durable Object instance, so restorePending rebuilds it after
// hibernation from the SQLite rows the room host keeps.

import {
  COURIER_SETTLE_GRACE_MS,
  observeCourierPosition,
  type ActiveCourierWatch,
  type ObservedCourierMilestones,
} from "./progressCore.ts";

/** The two checkpoints of a courier contract the server observes. */
export type CourierMilestone = "pickup" | "drop";

/** An observed milestone whose D1 write failed; kept with its original
 * `observedAt` time until a later flush succeeds. */
export type PendingCourierMilestone = {
  id: string;
  userId: string;
  milestone: CourierMilestone;
  observedAt: number;
};

/** One contract: the watch (route, deadline, observed times) plus milestones
 * observed here whose D1 write has not been confirmed yet. */
type TrackedEntry = {
  watch: ActiveCourierWatch;
  pending: Partial<ObservedCourierMilestones>;
};

/** Emits pickup before drop so D1's ordering guard accepts both in order. */
function pendingOf(entry: TrackedEntry): PendingCourierMilestone[] {
  const out: PendingCourierMilestone[] = [];
  if (entry.pending.pickupObservedAt != null)
    out.push({
      id: entry.watch.id,
      userId: entry.watch.userId,
      milestone: "pickup",
      observedAt: entry.pending.pickupObservedAt,
    });
  if (entry.pending.dropObservedAt != null)
    out.push({
      id: entry.watch.id,
      userId: entry.watch.userId,
      milestone: "drop",
      observedAt: entry.pending.dropObservedAt,
    });
  return out;
}

/** True while any observed milestone still awaits a successful D1 write. */
function hasPending(entry: TrackedEntry): boolean {
  return (
    entry.pending.pickupObservedAt != null ||
    entry.pending.dropObservedAt != null
  );
}

/** Tracks active courier contracts for players connected to a city room copy. */
export class CourierTracker {
  /** Contracts by player id; a player may hold more than one at a time. */
  private readonly byUser = new Map<string, TrackedEntry[]>();

  /** Restores durably persisted pending milestones after hibernation or restart. */
  restorePending(items: readonly PendingCourierMilestone[]): void {
    const ordered = [...items].sort((a, b) =>
      a.milestone === b.milestone ? 0 : a.milestone === "pickup" ? -1 : 1,
    );
    for (const item of ordered) {
      const list = this.byUser.get(item.userId) ?? [];
      let entry = list.find((candidate) => candidate.watch.id === item.id);
      if (!entry) {
        // Route and deadline are unknown after a restart (pickup/drop -1, endsAt
        // 0 are placeholders); track() fills them in when D1 reports the contract.
        entry = {
          watch: {
            id: item.id,
            userId: item.userId,
            pickup: -1,
            drop: -1,
            endsAt: 0,
            pickupObservedAt: null,
            dropObservedAt: null,
          },
          pending: {},
        };
        this.byUser.set(item.userId, [...list, entry]);
      }
      if (item.milestone === "pickup") {
        entry.pending.pickupObservedAt ??= item.observedAt;
        entry.watch = {
          ...entry.watch,
          pickupObservedAt: entry.watch.pickupObservedAt ?? item.observedAt,
        };
      } else {
        entry.pending.dropObservedAt ??= item.observedAt;
        entry.watch = {
          ...entry.watch,
          dropObservedAt: entry.watch.dropObservedAt ?? item.observedAt,
        };
      }
    }
  }

  /** Registers or reconciles an active contract from the Worker or D1. */
  track(watch: ActiveCourierWatch): void {
    const existingList = this.byUser.get(watch.userId) ?? [];
    const existing = existingList.find((entry) => entry.watch.id === watch.id);
    if (existing) {
      // Restore route metadata if this entry was reconstructed from pending SQLite.
      existing.watch = {
        ...existing.watch,
        pickup:
          existing.watch.pickup >= 0 ? existing.watch.pickup : watch.pickup,
        drop: existing.watch.drop >= 0 ? existing.watch.drop : watch.drop,
        endsAt:
          existing.watch.endsAt > 0 ? existing.watch.endsAt : watch.endsAt,
      };
      // Persisted D1 timestamps are authoritative; preserve local pending
      // milestones whose D1 write has not landed yet.
      if (watch.pickupObservedAt !== null) {
        existing.watch = {
          ...existing.watch,
          pickupObservedAt: watch.pickupObservedAt,
        };
        delete existing.pending.pickupObservedAt;
      }
      if (watch.dropObservedAt !== null) {
        existing.watch = {
          ...existing.watch,
          dropObservedAt: watch.dropObservedAt,
        };
        delete existing.pending.dropObservedAt;
      }
      if (existing.watch.dropObservedAt !== null && !hasPending(existing)) {
        this.removeEntry(watch.userId, watch.id);
      }
      return;
    }
    // A contract already dropped in D1 needs no watching.
    if (watch.dropObservedAt !== null) return;
    this.byUser.set(watch.userId, [
      ...existingList,
      { watch: { ...watch }, pending: {} },
    ]);
  }

  /** Whether a contract is currently tracked for the given player. */
  has(userId: string, claimId: string): boolean {
    return (
      this.byUser.get(userId)?.some((entry) => entry.watch.id === claimId) ??
      false
    );
  }

  /** Current server-observed milestones for a tracked contract, or null. */
  observedFor(
    userId: string,
    claimId: string,
  ): ObservedCourierMilestones | null {
    const entry = this.byUser
      .get(userId)
      ?.find((item) => item.watch.id === claimId);
    if (!entry) return null;
    return {
      pickupObservedAt: entry.watch.pickupObservedAt,
      dropObservedAt: entry.watch.dropObservedAt,
    };
  }

  /**
   * Advances tracked contracts for `userId` at accepted city position `(x, z)`.
   * Returns all pending milestones that still need persisting to D1 (including
   * retries from earlier failed writes, keeping their original timestamps).
   */
  observe(
    userId: string,
    x: number,
    z: number,
    now: number,
  ): PendingCourierMilestone[] {
    this.prune(now);
    const list = this.byUser.get(userId);
    if (!list) return [];
    const out: PendingCourierMilestone[] = [];
    for (const entry of list) {
      const next = observeCourierPosition(entry.watch, x, z, now);
      if (next) {
        entry.watch = next.contract;
        if (next.milestone === "pickup")
          entry.pending.pickupObservedAt = next.observedAt;
        else entry.pending.dropObservedAt = next.observedAt;
      }
      out.push(...pendingOf(entry));
    }
    return out;
  }

  /** Clears a persisted milestone and drops completed contracts with no pending writes. */
  markPersisted(
    userId: string,
    claimId: string,
    milestone: CourierMilestone,
  ): void {
    const entry = this.byUser
      .get(userId)
      ?.find((item) => item.watch.id === claimId);
    if (!entry) return;
    if (milestone === "pickup") delete entry.pending.pickupObservedAt;
    else delete entry.pending.dropObservedAt;
    if (entry.watch.dropObservedAt !== null && !hasPending(entry)) {
      this.removeEntry(userId, claimId);
    }
  }

  /** Lists all milestones awaiting D1 persistence, optionally scoped to one player. */
  pendingAll(userId?: string, claimId?: string): PendingCourierMilestone[] {
    const lists =
      userId !== undefined
        ? [this.byUser.get(userId) ?? []]
        : [...this.byUser.values()];
    const out: PendingCourierMilestone[] = [];
    for (const list of lists) {
      for (const entry of list) {
        if (claimId !== undefined && entry.watch.id !== claimId) continue;
        out.push(...pendingOf(entry));
      }
    }
    return out;
  }

  /** Drops entries for `userId` that have no pending milestones waiting to flush. */
  forget(userId: string): void {
    const list = this.byUser.get(userId);
    if (!list) return;
    const kept = list.filter(hasPending);
    if (kept.length === 0) this.byUser.delete(userId);
    else this.byUser.set(userId, kept);
  }

  /** Prunes expired contracts unless they hold an unflushed drop completion timestamp. */
  prune(now: number): void {
    for (const [userId, list] of this.byUser) {
      // Keep an entry while it is unexpired and undropped, or while any write
      // is unflushed (dropObservedAt pending is the most valuable timestamp).
      const kept = list.filter(
        (entry) =>
          entry.pending.dropObservedAt != null ||
          (entry.watch.dropObservedAt === null &&
            entry.watch.endsAt + COURIER_SETTLE_GRACE_MS >= now) ||
          hasPending(entry),
      );
      if (kept.length === 0) this.byUser.delete(userId);
      else if (kept.length !== list.length) this.byUser.set(userId, kept);
    }
  }

  /** Deletes one contract, and the player's list when it becomes empty. */
  private removeEntry(userId: string, claimId: string): void {
    const list = this.byUser.get(userId);
    if (!list) return;
    const kept = list.filter((entry) => entry.watch.id !== claimId);
    if (kept.length === 0) this.byUser.delete(userId);
    else this.byUser.set(userId, kept);
  }
}
