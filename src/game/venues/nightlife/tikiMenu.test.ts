// The Coconut Grove's grog list: 13+ players read fruit coolers.
import assert from "node:assert/strict";
import test from "node:test";
import { menuBoard } from "./tikiBar.ts";

const ALCOHOL =
  /\b(tai|zombie|painkiller|grog|jungle bird|punch|rum|wine|beer)\b/i;

test("the teen list names no alcohol and shares no line with the adult one", () => {
  const teen = menuBoard("teen");
  assert.doesNotMatch([teen.title, ...teen.lines].join("\n"), ALCOHOL);
  assert.equal(teen.lines.length, 5);
  assert.deepEqual(
    teen.lines.filter((l) => menuBoard("adult").lines.includes(l)),
    [],
  );
});

test("the adult list keeps the grogs", () => {
  assert.match(menuBoard("adult").lines.join("\n"), /Zombie/);
});
