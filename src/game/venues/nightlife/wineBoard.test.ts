// Cellar 214's by-the-glass board: 13+ players read juices.
import assert from "node:assert/strict";
import test from "node:test";
import { glassBoard } from "./wineBar.ts";

const ALCOHOL = /\b(pinot|grenache|cab\.|wine|sherry|cider)\b/i;

test("the teen board names no alcohol and shares no line with the adult one", () => {
  const teen = glassBoard("teen");
  assert.doesNotMatch(teen.lines.join("\n"), ALCOHOL);
  assert.equal(teen.lines.length, 6);
  assert.deepEqual(
    teen.lines.filter((l) => glassBoard("adult").lines.includes(l)),
    [],
  );
});

test("the adult board keeps the wines", () => {
  assert.match(glassBoard("adult").lines.join("\n"), /Pinot Gris/);
});
