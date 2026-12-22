// Weekly fashion show themes: rotation on Monday UTC boundaries, valid tags
// and hero garments, and outfit matching against a theme.
import { test } from "node:test";
import assert from "node:assert/strict";
import { STYLES } from "./closet.ts";
import { GARMENTS } from "./wardrobe.ts";
import { THEMES, themeMatch, themeOfWeek } from "./fashionShow.ts";

test("THEMES has eight unique ids with valid styles and hero garments", () => {
  assert.equal(THEMES.length, 8);
  const ids = new Set(THEMES.map((t) => t.id));
  assert.equal(ids.size, 8);
  const styleSet = new Set<string>(STYLES);
  const garmentSet = new Set<string>(GARMENTS.map((g) => g.id));
  for (const theme of THEMES) {
    for (const s of theme.styles) {
      assert.ok(styleSet.has(s), `${theme.id}: unknown style ${s}`);
    }
    for (const h of theme.heroes) {
      assert.ok(garmentSet.has(h), `${theme.id}: unknown hero ${h}`);
    }
  }
});

test("themeOfWeek changes at Monday 00:00 UTC and stays fixed across Saturday night", () => {
  // 2026-12-20 is a Sunday; 2026-12-21 is a Monday.
  const sunEnd = Date.UTC(2026, 11, 20, 23, 59, 59);
  const monStart = Date.UTC(2026, 11, 21, 0, 0, 0);
  assert.notEqual(themeOfWeek(sunEnd).id, themeOfWeek(monStart).id);

  // Runway night: Saturday 23:00 UTC to Sunday 05:00 UTC.
  const satNight = Date.UTC(2026, 11, 19, 23, 0, 0);
  const sunEarly = Date.UTC(2026, 11, 20, 5, 0, 0);
  assert.equal(themeOfWeek(satNight).id, themeOfWeek(sunEarly).id);
});

test("themeMatch scores hero dresses, off-theme fits, half fits, color families and empty wear", () => {
  const y2k = THEMES.find((t) => t.id === "y2k");
  const thrift = THEMES.find((t) => t.id === "thrift-flip");
  const allBlack = THEMES.find((t) => t.id === "all-black");
  assert.ok(y2k && thrift && allBlack);

  // Empty wear is 0, never NaN.
  assert.equal(themeMatch({}, y2k), 0);
  assert.ok(Number.isFinite(themeMatch({}, allBlack)));

  // Hero-only dress returns 1.
  assert.equal(
    themeMatch(
      { dress: { id: "vintage-sweater-dress", color: "#556677" } },
      thrift,
    ),
    1,
  );

  // Fully off-theme fit returns 0.
  assert.equal(
    themeMatch({ dress: { id: "flapper-dress", color: "#ffddaa" } }, allBlack),
    0,
  );

  // One of two matching slots (all-black theme matches by colorFamilyOf).
  assert.equal(
    themeMatch(
      {
        top: { id: "classic-tee", color: "#111111" },
        bottom: { id: "track-pants", color: "#eeeeee" },
      },
      allBlack,
    ),
    0.5,
  );

  // Both matching in all-black.
  assert.equal(
    themeMatch(
      {
        top: { id: "classic-tee", color: "#101010" },
        bottom: { id: "track-pants", color: "#0a0a0a" },
      },
      allBlack,
    ),
    1,
  );
});
