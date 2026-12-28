// Drinking rules by content tier, absorption/clearing, hangover relief, and listeners.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setActiveTier } from "../../game/core/age.ts";
import { HANGOVER_SECONDS, type Drink } from "../../game/effects/buzz.ts";
import {
  ageBuzz,
  drink,
  getBuzz,
  getHangover,
  hasAlcohol,
  onBuzzChange,
  passTime,
  relieve,
  setDrinkListener,
  setSoftDrinkListener,
} from "./drunk.ts";

function resetDrunk(
  prevSoft: (() => void) | null,
  prevDrink: ((kind: Drink) => void) | null,
) {
  setActiveTier("teen");
  setSoftDrinkListener(prevSoft);
  setDrinkListener(prevDrink);
  // First step absorbs and clears any BAC (converting peak >= 0.08 to hangover);
  // second step clears any hangover and fed timer without firing listeners.
  ageBuzz(100_000);
  ageBuzz(HANGOVER_SECONDS * 2);
}

test("a drink at 13+ leaves the player sober and notifies the soft-drink listener", (t) => {
  let softDrinks = 0;
  let adultDrinks = 0;
  let changes = 0;
  const prevSoft = setSoftDrinkListener(() => softDrinks++);
  const prevDrink = setDrinkListener(() => adultDrinks++);
  const unsubscribe = onBuzzChange(() => changes++);
  t.after(() => {
    unsubscribe();
    resetDrunk(prevSoft, prevDrink);
  });

  drink("shot");
  assert.equal(getBuzz(), 0);
  assert.equal(hasAlcohol(), false);
  assert.equal(softDrinks, 1);
  assert.equal(adultDrinks, 0);
  assert.equal(changes, 0);
});

test("at 18+ drinks absorb, fire listeners, build a hangover, and ease with water", (t) => {
  let softDrinks = 0;
  const taken: string[] = [];
  let changes = 0;
  const prevSoft = setSoftDrinkListener(() => softDrinks++);
  const prevDrink = setDrinkListener((kind) => taken.push(kind));
  t.after(() => resetDrunk(prevSoft, prevDrink));
  setActiveTier("adult");
  const unsubscribe = onBuzzChange(() => changes++);

  drink("cocktail");
  drink("cocktail");
  drink("cocktail");
  assert.equal(softDrinks, 0);
  assert.deepEqual(taken, ["cocktail", "cocktail", "cocktail"]);
  assert.equal(hasAlcohol(), true);
  assert.equal(changes, 3);

  // ageBuzz advances silently without notifying listeners; let absorption push
  // BAC past the 0.08 hangover threshold before clearing.
  ageBuzz(150);
  assert.equal(changes, 3);
  assert.ok(getBuzz() > 0.32);

  // eating notifies listeners and does not clear alcohol
  relieve("food");
  assert.equal(changes, 4);
  assert.equal(hasAlcohol(), true);

  // unsubscribing stops further notifications
  unsubscribe();
  passTime(100_000);
  assert.equal(changes, 4);
  assert.equal(hasAlcohol(), false);
  assert.equal(getBuzz(), 0);
  const hangover = getHangover();
  assert.ok(hangover > 0);

  // water eases the hangover and notifies active listeners
  let waterChanges = 0;
  const unsubWater = onBuzzChange(() => waterChanges++);
  t.after(unsubWater);
  relieve("drink");
  assert.equal(waterChanges, 1);
  assert.ok(getHangover() < hangover);

  passTime(HANGOVER_SECONDS * 2);
  assert.equal(waterChanges, 2);
  assert.equal(getHangover(), 0);

  // clearing listeners keeps drink() safe in both tiers
  setSoftDrinkListener(null);
  setDrinkListener(null);
  drink("beer");
  setActiveTier("teen");
  drink("beer");
});
