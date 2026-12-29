// The phone venue card's expand timer, as pure functions so Node tests cover
// it. A tap opens the card for `VENUE_EXPAND_MS`; a tap while it is open
// closes it at once. The expiry is a timestamp, so a stale timer cannot
// close a card that was opened again.

/** How long a tap keeps the phone venue card open. */
export const VENUE_EXPAND_MS = 4000;

/**
 * The new expiry after a tap: null (closed) when the card is open at `now`,
 * else `now + ttl` (open for `ttl` ms). Pure: the caller passes the clock.
 */
export function toggleExpiry(
  expiry: number | null,
  now: number,
  ttl: number = VENUE_EXPAND_MS,
): number | null {
  return isExpanded(expiry, now) ? null : now + ttl;
}

/** True while the card is open: an expiry that is still in the future. */
export function isExpanded(expiry: number | null, now: number): boolean {
  return expiry !== null && now < expiry;
}
