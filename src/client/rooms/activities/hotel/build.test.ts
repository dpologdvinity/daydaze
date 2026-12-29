// Tests for the hotel pool deck's fire table (#2061): the champagne coupe and
// the colored tumbler stand there only at the adult tier.
import assert from "node:assert/strict";
import { test } from "node:test";
import { installFakeCanvas } from "../../../testing/fakeCanvas.test.ts";
import { Kit } from "../../shops/food/real/kit.ts";
import { buildPoolDeck, FIRE_TABLE_ADULT_DRINKS } from "./build.ts";

/** Every liquid color the deck passes to `Kit.cyl` (drinks are gloss cylinders). */
function glossColors(
  t: { after: (fn: () => void) => void },
  adult: boolean,
): string[] {
  installFakeCanvas(t); // the deck paints its signs on canvases
  const kit = new Kit();
  const colors: string[] = [];
  const cyl = kit.cyl.bind(kit);
  kit.cyl = (finish, color, ...rest) => {
    if (finish === "gloss") colors.push(String(color));
    return cyl(finish, color, ...rest);
  };
  buildPoolDeck(kit, adult);
  return colors;
}

test("the adult tier keeps the coupe and tumbler liquids", (t) => {
  const colors = glossColors(t, true);
  for (const drink of FIRE_TABLE_ADULT_DRINKS)
    assert.ok(colors.includes(drink), `${drink} on the fire table`);
});

test("the 13+ tier has no cocktail liquids but still sets drinks out", (t) => {
  const colors = glossColors(t, false);
  for (const drink of FIRE_TABLE_ADULT_DRINKS)
    assert.ok(!colors.includes(drink), `${drink} is hidden at 13+`);
  assert.ok(colors.includes("#3a2418"), "a cola stands there instead");
});
