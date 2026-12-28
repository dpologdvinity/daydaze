// The closet's scaling tools: style tags, name search, favorites and saved
// outfits, and the cleaning that keeps old or tampered saves loading.
import { setActiveTier } from "../core/age.ts";
import { DEFAULT_BODY } from "./body.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COLOR_FAMILIES,
  GARMENT_STYLES,
  MAX_OUTFITS,
  MAX_LOOKS,
  saveLook,
  deleteLook,
  NO_CLOSET,
  STYLES,
  cleanCloset,
  colorFamilyOf,
  deleteOutfit,
  favoriteKey,
  filterClosetItems,
  filterGarments,
  saveOutfit,
  toggleFavorite,
  toggleItemFavorite,
  JEWELRY_STYLES,
} from "./closet.ts";
import { JEWELRY } from "./jewelry.ts";
import {
  DEFAULT_LOOK,
  DEFAULT_SWIM,
  BINDIS,
  EYESHADOWS,
  GLASSES,
  LIPS,
  PIERCING_STYLES,
  SHOES,
} from "./look.ts";
import { ownsGarment } from "../economy/shop.ts";
import { GARMENTS, encodeWear, outfitWear, putOn } from "./wardrobe.ts";

const jeansWear = encodeWear(outfitWear("jeans", "#3fe0d0"));

test("every garment has at least one style", () => {
  for (const g of GARMENTS)
    assert.ok(GARMENT_STYLES[g.id].length > 0, `${g.id} has no style`);
});

test("the cultural filter finds the Filipino and Japanese garments", () => {
  const ids: string[] = filterGarments(GARMENTS, { style: "cultural" }, []).map(
    (g) => g.id,
  );
  for (const id of ["barong", "kimona", "filipiniana", "kimono"])
    assert.ok(ids.includes(id), `${id} is not cultural`);
});

test("filterGarments searches names, case-insensitively and by word", () => {
  const found = filterGarments(GARMENTS, { query: "  HOODIE " }, []);
  assert.deepEqual(found.map((g) => g.id).sort(), [
    "cropped-hoodie",
    "hoodie-dress",
    "velour-hoodie",
    "zip-hoodie",
  ]);
  assert.equal(filterGarments(GARMENTS, { query: "zzzz" }, []).length, 0);
  assert.equal(
    filterGarments(GARMENTS, { query: "" }, []).length,
    GARMENTS.filter((g) => !("adultOnly" in g)).length,
  );
});

test("filterGarments narrows by style and to favorites", () => {
  const formal = filterGarments(GARMENTS, { style: "formal" }, []);
  assert.ok(formal.some((g) => g.id === "suit-jacket"));
  assert.ok(formal.every((g) => GARMENT_STYLES[g.id].includes("formal")));
  const picks = filterGarments(GARMENTS, { favoritesOnly: true }, ["tee"]);
  assert.deepEqual(
    picks.map((g) => g.id),
    ["tee"],
  );
});

test("favorites come first, in catalog order otherwise", () => {
  const tops = GARMENTS.filter((g) => g.slot === "top");
  const sorted = filterGarments(tops, {}, ["suit-jacket"]);
  assert.equal(sorted[0]?.id, "suit-jacket");
  assert.equal(sorted[1]?.id, tops[0]?.id);
});

test("toggleFavorite adds and removes, ignoring unknown ids", () => {
  const on = toggleFavorite(NO_CLOSET, "tee");
  assert.deepEqual(on.favorites, ["tee"]);
  assert.deepEqual(toggleFavorite(on, "tee").favorites, []);
  assert.equal(toggleFavorite(NO_CLOSET, "nope"), NO_CLOSET);
});

test("saveOutfit stores a valid wear under a trimmed name, replacing a repeat", () => {
  const a = saveOutfit(NO_CLOSET, "  Brunch ", jeansWear);
  assert.deepEqual(a.outfits, [{ name: "Brunch", wear: jeansWear }]);
  const other = saveOutfit(a, "Evening", jeansWear);
  const updatedWear = encodeWear(outfitWear("jeans", "#123456"));
  const b = saveOutfit(other, "brunch", updatedWear);
  assert.deepEqual(b.outfits, [
    { name: "brunch", wear: updatedWear },
    { name: "Evening", wear: jeansWear },
  ]);
  assert.equal(saveOutfit(NO_CLOSET, "", jeansWear), NO_CLOSET);
  assert.equal(saveOutfit(NO_CLOSET, "x".repeat(25), jeansWear), NO_CLOSET);
  assert.equal(saveOutfit(NO_CLOSET, "Bad", "nonsense#fff"), NO_CLOSET);
});

test("saveOutfit stops at the cap rather than dropping an older outfit", () => {
  let closet = NO_CLOSET;
  for (let i = 0; i < MAX_OUTFITS + 3; i++)
    closet = saveOutfit(closet, `Fit ${i}`, jeansWear);
  assert.equal(closet.outfits.length, MAX_OUTFITS);
  assert.equal(closet.outfits[0]?.name, "Fit 0");
});

test("deleteOutfit removes by name", () => {
  const closet = saveOutfit(NO_CLOSET, "Brunch", jeansWear);
  assert.deepEqual(deleteOutfit(closet, "Brunch").outfits, []);
});

test("cleanCloset keeps what validates: old saves have none", () => {
  assert.deepEqual(cleanCloset(undefined), NO_CLOSET);
  assert.deepEqual(cleanCloset("x"), NO_CLOSET);
  const cleaned = cleanCloset({
    favorites: ["tee", "tee", "nope", 4],
    outfits: [
      { name: "Ok", wear: jeansWear },
      { name: "Bad wear", wear: "tee#ff0000" },
      { name: "", wear: jeansWear },
      { name: "Ok", wear: jeansWear },
      { name: "Wrong type", wear: 4 },
      null,
    ],
  });
  assert.deepEqual(cleaned.favorites, ["tee"]);
  assert.deepEqual(cleaned.outfits, [{ name: "Ok", wear: jeansWear }]);
});

test("filterGarments includes boutique shop garments", () => {
  const hoodies = filterGarments(GARMENTS, { query: "hoodie" }, []);
  const ids = hoodies.map((g) => g.id);
  assert.ok(ids.includes("velour-hoodie"));
  assert.ok(ids.includes("cropped-hoodie"));
});

test("STYLES includes seasonal and cultural tags", () => {
  for (const tag of ["summer", "winter", "festive", "cultural"] as const) {
    assert.ok(STYLES.includes(tag), `missing style ${tag}`);
  }
});

test("filterClosetItems searches and filters shoes, piercings, makeup, and accessories", () => {
  const boots = filterClosetItems("shoe", SHOES, { query: "boot" }, []);
  assert.ok(boots.length > 0);
  assert.ok(boots.every((s) => s.label.toLowerCase().includes("boot")));

  const cultural = filterClosetItems(
    "bindi",
    BINDIS,
    { style: "cultural" },
    [],
  );
  assert.ok(cultural.length > 0);

  const reds = filterClosetItems("lip", LIPS, { color: "red" }, []);
  assert.ok(reds.length > 0);
  assert.ok(COLOR_FAMILIES.includes("red"));

  const favKey = favoriteKey("piercing", PIERCING_STYLES[0].id);
  const picks = filterClosetItems(
    "piercing",
    PIERCING_STYLES,
    { favoritesOnly: true },
    [favKey],
  );
  assert.deepEqual(
    picks.map((p) => p.id),
    [PIERCING_STYLES[0].id],
  );
});

test("toggleItemFavorite and cleanCloset support non-garment categories", () => {
  const glassId = GLASSES[0].id;
  const key = favoriteKey("glasses", glassId);
  const added = toggleItemFavorite(NO_CLOSET, "glasses", glassId);
  assert.deepEqual(added.favorites, [key]);
  assert.deepEqual(toggleItemFavorite(added, "glasses", glassId).favorites, []);
  assert.equal(toggleItemFavorite(NO_CLOSET, "glasses", "nope"), NO_CLOSET);
  assert.deepEqual(
    cleanCloset({ favorites: [key, "glasses:nope"], outfits: [] }).favorites,
    [key],
  );
});

test("cleanCloset drops favorites named after inherited properties", () => {
  assert.deepEqual(
    cleanCloset({ favorites: ["constructor:x", "toString:y"], outfits: [] })
      .favorites,
    [],
  );
});

test("the color filter reads eyeshadow hex ids and skips colorless catalogs", () => {
  const blues = filterClosetItems("shadow", EYESHADOWS, { color: "blue" }, []);
  assert.ok(blues.length > 0);
  // shoes carry no catalog color, so a color pick leaves them all listed
  assert.equal(
    filterClosetItems("shoe", SHOES, { color: "blue" }, []).length,
    SHOES.length,
  );
});

test("the footwear style filter groups new boots with winter shoes", () => {
  const winter = filterClosetItems("shoe", SHOES, { style: "winter" }, []);
  assert.ok(winter.some(({ id }) => id === "hero-boots-1"));
  assert.ok(winter.some(({ id }) => id === "pirate-boots"));
  assert.ok(winter.every(({ id }) => id.includes("boot")));
  for (const [style, id] of [
    ["formal", "slingback-heels"],
    ["summer", "gladiator-sandals"],
    ["sporty", "sneakers"],
  ] as const) {
    assert.ok(
      filterClosetItems("shoe", SHOES, { style }, []).some(
        (shoe) => shoe.id === id,
      ),
      id,
    );
  }
});

test("lip colors remain available under the glam style filter", () => {
  assert.deepEqual(filterClosetItems("lip", LIPS, { style: "glam" }, []), LIPS);
});

test("jewelry is searchable and filterable by style, and every piece is tagged", () => {
  const summer = filterClosetItems("jewelry", JEWELRY, { style: "summer" }, []);
  assert.ok(summer.some((p) => p.id === "chain-anklet"));
  assert.ok(!summer.some((p) => p.id === "watch-classic"));
  const hoops = filterClosetItems("jewelry", JEWELRY, { query: "hoop" }, []);
  assert.ok(hoops.length >= 4 && hoops.every((p) => /hoop/i.test(p.label)));
  for (const piece of JEWELRY)
    assert.ok(JEWELRY_STYLES[piece.id].length > 0, piece.id);
  const key = favoriteKey("jewelry", "locket");
  assert.equal(key, "jewelry:locket");
});

test("colorFamilyOf splits browns and oranges out of red, pink and gold", () => {
  const expected: Record<string, readonly string[]> = {
    brown: [
      "#4a261c", // Chocolate
      "#4e2a24", // Espresso nude
      "#6e3d32", // Cocoa
      "#8a5a48", // Mocha
      "#8e5442", // Cinnamon
      "#a8705a", // Toffee
      "#b06a4a", // 90s caramel
      "#b5543a", // Terracotta
      "#9c3b2a", // Brick matte
      "#c98a7e", // Rosy beige
      "#8a5a3c", // Bronze shadow
      "#804000", // dark saturated brown
      "#663300", // dark chestnut lipstick
      "#7a3b00", // dark saturated cinnamon lipstick
      "#4c2600", // darkest saturated brown, under the black cutoff
    ],
    orange: [
      "#f2a07b", // Peach fizz
      "#ff8a63", // Papaya
      "#ff6f61", // Coral pop
      "#ff7a2f", // Tangerine
      "#ff6a00", // Neon orange
    ],
    red: ["#b5121b", "#c8102e", "#5c0a1e", "#e33b1f"],
    pink: ["#f0a6b8", "#e8338a", "#ff5c7a", "#d38f8a"],
    gold: ["#c9a24a", "#ffb02e", "#f7e2b5"],
    purple: ["#4a1030"], // Plum noir
    black: ["#000000", "#1a0d00", "#120a06", "#1c1c1c"],
  };
  for (const [family, hexes] of Object.entries(expected)) {
    for (const hex of hexes) assert.equal(colorFamilyOf(hex), family, hex);
  }
  assert.ok(COLOR_FAMILIES.includes("brown"));
  assert.ok(COLOR_FAMILIES.includes("orange"));
});

test("saved looks copy the entire character, replace names and delete independently of outfits", () => {
  const body = { ...DEFAULT_BODY, height: 72 };
  const look = { ...DEFAULT_LOOK, hairColor: "#123456" };
  const swim = { ...DEFAULT_SWIM, color: "#654321" };
  const base = saveOutfit(NO_CLOSET, "Clothes", jeansWear);
  const saved = saveLook(base, "  Evening  ", look, body, swim);
  assert.deepEqual(saved.looks, [{ name: "Evening", look, body, swim }]);
  look.hairColor = "#abcdef";
  body.height = 20;
  swim.color = "#abcdef";
  assert.equal(saved.looks?.[0]?.look.hairColor, "#123456");
  assert.equal(saved.looks?.[0]?.body.height, 72);
  assert.equal(saved.looks?.[0]?.swim.color, "#654321");
  const replaced = saveLook(saved, "evening", look, body, swim);
  assert.equal(replaced.looks?.length, 1);
  assert.deepEqual(replaced.looks?.[0], { name: "evening", look, body, swim });
  const deleted = deleteLook(replaced, "EVENING");
  assert.deepEqual(deleted.looks, []);
  assert.deepEqual(deleted.outfits, base.outfits);
});

test("saved looks reject bad names and keep existing looks at capacity", () => {
  let closet = NO_CLOSET;
  for (let i = 0; i < MAX_LOOKS; i++) {
    closet = saveLook(
      closet,
      `Look ${i}`,
      DEFAULT_LOOK,
      DEFAULT_BODY,
      DEFAULT_SWIM,
    );
  }
  assert.equal(
    saveLook(closet, "Extra", DEFAULT_LOOK, DEFAULT_BODY, DEFAULT_SWIM),
    closet,
  );
  assert.equal(
    saveLook(closet, " ", DEFAULT_LOOK, DEFAULT_BODY, DEFAULT_SWIM),
    closet,
  );
  assert.equal(
    saveLook(closet, "x".repeat(25), DEFAULT_LOOK, DEFAULT_BODY, DEFAULT_SWIM),
    closet,
  );
  const replaced = saveLook(
    closet,
    "look 0",
    { ...DEFAULT_LOOK, hairColor: "#123456" },
    DEFAULT_BODY,
    DEFAULT_SWIM,
  );
  assert.equal(replaced.looks?.length, MAX_LOOKS);
  assert.equal(replaced.looks?.[0]?.look.hairColor, "#123456");
});

test("saved looks survive serialization and clean corrupt records without losing other closet data", () => {
  const saved = saveLook(
    NO_CLOSET,
    "Original",
    DEFAULT_LOOK,
    DEFAULT_BODY,
    DEFAULT_SWIM,
  );
  assert.deepEqual(cleanCloset(JSON.parse(JSON.stringify(saved))), saved);
  const valid = saved.looks?.[0];
  const cleaned = cleanCloset({
    ...saved,
    looks: [
      null,
      3,
      {},
      { ...valid, name: " " },
      { ...valid, look: {} },
      { ...valid, swim: {} },
      valid,
      { ...valid, name: "ORIGINAL" },
      { ...valid, name: "Body", body: { height: 500 } },
    ],
  });
  assert.equal(cleaned.looks?.length, 2);
  assert.deepEqual(cleaned.looks?.[0], valid);
  assert.deepEqual(cleaned.looks?.[1]?.body, DEFAULT_BODY);
  assert.deepEqual(cleanCloset({ ...saved, looks: "bad" }).looks, undefined);
});

test("saved outfits, looks, and favorites respect the active clothing tier when reloaded", () => {
  const id = "punkduck-babydoll";
  const garment = GARMENTS.find((g) => g.id === id);
  assert.ok(garment);
  setActiveTier("adult");
  try {
    const wear = encodeWear(
      putOn(outfitWear("jeans", "#3fe0d0"), id, "#123456"),
    );
    const base = saveOutfit(NO_CLOSET, "Day", jeansWear);
    const adult = saveLook(
      saveOutfit(toggleFavorite(base, id), "Evening", wear),
      "Evening",
      { ...DEFAULT_LOOK, wear },
      DEFAULT_BODY,
      DEFAULT_SWIM,
    );
    assert.deepEqual(cleanCloset(adult), adult);
    assert.ok(ownsGarment(garment, []));
    assert.ok(filterGarments(GARMENTS, {}, []).some((g) => g.id === id));

    setActiveTier("teen");
    assert.deepEqual(cleanCloset(adult), base);
    assert.equal(ownsGarment(garment, []), false);
    assert.equal(
      filterGarments(GARMENTS, {}, []).some((g) => g.id === id),
      false,
    );
    assert.equal(toggleFavorite(base, id), base);
  } finally {
    setActiveTier("teen");
  }
});
