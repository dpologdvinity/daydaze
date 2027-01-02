// The mix-and-match wardrobe: garment catalog per slot, the slot rules (a
// one-piece replaces top and bottom), the wear code and how old outfit looks
// map onto their garments.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { setActiveTier } from "../core/age.ts";
import { DEFAULT_LOOK, OUTFITS, validateLook } from "./look.ts";
import {
  GARMENTS,
  OUTFIT_WEAR,
  garmentAsset,
  SLOTS,
  decodeWear,
  encodeWear,
  garmentsIn,
  gripOf,
  liningOf,
  isWearValid,
  putOn,
  recolor,
  takeOff,
  wearOf,
  type Wear,
} from "./wardrobe.ts";

const tee: Wear = {
  top: { id: "tee", color: "#ff2f9a" },
  bottom: { id: "skinny-jeans", color: "#141018" },
};

test("garment ids are unique and each sits in one known slot", () => {
  const ids = GARMENTS.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const g of GARMENTS) assert.ok(SLOTS.includes(g.slot), g.id);
  // every slot has something to wear
  for (const slot of SLOTS) assert.ok(garmentsIn(slot).length > 0, slot);
});

test("garments have distinct names within each closet slot", () => {
  const labels = new Set<string>();
  for (const garment of GARMENTS) {
    const key = `${garment.slot}:${garment.label.toLowerCase()}`;
    assert.ok(
      !labels.has(key),
      `Duplicate closet label for ${garment.id}: ${key}`,
    );
    labels.add(key);
  }
});

test("every old outfit maps to garments, so nothing is lost", () => {
  const used = new Set<string>();
  for (const { id } of OUTFITS) {
    const wear = wearOf({
      ...DEFAULT_LOOK,
      outfit: id,
      outfitColor: "#3fe0d0",
    });
    assert.ok(isWearValid(wear), id);
    for (const worn of Object.values(wear)) {
      assert.equal(worn.color, "#3fe0d0", id);
      used.add(worn.id);
    }
  }
  // every garment split from an outfit is worn by that outfit
  for (const g of GARMENTS)
    if (g.from) assert.ok(used.has(g.id), `${g.id} unused`);
  assert.deepEqual(
    Object.keys(OUTFIT_WEAR).sort(),
    OUTFITS.map((o) => o.id).sort(),
  );
});

test("the Filipiniana terno wears its matching blouse and full skirt", () => {
  const look = {
    ...DEFAULT_LOOK,
    outfit: "filipiniana-terno" as const,
    outfitColor: "#ad6188",
  };
  assert.ok(validateLook(look));
  assert.deepEqual(wearOf(look), {
    top: { id: "filipiniana", color: "#ad6188" },
    bottom: { id: "full-maxi-skirt", color: "#ad6188" },
  });
});

test("lounge pieces can be mixed separately or worn as a single robe", () => {
  const pajama = putOn(tee, "pajama-top", "#caa8d2");
  assert.deepEqual(pajama, {
    top: { id: "pajama-top", color: "#caa8d2" },
    bottom: { id: "skinny-jeans", color: "#141018" },
  });
  assert.deepEqual(putOn(pajama, "bathrobe", "#e3c2a7"), {
    dress: { id: "bathrobe", color: "#e3c2a7" },
  });
  assert.ok(garmentsIn("top").some(({ id }) => id === "pajama-top"));
  assert.ok(garmentsIn("dress").some(({ id }) => id === "bathrobe"));
});

test("a look without a wear code wears its outfit's top and bottom", () => {
  const look = {
    ...DEFAULT_LOOK,
    outfit: "jeans" as const,
    outfitColor: "#141018",
  };
  assert.deepEqual(wearOf(look), {
    top: { id: "tee", color: "#141018" },
    bottom: { id: "skinny-jeans", color: "#141018" },
  });
  // a bad code falls back to the outfit too
  assert.deepEqual(wearOf({ ...look, wear: "nope" }), wearOf(look));
});

test("wear codes round-trip and reject junk", () => {
  const layered: Wear = {
    ...tee,
    outer: { id: "fur-jacket", color: "#e8e2ff" },
    legwear: { id: "tights", color: "#141018" },
  };
  assert.deepEqual(decodeWear(encodeWear(layered)), layered);
  assert.deepEqual(
    wearOf({ ...DEFAULT_LOOK, wear: encodeWear(layered) }),
    layered,
  );
  for (const junk of [
    "",
    7,
    null,
    "tee#ff2f9a", // no bottom
    "tee#ff2f9a+skinny-jeans", // no color
    "tee#ff2f9a+skinny-jeans#zzzzzz",
    "tee#ff2f9a+white-tee#ffffff+skinny-jeans#141018", // two tops
    "sundress#ff2f9a+skinny-jeans#141018", // a one-piece over a bottom
    "tee#ff2f9a+skinny-jeans#141018+cape#000000", // unknown garment
    "tee#ff2f9a+skinny-jeans#141018+".repeat(3),
  ])
    assert.equal(decodeWear(junk), null, String(junk));
});

test("validateLook takes a valid wear code and refuses a bad one", () => {
  assert.equal(validateLook({ ...DEFAULT_LOOK, wear: encodeWear(tee) }), true);
  assert.equal(validateLook({ ...DEFAULT_LOOK, wear: "tee#ff2f9a" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, wear: 3 }), false);
});

test("a one-piece replaces the top and bottom", () => {
  const dressed = putOn(tee, "sundress", "#ffb02e");
  assert.deepEqual(dressed, { dress: { id: "sundress", color: "#ffb02e" } });
  assert.ok(isWearValid(dressed));
});

test("a top or bottom over a one-piece swaps it for separates", () => {
  const gown: Wear = {
    dress: { id: "sequin-gown", color: "#9b5cff" },
    outer: { id: "fur-wrap", color: "#e8e2ff" },
  };
  const topped = putOn(gown, "tee", "#ffb02e");
  assert.equal(topped.dress, undefined);
  assert.deepEqual(topped.top, { id: "tee", color: "#ffb02e" });
  // the missing half comes from the house look, in the one-piece's color
  assert.equal(topped.bottom?.color, "#9b5cff");
  assert.deepEqual(topped.outer, gown.outer);
  assert.ok(isWearValid(topped));
  const bottomed = putOn(gown, "cargos", "#6b7a2a");
  assert.deepEqual(bottomed.bottom, { id: "cargos", color: "#6b7a2a" });
  assert.ok(bottomed.top);
  assert.ok(isWearValid(bottomed));
});

test("outerwear and legwear layer on and come off; top and bottom stay", () => {
  const coat = putOn(tee, "puffer", "#141018");
  assert.deepEqual(coat.outer, { id: "puffer", color: "#141018" });
  assert.deepEqual({ ...coat, outer: undefined }, { ...tee, outer: undefined });
  assert.deepEqual(takeOff(coat, "outer"), tee);
  assert.deepEqual(takeOff(tee, "top"), tee);
  assert.deepEqual(takeOff(tee, "bottom"), tee);
  const legs = putOn(tee, "knee-socks", "#e8e2ff");
  assert.deepEqual(takeOff(legs, "legwear"), tee);
  // unknown garments change nothing
  assert.deepEqual(putOn(tee, "cape", "#000000"), tee);
  assert.deepEqual(putOn(tee, "tee", "nope"), tee);
});

test("recolor dyes every worn garment and keeps bad colors out", () => {
  const coat = putOn(tee, "puffer", "#141018");
  const dyed = recolor(coat, "#c9a227");
  for (const worn of Object.values(dyed)) assert.equal(worn.color, "#c9a227");
  assert.deepEqual(Object.keys(dyed).sort(), Object.keys(coat).sort());
  assert.deepEqual(recolor(coat, "red"), coat);
});

test("every closet garment has a rendered thumbnail", () => {
  const missing = GARMENTS.filter(
    ({ id }) =>
      !existsSync(
        new URL(`../../../public/closet/garment-${id}.webp`, import.meta.url),
      ),
  ).map(({ id }) => id);
  assert.deepEqual(missing, []);
});

// art/doll/blender/src/garments.json builds the downloaded tops and
// outerwear; the catalog must list each in the same slot, and a repainted one
// ("fit") must wear its source's body tuck, the only tuck its build makes.
test("the downloaded garments match the catalog and share their source's tuck", () => {
  const raw: unknown = JSON.parse(
    readFileSync(
      new URL("../../../art/doll/blender/src/garments.json", import.meta.url),
      "utf8",
    ),
  );
  assert.ok(raw && typeof raw === "object");
  const entries: [string, unknown][] = Object.entries(raw);
  for (const [id, entry] of entries) {
    assert.ok(entry && typeof entry === "object", id);
    const slot = "slot" in entry ? String(entry.slot).toLowerCase() : "";
    const g = GARMENTS.find((x) => x.id === id);
    assert.ok(g, `${id} is in GARMENTS`);
    assert.equal(g.slot, slot, `${id} slot`);
    const fit = "fit" in entry ? String(entry.fit) : id;
    assert.equal(garmentAsset(g.slot, g.id).tuck, `tuck_${fit}`, `${id} tuck`);
  }
});

test("every outfit without thumbnail: false has a rendered thumbnail", () => {
  const missing = OUTFITS.filter(
    (o) =>
      !("thumbnail" in o && o.thumbnail === false) &&
      !existsSync(
        new URL(`../../../public/closet/outfit-${o.id}.webp`, import.meta.url),
      ),
  ).map(({ id }) => id);
  assert.deepEqual(missing, []);
});

test("wear codes carry an optional fabric and round-trip", () => {
  const wear = putOn(
    putOn(tee, "tee", "#ff2f9a", "plaid"),
    "skinny-jeans",
    "#141018",
    "denim",
  );
  const code = encodeWear(wear);
  assert.equal(code, "skinny-jeans#141018~denim+tee#ff2f9a~plaid");
  assert.deepEqual(decodeWear(code), wear);
  // older codes have no fabric and still load, and an unknown fabric id is dropped
  assert.deepEqual(decodeWear("skinny-jeans#141018+tee#ff2f9a"), {
    bottom: { id: "skinny-jeans", color: "#141018" },
    top: { id: "tee", color: "#ff2f9a" },
  });
  assert.deepEqual(decodeWear("skinny-jeans#141018~nope+tee#ff2f9a"), {
    bottom: { id: "skinny-jeans", color: "#141018" },
    top: { id: "tee", color: "#ff2f9a" },
  });
  assert.equal(putOn(wear, "tee", "#ff2f9a", "nope").top?.fabric, undefined);
});

test("recolor keeps each garment's fabric", () => {
  const wear = putOn(tee, "tee", "#ff2f9a", "plaid");
  assert.equal(recolor(wear, "#00ff00").top?.fabric, "plaid");
});

test("gloves layer over a complete outfit and can be removed", () => {
  const dressed = putOn(tee, "toigo-gloves-long", "#112233");
  assert.deepEqual(dressed.top, tee.top);
  assert.deepEqual(dressed.bottom, tee.bottom);
  assert.equal(dressed.glove?.id, "toigo-gloves-long");
  assert.deepEqual(decodeWear(encodeWear(dressed)), dressed);
  assert.deepEqual(takeOff(dressed, "glove"), tee);
});

test("adult lingerie and revealing underwear are gated in every affected slot", () => {
  const restricted = [
    "punkduck-strappy-lace-thong",
    "wolgade-female-panties-01",
    "wolgade-female-top-01",
    "elvs-bow-bottom-panty",
    "elvs-bow-front-bra",
    "elvs-crude-bootyshorts",
    "elvs-lace-panty",
    "punkduck-babydoll",
    "punkduck-bandeau-bikini-bra",
    "punkduck-bandeau-bikini-slip",
    "punkduck-bandeau-bra",
    "punkduck-bikini02-bra",
    "punkduck-bikini02-slip",
    "punkduck-brazilian-bikini-bra",
    "punkduck-brazilian-bikini-slip",
    "punkduck-french-lingerie-bra",
    "punkduck-french-lingerie-mini-briefs",
    "punkduck-french-lingerie-stockings",
    "punkduck-french-lingerie-suspender-belt",
    "punkduck-french-lingerie-thong",
    "punkduck-frill-bikini-bottom",
    "punkduck-frill-bikini-top",
    "punkduck-sport-briefs",
    "punkduck-string-2",
    "punkduck-string-4",
    "punkduck-string-5",
    "elvs-all-tied-up-bikini",
    "elvs-bandeau-swimwear-top-1",
    "elvs-camisole1",
    "elvs-swimwear-micro-shorts",
    "joepal-plain-bra",
    "punkduck-female-strapless-bodysuit",
    "punkduck-shapewear",
  ] as const;
  try {
    for (const id of restricted) {
      const g = GARMENTS.find((entry) => entry.id === id);
      assert.ok(g, id);
      setActiveTier("adult");
      assert.ok(
        garmentsIn(g.slot).some((entry) => entry.id === id),
        id,
      );
      const adult = putOn(tee, id, "#112233");
      assert.equal(adult[g.slot]?.id, id);
      const code = encodeWear(adult);
      assert.deepEqual(decodeWear(code), adult, id);

      setActiveTier("teen");
      assert.ok(!garmentsIn(g.slot).some((entry) => entry.id === id), id);
      assert.deepEqual(putOn(tee, id, "#112233"), tee, id);
      assert.equal(isWearValid(adult), false, id);
      assert.equal(decodeWear(code), null, id);
    }
  } finally {
    setActiveTier("teen");
  }
  // Ordinary athletic tops and covered swimming costumes are still available.
  assert.ok(garmentsIn("top").some((g) => g.id === "punkduck-sport-bra"));
  assert.ok(
    garmentsIn("dress").some(
      (g) => g.id === "mindfront-f-one-piece-swimsuit-01",
    ),
  );
});

test("handheld bags keep their grip while worn gloves leave the hand open", () => {
  assert.equal(gripOf("tote"), "handle");
  assert.equal(gripOf("clutch"), "clutch");
  assert.equal(gripOf("toigo-gloves-long"), null);
  assert.equal(gripOf(undefined), null);
  assert.deepEqual(garmentAsset("legwear", "fishnet-tights"), {
    model: "legwear-sheer-tights",
    tuck: null,
  });
  assert.deepEqual(garmentAsset("hat", "hijab-wrap"), {
    model: "hair-hijab",
    tuck: null,
  });
});

// The short sundress needs a fitted underlayer when a pose lifts the hem.
test("dress lining follows the dress color without changing saved wear", () => {
  const wear: Wear = { dress: { id: "sundress", color: "#b766d6" } };
  assert.deepEqual(liningOf(wear), {
    id: "bikini-bottom-one",
    color: "#b766d6",
  });
  assert.deepEqual(wear, { dress: { id: "sundress", color: "#b766d6" } });
  assert.equal(
    liningOf({ dress: { id: "bathrobe", color: "#b766d6" } }),
    undefined,
  );
  assert.equal(liningOf(tee), undefined);
  assert.equal(
    liningOf({ dress: { id: "sequin-gown", color: "#b766d6" } }),
    undefined,
  );
  assert.equal(
    liningOf({ ...tee, dress: { id: "sundress", color: "#b766d6" } }),
    undefined,
  );
});
