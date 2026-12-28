// The chat bar collapse rule: a phone opens on tap and closes on send or
// Escape; a desktop is always open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { nextChatPhase, shownChatPhase } from "./chatState.ts";

test("on a phone a tap opens the collapsed bar", () => {
  assert.equal(nextChatPhase("collapsed", "tap", true), "open");
});

test("on a phone sending a message or Escape collapses the open bar", () => {
  assert.equal(nextChatPhase("open", "sent", true), "collapsed");
  assert.equal(nextChatPhase("open", "escape", true), "collapsed");
});

test("an empty send keeps the input open", () => {
  assert.equal(nextChatPhase("open", "empty", true), "open");
});

test("a second tap while open stays open", () => {
  assert.equal(nextChatPhase("open", "tap", true), "open");
});

test("off a phone the bar is always open", () => {
  for (const event of ["tap", "sent", "empty", "escape"] as const)
    assert.equal(nextChatPhase("collapsed", event, false), "open");
  assert.equal(shownChatPhase("collapsed", false), "open");
  assert.equal(shownChatPhase("collapsed", true), "collapsed");
  assert.equal(shownChatPhase("open", true), "open");
});
