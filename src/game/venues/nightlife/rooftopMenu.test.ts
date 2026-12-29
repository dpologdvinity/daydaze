// The Skylark's chalk menu: 13+ players read mocktails and sodas.
import assert from "node:assert/strict";
import test from "node:test";
import { menuBoard } from "./rooftop.ts";

const ALCOHOL =
  /\b(spritz|old fashioned|ros[eé]|mezcal|mule|draft beer|wine|gin|rum)\b/i;

test("the teen menu names no alcohol and shares no line with the adult one", () => {
  const teen = menuBoard("teen");
  assert.doesNotMatch(teen.lines.join("\n"), ALCOHOL);
  assert.equal(teen.lines.length, 5);
  assert.deepEqual(
    teen.lines.filter((l) => menuBoard("adult").lines.includes(l)),
    [],
  );
});

test("the adult menu keeps the cocktails and draft beer", () => {
  assert.match(menuBoard("adult").lines.join("\n"), /Draft beer/);
});
