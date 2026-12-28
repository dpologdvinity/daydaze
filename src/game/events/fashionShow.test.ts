// Tests for the Catwalk fashion show themes, weekly rotation and outfit matching.
import assert from "node:assert/strict";
import { test } from "node:test";
import { STYLES } from "../avatar/closet.ts";
import { GARMENTS } from "../avatar/wardrobe.ts";
import {
  fitScore,
  nightBonus,
  npcVerdict,
  outfitRead,
  THEMES,
  themeMatch,
  themeOfWeek,
  verdictLevel,
} from "./fashionShow.ts";

const GARMENT_IDS = new Set<string>(GARMENTS.map((g) => g.id));
const STYLE_SET = new Set<string>(STYLES);

test("THEMES has eight unique ids using valid styles and garment ids", () => {
  assert.equal(THEMES.length, 8);
  const ids = new Set(THEMES.map((t) => t.id));
  assert.equal(ids.size, 8);
  for (const theme of THEMES) {
    assert.ok(theme.label.length > 0, theme.id);
    assert.ok(theme.blurb.length > 0, theme.id);
    for (const style of theme.styles) {
      assert.ok(STYLE_SET.has(style), `${theme.id}: unknown style ${style}`);
    }
    for (const hero of theme.heroes) {
      assert.ok(GARMENT_IDS.has(hero), `${theme.id}: unknown hero ${hero}`);
    }
  }
});

test("themeOfWeek changes at Monday 00:00 UTC and holds across Saturday night", () => {
  const sundayEnd = Date.UTC(2026, 11, 20, 23, 59, 59);
  const mondayStart = Date.UTC(2026, 11, 21, 0, 0, 0);
  assert.notEqual(themeOfWeek(sundayEnd).id, themeOfWeek(mondayStart).id);

  // Runway night runs Saturday 23:00 UTC to Sunday 05:00 UTC.
  const satNight = Date.UTC(2026, 11, 19, 23, 0, 0);
  const sunMorning = Date.UTC(2026, 11, 20, 5, 0, 0);
  assert.equal(themeOfWeek(satNight).id, themeOfWeek(sunMorning).id);
});

test("themeMatch returns 0 (finite, not NaN) for an empty wear", () => {
  const y2k = THEMES.find((t) => t.id === "y2k");
  assert.ok(y2k);
  const score = themeMatch({}, y2k);
  assert.equal(score, 0);
  assert.ok(Number.isFinite(score));
});

test("themeMatch scores hero dress, off-theme fit, half match, and all-black", () => {
  const redCarpet = THEMES.find((t) => t.id === "red-carpet");
  const allBlack = THEMES.find((t) => t.id === "all-black");
  const y2k = THEMES.find((t) => t.id === "y2k");
  assert.ok(redCarpet && allBlack && y2k);

  // Hero-only dress: 1/1 + 0.25 hero bonus clamped to 1.
  assert.equal(
    themeMatch({ dress: { id: "sequin-gown", color: "#d4af37" } }, redCarpet),
    1,
  );

  // Fully off-theme fit: 0.
  assert.equal(
    themeMatch({ top: { id: "denim-shirt", color: "#3b82f6" } }, redCarpet),
    0,
  );

  // One of two matching slots (no hero): 0.5.
  assert.equal(
    themeMatch(
      {
        top: { id: "zip-hoodie", color: "#888888" },
        bottom: { id: "denim-shorts", color: "#3b82f6" },
      },
      y2k,
    ),
    0.5,
  );

  // All-black matches by colorFamilyOf, regardless of garment style.
  assert.equal(
    themeMatch(
      {
        top: { id: "denim-shirt", color: "#111111" },
        bottom: { id: "denim-shorts", color: "#151515" },
      },
      allBlack,
    ),
    1,
  );
  assert.equal(
    themeMatch(
      {
        top: { id: "denim-shirt", color: "#111111" },
        bottom: { id: "denim-shorts", color: "#ffffff" },
      },
      allBlack,
    ),
    0.5,
  );
});

test("fitScore covers zero, max, and the three-voter floor", () => {
  assert.equal(fitScore({ slay: 0, cute: 0, voters: 0 }, 0, 0), 0);
  assert.equal(fitScore({ slay: 7, cute: 0, voters: 7 }, 1, 11), 100);

  // One Slay from one voter scores as if three voted (2 / 6 = 1/3 -> 50/3 ≈ 17).
  const oneVoter = fitScore({ slay: 1, cute: 0, voters: 1 }, 0, 0);
  const threeVoters = fitScore({ slay: 1, cute: 0, voters: 3 }, 0, 0);
  assert.equal(oneVoter, threeVoters);
  assert.equal(oneVoter, 17);
});

test("npcVerdict is deterministic with 7 voters and favors higher theme match", () => {
  const a = npcVerdict(0.8, 9, 12345);
  const b = npcVerdict(0.8, 9, 12345);
  assert.deepEqual(a, b);
  assert.equal(a.voters, 7);
  assert.ok(a.slay + a.cute <= 7);

  let lowSlays = 0;
  let highSlays = 0;
  for (let seed = 1; seed <= 100; seed++) {
    lowSlays += npcVerdict(0.1, 9, seed).slay;
    highSlays += npcVerdict(0.9, 9, seed).slay;
  }
  assert.ok(
    highSlays > lowSlays,
    `expected highSlays (${highSlays}) > lowSlays (${lowSlays})`,
  );
});

test("outfitRead names a match: on theme from 0.75, half there from 0.4", () => {
  assert.equal(outfitRead(1), "On theme");
  assert.equal(outfitRead(0.75), "On theme");
  assert.equal(outfitRead(0.74), "Half there");
  assert.equal(outfitRead(0.4), "Half there");
  assert.equal(outfitRead(0.39), "Off theme");
  assert.equal(outfitRead(0), "Off theme");
});

test("nightBonus doubles the fit-check award on Runway night only", () => {
  assert.equal(nightBonus(40, false), 40);
  assert.equal(nightBonus(40, true), 80);
  assert.equal(nightBonus(0, true), 0);
});

test("verdictLevel maps slay and cute votes to 0..1", () => {
  assert.equal(verdictLevel({ slay: 0, cute: 0, voters: 0 }), 0);
  assert.equal(verdictLevel({ slay: 0, cute: 0, voters: 7 }), 0);
  assert.equal(verdictLevel({ slay: 7, cute: 0, voters: 7 }), 1);
  assert.equal(verdictLevel({ slay: 0, cute: 7, voters: 7 }), 0.5);
});
