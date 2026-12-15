// Tests for the phone venue card's expand timer (venueCard.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import { VENUE_EXPAND_MS, isExpanded, toggleExpiry } from "./venueCard.ts";

test("a tap opens the card for four seconds", () => {
  const expiry = toggleExpiry(null, 1000);
  assert.equal(expiry, 1000 + VENUE_EXPAND_MS);
  assert.equal(isExpanded(expiry, 1000 + VENUE_EXPAND_MS - 1), true);
  assert.equal(isExpanded(expiry, 1000 + VENUE_EXPAND_MS), false);
});

test("a tap while open closes it at once", () => {
  assert.equal(toggleExpiry(5000, 2000), null);
});

test("a tap after the card expired opens it again", () => {
  assert.equal(toggleExpiry(5000, 6000), 6000 + VENUE_EXPAND_MS);
});

test("a closed card is not expanded", () => {
  assert.equal(isExpanded(null, 0), false);
});
