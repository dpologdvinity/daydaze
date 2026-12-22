// A signed-in player's save goes up to the server a few seconds after the
// last change, so a burst of edits (dressing up, decorating) is one upload.

type Timers = {
  set: (fn: () => void, ms: number) => number;
  clear: (id: number) => void;
};

export function createSaveSync<T>({
  put,
  delayMs,
  timers,
}: {
  put: (value: T) => void;
  delayMs: number;
  timers: Timers;
}) {
  let waiting: { value: T } | null = null;
  let timer: number | null = null;
  const stop = () => {
    if (timer !== null) timers.clear(timer);
    timer = null;
  };
  const flush = () => {
    stop();
    if (!waiting) return;
    const { value } = waiting;
    waiting = null;
    put(value);
  };
  return {
    push(value: T) {
      waiting = { value };
      stop();
      timer = timers.set(flush, delayMs);
    },
    flush,
    cancel() {
      stop();
      waiting = null;
    },
  };
}

/** Saves go up only for an account, and only once its own cloud save has
 * come down: a stale local save must never overwrite the account's. */
export function mayPush(
  me: { isGuest: boolean } | null,
  cloudReady: boolean,
): boolean {
  return !!me && !me.isGuest && cloudReady;
}

/** Whether the account's save stays loaded across a refresh of who we are:
 * yes for the same account (a room change), no for anyone else. */
export function stillReady(
  before: { id: string } | null,
  ready: boolean,
  after: { id: string } | null,
): boolean {
  return ready && !!before && !!after && before.id === after.id;
}

/**
 * Merges a fetched cloud save with any local edits made while the fetch was
 * pending. Any top-level key changed between `base` (captured before fetch)
 * and `current` wins over `cloud`, except `serverOwned` keys which always
 * come from `cloud`.
 */
export function mergeCloudSave<T extends object>(
  base: T,
  current: T,
  cloud: T,
  serverOwned: readonly string[] = [],
): { save: T; dirty: boolean } {
  if (JSON.stringify(current) === JSON.stringify(base)) {
    return { save: cloud, dirty: false };
  }
  const merged: T = { ...cloud };
  let dirty = false;
  for (const key of Object.keys(current)) {
    if (serverOwned.includes(key)) continue;
    const before = JSON.stringify(Reflect.get(base, key));
    const now = JSON.stringify(Reflect.get(current, key));
    if (now !== before) {
      Reflect.set(merged, key, Reflect.get(current, key));
      dirty = true;
    }
  }
  return { save: merged, dirty };
}
