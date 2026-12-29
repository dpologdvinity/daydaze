// La Noche's especiales board: 13+ players read non-alcoholic drinks.
import assert from "node:assert/strict";
import test from "node:test";
import { specialsBoard } from "./laNoche.ts";

const ALCOHOL = /\b(mojito|daiq\w*|paloma|cuba libre|cerveza|beer|rum|wine)\b/i;

test("the teen board lists no alcohol and shares no line with the adult one", () => {
  const teen = specialsBoard("teen");
  assert.doesNotMatch(teen.lines.join("\n"), ALCOHOL);
  assert.equal(teen.lines.length, 5);
  assert.deepEqual(
    teen.lines.filter((l) => specialsBoard("adult").lines.includes(l)),
    [],
  );
});

test("the adult board keeps the cocktails and cerveza", () => {
  assert.match(specialsBoard("adult").lines.join("\n"), /Cerveza/);
});
