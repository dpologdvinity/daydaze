// Unit tests for pure dev panel helpers: hour formatting, FPS/budget tones,
// and editable-target detection for the backquote toggle shortcut.
import { test } from "node:test";
import assert from "node:assert/strict";
import { budgetTone, formatHour, fpsTone, isEditableTarget } from "./format.ts";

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
