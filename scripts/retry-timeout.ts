// The longest a retried browser test may run, and the clamp that enforces it
// (e2e/test-map.ts wraps testInfo.setTimeout with it; library only, no CLI). A test that timed out
// must not burn its full budget again on the retry.

/** A retry may run at most this long, however long its first attempt was allowed. */
export const RETRY_TIMEOUT_MS = 180_000;

/** Playwright reads 0 as "no timeout", so 0 and anything over the cap become the cap. */
export function retryTimeout(ms: number): number {
  return ms <= 0 || ms > RETRY_TIMEOUT_MS ? RETRY_TIMEOUT_MS : ms;
}
