// Unit tests for pure dev panel helpers: hour formatting, FPS/budget tones,
// and editable-target detection for the backquote toggle shortcut.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  budgetTone,
  formatHour,
  fpsTone,
  isEditableTarget,
  parseSecondsInput,
  pushSample,
  sampleStats,
} from "./format.ts";

test("formatHour pads hours and minutes", () => {
  assert.equal(formatHour(0), "00:00");
  assert.equal(formatHour(6.5), "06:30");
  assert.equal(formatHour(21.5), "21:30");
  assert.equal(formatHour(24), "00:00");
});

test("fpsTone classifies neutral, bad, warn, and good", () => {
  assert.equal(fpsTone(0), "neutral");
  assert.equal(fpsTone(-5), "neutral");
  assert.equal(fpsTone(29), "bad");
  assert.equal(fpsTone(30), "warn");
  assert.equal(fpsTone(54), "warn");
  assert.equal(fpsTone(55), "good");
  assert.equal(fpsTone(60), "good");
});

test("budgetTone handles inclusive and exclusive limits", () => {
  assert.equal(budgetTone(0, 250), "neutral");
  // inclusive (default, e.g. lights <= 4)
  assert.equal(budgetTone(3, 4, true), "good");
  assert.equal(budgetTone(4, 4, true), "good");
  assert.equal(budgetTone(5, 4, true), "warn");
  assert.equal(budgetTone(6, 4, true), "bad");
  // exclusive (e.g. calls < 250)
  assert.equal(budgetTone(249, 250, false), "good");
  assert.equal(budgetTone(250, 250, false), "warn");
  assert.equal(budgetTone(312, 250, false), "warn");
  assert.equal(budgetTone(313, 250, false), "bad");
});

test("isEditableTarget detects form controls and contentEditable", () => {
  assert.equal(isEditableTarget(null), false);
  assert.equal(isEditableTarget({ tagName: "DIV" }), false);
  assert.equal(isEditableTarget({ tagName: "INPUT" }), true);
  assert.equal(isEditableTarget({ tagName: "TEXTAREA" }), true);
  assert.equal(isEditableTarget({ tagName: "SELECT" }), true);
  assert.equal(
    isEditableTarget({ tagName: "DIV", isContentEditable: true }),
    true,
  );
});

test("pushSample appends and caps without mutating input", () => {
  const input = [1, 2, 3];
  const out = pushSample(input, 4, 3);
  assert.deepEqual(input, [1, 2, 3]);
  assert.deepEqual(out, [2, 3, 4]);
  assert.deepEqual(pushSample([1, 2], Number.NaN, 3), [1, 2]);
  assert.deepEqual(pushSample([1, 2], 3, 0), [1, 2]);
  assert.deepEqual(pushSample([], 10, 2), [10]);
});

test("sampleStats computes min, avg, max and handles empty or non-finite inputs", () => {
  assert.deepEqual(sampleStats([]), { min: 0, avg: 0, max: 0 });
  assert.deepEqual(sampleStats([Number.NaN, Infinity]), {
    min: 0,
    avg: 0,
    max: 0,
  });
  assert.deepEqual(sampleStats([10, 20, 30, Number.NaN]), {
    min: 10,
    avg: 20,
    max: 30,
  });
});

test("parseSecondsInput treats blank and junk as no override, not 0", () => {
  assert.equal(parseSecondsInput(""), null);
  assert.equal(parseSecondsInput("  "), null);
  assert.equal(parseSecondsInput("abc"), null);
  assert.equal(parseSecondsInput("0"), 0);
  assert.equal(parseSecondsInput("12.5"), 12.5);
});
