// The Back Room's framed list: 13+ players read mocktails, 18+ players read cocktails.
import assert from "node:assert/strict";
import test from "node:test";
import { menuBoard } from "./backRoom.ts";

const ALCOHOL = /\b(martini|rye|wine|beer|gin|whiskey|bourbon)\b/i;

test("the teen list names no alcohol and differs from the adult one", () => {
  const teen = menuBoard("teen");
  assert.doesNotMatch([teen.title, ...teen.lines].join("\n"), ALCOHOL);
  assert.equal(teen.lines.length, 5);
  assert.deepEqual(
    teen.lines.filter((l) => menuBoard("adult").lines.includes(l)),
    [],
  );
});

test("the adult list keeps the cocktails", () => {
  assert.match(menuBoard("adult").lines.join("\n"), /House Martini/);
});
