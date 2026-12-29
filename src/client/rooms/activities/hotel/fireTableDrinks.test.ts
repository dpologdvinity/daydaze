// Tests for the hotel pool deck's fire table drinks (#2061): the champagne
// coupe and the colored spritz tumbler stand there only at the adult tier.
import assert from "node:assert/strict";
import { test } from "node:test";
import { fireTableDrinks } from "./fireTableDrinks.ts";

test("the adult tier sets out a coupe and a spritz tumbler", () => {
  const drinks = fireTableDrinks(true);
  assert.deepEqual(
    drinks.map((d) => [d.glass, d.liquid]),
    [
      ["coupe", "#e8d890"],
      ["tumbler", "#e07a6a"],
    ],
  );
});

test("the 13+ tier sets out only tumblers of cola and water", () => {
  const drinks = fireTableDrinks(false);
  assert.ok(drinks.every((d) => d.glass === "tumbler"));
  assert.deepEqual(
    drinks.map((d) => d.liquid),
    ["#3a2418", "#cfe8f0"],
  );
});
