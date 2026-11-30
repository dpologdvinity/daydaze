// Timed lyrics and the credit line of a recorded Creative Commons karaoke song.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creditLine, lyricsAt } from "./karaokeLyrics.ts";
import type { LyricLine } from "./karaokeTypes.ts";

const LINES: readonly LyricLine[] = [
  { at: 2, text: "first" },
  { at: 6, text: "second" },
  { at: 9.5, text: "third" },
];

test("before the first line there is no current line, only the next", () => {
  assert.deepEqual(lyricsAt(LINES, 0), { current: null, next: "first" });
});

test("a line is current from its time until the next line's", () => {
  assert.deepEqual(lyricsAt(LINES, 2), { current: "first", next: "second" });
  assert.deepEqual(lyricsAt(LINES, 5.99), { current: "first", next: "second" });
  assert.deepEqual(lyricsAt(LINES, 6), { current: "second", next: "third" });
});

test("after the last line it stays on screen with nothing next", () => {
  assert.deepEqual(lyricsAt(LINES, 60), { current: "third", next: null });
});

test("a song with no lyrics shows nothing", () => {
  assert.deepEqual(lyricsAt([], 5), { current: null, next: null });
});

test("the credit line names the artist and the exact license", () => {
  assert.equal(
    creditLine({ artist: "Josh Woodward", license: "CC BY 4.0" }),
    "Song by Josh Woodward, CC BY 4.0",
  );
});
