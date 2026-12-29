// The Velvet Room's specials board: 13+ players read mocktails and lemonade.
import assert from "node:assert/strict";
import test from "node:test";
import { specialsBoard } from "./velvetRoom.ts";

test("the teen board names no alcohol and shares no line with the adult one", () => {
  const teen = specialsBoard("teen");
  assert.doesNotMatch(
    teen.lines.join("\n"),
    /negroni|house red|wine|mule|sour|velvet hour|cherry smoke|gin\b|rum\b/i,
  );
  assert.equal(teen.lines.length, 6);
  assert.deepEqual(
    teen.lines.filter((l) => specialsBoard("adult").lines.includes(l)),
    [],
  );
});

test("the adult board keeps the cocktails and house wine", () => {
  assert.match(specialsBoard("adult").lines.join("\n"), /Pink Negroni/);
  assert.match(specialsBoard("adult").lines.join("\n"), /House red/);
});
