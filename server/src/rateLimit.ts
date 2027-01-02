// Token-bucket rate limits for the Worker and room copies: the named budgets
// (movement, chat, login, reports and more) and a limiter that keeps buckets in
// a Map or Durable Object storage. Times are in milliseconds; refill rates are
// tokens per second.

/** A bucket's size and how many tokens it regains per second. */
export type RateLimit = { capacity: number; refillPerSecond: number };

/** Clients send ~15 Hz; the burst absorbs packets bunched by network jitter. */
export const MOVEMENT_LIMIT: RateLimit = { capacity: 8, refillPerSecond: 15 };
/** Chat lines for signed-in players: a burst of 3, then one every 2 seconds. */
export const ACCOUNT_CHAT_LIMIT: RateLimit = {
  capacity: 3,
  refillPerSecond: 1 / 2,
};
/**
 * Chat lines for guests, stricter than accounts: a burst of 2, then one every 4
 * seconds.
 */
export const GUEST_CHAT_LIMIT: RateLimit = {
  capacity: 2,
  refillPerSecond: 1 / 4,
};
/** Emotes per player: a burst of 3, then one a second. */
export const EMOTE_LIMIT: RateLimit = { capacity: 3, refillPerSecond: 1 };

// Per IP address. Login has a per-account bucket against password guessing and
// a wider one against trying many accounts.
/** Login attempts per username: a burst of 5, then one every 12 seconds. */
export const LOGIN_ACCOUNT_LIMIT: RateLimit = {
  capacity: 5,
  refillPerSecond: 1 / 12,
};
/** Login attempts per IP address: looser than per account, since NATs share one. */
export const LOGIN_ADDRESS_LIMIT: RateLimit = {
  capacity: 20,
  refillPerSecond: 1 / 6,
};
/** New accounts per IP address: 3, then one every 10 minutes. */
export const SIGNUP_LIMIT: RateLimit = {
  capacity: 3,
  refillPerSecond: 1 / 600,
};
/** New guest sessions per IP address: 10, then one every 30 seconds. */
export const GUEST_LIMIT: RateLimit = { capacity: 10, refillPerSecond: 1 / 30 };
// Per player, plus a wider budget per IP address for shared connections.
/** Reports per player: 5, then one a minute. */
export const REPORT_LIMIT: RateLimit = { capacity: 5, refillPerSecond: 1 / 60 };
/** Blocks per player: 20, then one every 6 seconds. */
export const BLOCK_LIMIT: RateLimit = { capacity: 20, refillPerSecond: 1 / 6 };
/** Progress writes per player: a burst of 6 games, then one every 10 seconds. */
export const PROGRESS_LIMIT: RateLimit = {
  capacity: 6,
  refillPerSecond: 1 / 10,
};
/** Save uploads per player: a burst of 6, then one every 4 seconds (the
 * client debounces by 4 s and flushes on page hide). */
export const SAVE_LIMIT: RateLimit = { capacity: 6, refillPerSecond: 1 / 4 };
/** Shared save budget, enough for four players uploading every four seconds. */
export const SAVE_ADDRESS_LIMIT: RateLimit = {
  capacity: 30,
  refillPerSecond: 1,
};
/** Progress writes per IP address, shared by everyone behind it. */
export const PROGRESS_ADDRESS_LIMIT: RateLimit = {
  capacity: 60,
  refillPerSecond: 1 / 2,
};
/** Reports per IP address, shared by everyone behind it. */
export const REPORT_ADDRESS_LIMIT: RateLimit = {
  capacity: 15,
  refillPerSecond: 1 / 20,
};
/** Blocks per IP address, shared by everyone behind it. */
export const BLOCK_ADDRESS_LIMIT: RateLimit = {
  capacity: 60,
  refillPerSecond: 1 / 2,
};

/** A set of token buckets, one per key (a player id or an address). */
export type RateLimiter = {
  /** Spends one token for `key` at `now` (ms); false when the bucket is empty. */
  take(key: string, now: number): boolean;
  /** Milliseconds until `take` would succeed; 0 when it would now. */
  retryAfterMs(key: string, now: number): number;
  /** Drops `key`'s bucket, so its next `take` starts from a full one. */
  forget(key: string): void;
};

/** Tokens left and the time (ms) they were counted. */
export type Bucket = { tokens: number; at: number };
/** Where buckets live: a Map by default, or Durable Object storage. */
export type BucketStore = {
  get(key: string): Bucket | undefined;
  set(key: string, bucket: Bucket): void;
  delete(key: string): void;
};

/** Token bucket per key; a new key starts full. Only `take` writes. */
export function createRateLimiter(
  { capacity, refillPerSecond }: RateLimit,
  buckets: BucketStore = new Map(),
): RateLimiter {
  if (!(capacity >= 1 && Number.isFinite(capacity)))
    throw new RangeError("Invalid capacity");
  if (!(refillPerSecond > 0 && Number.isFinite(refillPerSecond)))
    throw new RangeError("Invalid refill rate");
  function refill(key: string, now: number) {
    const bucket = buckets.get(key);
    if (!bucket) return { tokens: capacity, at: now };
    // Keep the latest time seen so a backwards clock cannot refill twice.
    const at = Math.max(bucket.at, now);
    return {
      tokens: Math.min(
        capacity,
        bucket.tokens + ((at - bucket.at) / 1000) * refillPerSecond,
      ),
      at,
    };
  }
  return {
    take(key, now) {
      const { tokens, at } = refill(key, now);
      const allowed = tokens >= 1;
      buckets.set(key, { tokens: allowed ? tokens - 1 : tokens, at });
      return allowed;
    },
    retryAfterMs(key, now) {
      const { tokens } = refill(key, now);
      return tokens >= 1
        ? 0
        : Math.ceil(((1 - tokens) / refillPerSecond) * 1000);
    },
    forget(key) {
      buckets.delete(key);
    },
  };
}

/** Street notes per player (a car hitting walkers, a car stopping): a burst
 * of 6, then one a second. */
export const STREET_LIMIT: RateLimit = { capacity: 6, refillPerSecond: 1 };
/** Moves in a game between two players: a card game's pace, with room for a
 * burst of invites and answers. */
export const GAME_LIMIT: RateLimit = { capacity: 10, refillPerSecond: 2 };
/** Flipping lights and screens in an apartment: a few quick taps, then a
 * steady couple a second, so nobody can strobe the room. */
export const USE_LIMIT: RateLimit = { capacity: 8, refillPerSecond: 2 };
/** Opening runway walks: a burst of 2, then one every 20 seconds. */
export const WALK_LIMIT: RateLimit = { capacity: 2, refillPerSecond: 1 / 20 };
/** Voting on runway walks: a burst of 4, then one every 2 seconds. */
export const VOTE_LIMIT: RateLimit = { capacity: 4, refillPerSecond: 1 / 2 };
/** Starting dance battles: a burst of 2, then one every 30 seconds. */
export const BATTLE_LIMIT: RateLimit = { capacity: 2, refillPerSecond: 1 / 30 };
/** Voting on dance battles: a burst of 4, then one every 2 seconds. */
export const BATTLE_VOTE_LIMIT: RateLimit = {
  capacity: 4,
  refillPerSecond: 1 / 2,
};
/** Crowd reaction pops during a dance battle: a burst of 6, then one a second. */
export const BATTLE_REACT_LIMIT: RateLimit = {
  capacity: 6,
  refillPerSecond: 1,
};
