// The arcade bar's tap board: 13+ players read soda taps, 18+ players read beer.
import assert from "node:assert/strict";
import test from "node:test";
import { tapBoard } from "./arcadeBar.ts";

const BEER = /\b(ale|ipa|lager|cider|stout|wine)\b/i;

test("the teen tap board lists no alcohol", () => {
  const { title, lines } = tapBoard("teen");
  assert.doesNotMatch([title, ...lines].join("\n"), BEER);
  assert.equal(lines.length, 5);
});

test("the adult tap board keeps the beer list", () => {
  assert.match(tapBoard("adult").lines.join("\n"), /Pale Ale/);
});
