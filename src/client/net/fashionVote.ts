// Online fashion show vote store for the Catwalk: tracks open walks from
// `walk` server broadcasts, lets you vote once per walk ("Slay" or "Cute"),
// and resolves the walker's own pending `verdict` when their walk closes.
//
// Memory only: nothing is saved, and offline there are no open walks.
// Late joiners only see walks opened after they entered (the server enforces
// the same eligibility snapshot on every vote).

import type { Verdict } from "../../game/events/fashionShow.ts";
import type { VoteMark } from "../../net/networkProtocol.ts";
import type {
  OnlineSession,
  SessionEvents,
} from "../../net/client/OnlineSession.ts";
import { createStore } from "../rooms/shared/store.ts";
import { onlineSession } from "./session.ts";

/** Minimal subset of `OnlineSession` used by the fashion vote store. */
export type FashionVoteSession = Pick<
  OnlineSession,
  "identity" | "sendWalk" | "sendVote"
> & {
  readonly remotePlayers: ReadonlyMap<string, { readonly name: string | null }>;
  on<K extends "walk" | "verdict" | "leave" | "snapshot">(
    event: K,
    listener: (payload: SessionEvents[K]) => void,
  ): () => void;
};

/** How long a remote walk stays in the strip before expiring client-side. */
export const WALK_TTL_MS = 30_000;

/** How long the walker waits for a server verdict before falling back to NPCs. */
export const VERDICT_TIMEOUT_MS = 3_000;

/** An open runway walk shown in the "Rate the fit" strip. */
export type OpenWalk = {
  id: string;
  name: string;
  walk: number;
  voted: boolean;
  openedAt: number;
};

/** Open walks in the current Catwalk room copy. */
export const fashionVotes = createStore<{ walks: OpenWalk[] }>({ walks: [] });

type PendingVerdict = {
  resolve: (verdict: Verdict | null) => void;
  timer: ReturnType<typeof setTimeout>;
};

let activeSession: FashionVoteSession | null = null;
let expiryTimer: ReturnType<typeof setTimeout> | null = null;
let pendingVerdict: PendingVerdict | null = null;

function clearExpiryTimer() {
  if (expiryTimer !== null) {
    clearTimeout(expiryTimer);
    expiryTimer = null;
  }
}

function dropExpired(now: number) {
  const { walks } = fashionVotes.get();
  const kept = walks.filter((w) => w.openedAt + WALK_TTL_MS > now);
  if (kept.length !== walks.length) fashionVotes.set({ walks: kept });
}

function scheduleExpiry(now: () => number) {
  clearExpiryTimer();
  const { walks } = fashionVotes.get();
  if (walks.length === 0) return;
  const earliest = Math.min(...walks.map((w) => w.openedAt + WALK_TTL_MS));
  const wait = Math.max(0, earliest - now());
  expiryTimer = setTimeout(() => {
    expiryTimer = null;
    dropExpired(now());
    scheduleExpiry(now);
  }, wait);
}

/** Cancels any in-flight verdict wait, resolving it to `null`. */
export function cancelVerdictWait(): void {
  if (!pendingVerdict) return;
  const { resolve, timer } = pendingVerdict;
  pendingVerdict = null;
  clearTimeout(timer);
  resolve(null);
}

/** Announces opening your runway walk to the server; no-op offline. */
export function startRemoteWalk(
  session: FashionVoteSession | null = activeSession ?? onlineSession(),
): boolean {
  return session?.sendWalk(true) ?? false;
}

/** Announces closing your runway walk to the server; no-op offline. */
export function stopRemoteWalk(
  session: FashionVoteSession | null = activeSession ?? onlineSession(),
): boolean {
  return session?.sendWalk(false) ?? false;
}

/**
 * Waits for the server's `verdict` for our own walk, resolving to `null` if
 * offline, cancelled, or no verdict arrives within `timeoutMs`.
 */
export function awaitVerdict(
  timeoutMs = VERDICT_TIMEOUT_MS,
  session: FashionVoteSession | null = activeSession ?? onlineSession(),
): Promise<Verdict | null> {
  if (!session) return Promise.resolve(null);
  cancelVerdictWait();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingVerdict = null;
      resolve(null);
    }, timeoutMs);
    pendingVerdict = { resolve, timer };
  });
}

/**
 * Casts one positive vote for an open walk and marks it "Voted" locally so a
 * second tap cannot send again. Returns false offline, when already voted, or
 * if the walk is gone or expired.
 */
export function castVote(
  id: string,
  walk: number,
  mark: VoteMark,
  session: FashionVoteSession | null = activeSession ?? onlineSession(),
  now: number = Date.now(),
): boolean {
  if (!session) return false;
  dropExpired(now);
  const { walks } = fashionVotes.get();
  const entry = walks.find((w) => w.id === id && w.walk === walk);
  if (!entry || entry.voted) return false;
  if (!session.sendVote(id, walk, mark)) return false;
  fashionVotes.set({
    walks: walks.map((w) =>
      w.id === id && w.walk === walk ? { ...w, voted: true } : w,
    ),
  });
  return true;
}

/**
 * Subscribes to `walk`, `verdict`, `leave`, and `snapshot` events on `session`
 * while the player is in the Catwalk. Returns an unsubscribe that also clears
 * the store, expiry timer, and any pending verdict wait.
 */
export function listenForFashionVotes(
  session: FashionVoteSession | null = onlineSession(),
  now: () => number = Date.now,
): () => void {
  const clear = () => {
    clearExpiryTimer();
    cancelVerdictWait();
    if (activeSession === session) activeSession = null;
    fashionVotes.set({ walks: [] });
  };
  if (!session) return clear;
  activeSession = session;
  const offs = [
    session.on("walk", ({ id, on, walk }) => {
      if (id === session.identity()?.id) return;
      const t = now();
      const rest = fashionVotes
        .get()
        .walks.filter((w) => w.id !== id && w.openedAt + WALK_TTL_MS > t);
      if (on) {
        const name = session.remotePlayers.get(id)?.name ?? "Guest";
        fashionVotes.set({
          walks: [...rest, { id, name, walk, voted: false, openedAt: t }],
        });
      } else {
        fashionVotes.set({ walks: rest });
      }
      scheduleExpiry(now);
    }),
    session.on("verdict", ({ id, slay, cute, voters }) => {
      if (id !== session.identity()?.id || !pendingVerdict) return;
      const { resolve, timer } = pendingVerdict;
      pendingVerdict = null;
      clearTimeout(timer);
      resolve({ slay, cute, voters });
    }),
    session.on("leave", (id) => {
      const { walks } = fashionVotes.get();
      const kept = walks.filter((w) => w.id !== id);
      if (kept.length !== walks.length) {
        fashionVotes.set({ walks: kept });
        scheduleExpiry(now);
      }
    }),
    session.on("snapshot", () => {
      const t = now();
      const { walks } = fashionVotes.get();
      const kept = walks.filter(
        (w) => session.remotePlayers.has(w.id) && w.openedAt + WALK_TTL_MS > t,
      );
      if (kept.length !== walks.length) {
        fashionVotes.set({ walks: kept });
        scheduleExpiry(now);
      }
    }),
  ];
  return () => {
    offs.forEach((off) => off());
    clear();
  };
}
