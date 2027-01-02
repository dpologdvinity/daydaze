// Shops: items are real catalog options with unique ids and whole prices, every
// store sells something, and buying spends once and adds to the wardrobe.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PIERCING_STYLES,
  piercingsOf,
  DEFAULT_LOOK,
  EYESHADOWS,
  HAIR_COLORS,
  HAIR_STYLES,
  isColor,
  LIPS,
  OUTFIT_COLORS,
  OUTFITS,
  type Look,
  SHOES,
  shoesOf,
  validateLook,
} from "../avatar/look.ts";
import {
  pierce,
  SHOP_ITEMS,
  buyItem,
  cleanWardrobe,
  itemLabel,
  itemsIn,
  jewelId,
  ownsJewel,
  ownsFinish,
  startFinish,
  shopItem,
  thriftFind,
  unlockAllShoes,
  unlockedLook,
  wearable,
  wearableGarments,
  wearItem,
  garmentPrice,
  garmentShopItem,
  ownsGarment,
  ownsOutfit,
  outfitPrice,
  outfitShopItem,
  shopName,
} from "./shop.ts";
import { encodeWear, garment } from "../avatar/wardrobe.ts";
import {
  encodeJewelry,
  jewelryOf,
  JEWELRY,
  METALS,
  NO_JEWELRY,
  STONES,
  wearPiece,
} from "../avatar/jewelry.ts";

const catalogs = {
  outfit: OUTFITS,
  outfitColor: OUTFIT_COLORS,
  hairStyle: HAIR_STYLES,
  hairColor: HAIR_COLORS,
  lips: LIPS,
  shadow: EYESHADOWS,
  piercing: PIERCING_STYLES,
  shoes: SHOES,
  jewelryPiece: JEWELRY.map((o) => ({ id: jewelId("piece", o.id) })),
  jewelryMetal: METALS.map((o) => ({ id: jewelId("metal", o.id) })),
  jewelryStone: STONES.map((o) => ({ id: jewelId("stone", o.id) })),
} as const;

test("every shop item is a real catalog option in its slot", () => {
  for (const item of SHOP_ITEMS) {
    const options: readonly { id: string }[] = catalogs[item.slot];
    assert.ok(
      options.some((option) => option.id === item.id),
      `${item.id} is not a ${item.slot} option`,
    );
  }
});

test("shop item ids are unique and every price is a positive whole number", () => {
  const ids = SHOP_ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const item of SHOP_ITEMS) {
    assert.ok(Number.isInteger(item.price) && item.price > 0, item.id);
  }
});

test("no shop item sells a color, since locked() frees every hex (#1832)", () => {
  const sold = SHOP_ITEMS.filter((i) => isColor(i.id)).map((i) => i.id);
  assert.deepEqual(sold, []);
});

test("a save that already owns a formerly sold hex id still loads", () => {
  const owned = ["#7ee8a2", "#2e7dff", "#c9a227"];
  // the ids are no longer in the catalog, so the wardrobe drops them; colors stay free
  assert.deepEqual(cleanWardrobe(owned), []);
  const look: Look = {
    ...DEFAULT_LOOK,
    hairColor: "#7ee8a2",
    shadow: "#2e7dff",
  };
  assert.equal(unlockedLook(look, owned).hairColor, "#7ee8a2");
  assert.equal(unlockedLook(look, []).shadow, "#2e7dff");
});

test("every store sells something", () => {
  for (const store of ["boutique", "beauty", "salon", "piercing"] as const) {
    assert.ok(
      SHOP_ITEMS.some((item) => item.store === store),
      store,
    );
  }
});

test("buying spends the price and adds the item to the wardrobe", () => {
  const item = SHOP_ITEMS[0];
  const result = buyItem({ coins: item.price, wardrobe: [] }, item.id);
  assert.deepEqual(result, {
    ok: true,
    state: { coins: 0, wardrobe: [item.id] },
  });
});

test("an owned item is never charged or added twice", () => {
  const item = SHOP_ITEMS[0];
  const once = buyItem({ coins: item.price * 3, wardrobe: [] }, item.id);
  assert.equal(once.ok, true);
  if (!once.ok) return;
  const again = buyItem(once.state, item.id);
  assert.deepEqual(again, { ok: false, reason: "owned" });
  assert.equal(once.state.coins, item.price * 2);
});

test("a purchase the wallet cannot cover changes nothing", () => {
  const item = SHOP_ITEMS[0];
  assert.deepEqual(buyItem({ coins: item.price - 1, wardrobe: [] }, item.id), {
    ok: false,
    reason: "broke",
  });
});

test("unknown items cannot be bought", () => {
  assert.deepEqual(buyItem({ coins: 9999, wardrobe: [] }, "mystery-box"), {
    ok: false,
    reason: "unknown",
  });
  assert.equal(shopItem("mystery-box"), undefined);
});

test("locked shop looks fall back to the default until owned", () => {
  const look: Look = {
    ...DEFAULT_LOOK,
    outfit: "tracksuit-y2k",
    hairStyle: "sleek-bob",
    lips: "lips-chrome-berry",
    shadow: "#2e7dff",
  };
  assert.deepEqual(unlockedLook(look, []), {
    ...DEFAULT_LOOK,
    lips: look.lips,
    shadow: look.shadow,
  });
  const owned = ["tracksuit-y2k", "sleek-bob", "lips-chrome-berry"];
  assert.deepEqual(unlockedLook(look, owned), {
    ...DEFAULT_LOOK,
    outfit: "tracksuit-y2k",
    hairStyle: "sleek-bob",
    lips: "lips-chrome-berry",
    shadow: look.shadow,
  });
});

test("free catalog looks are never locked", () => {
  const look: Look = { ...DEFAULT_LOOK, hairStyle: "buns", outfit: "fur" };
  assert.deepEqual(unlockedLook(look, []), look);
});

test("all hair colors are available without a purchase", () => {
  const look: Look = { ...DEFAULT_LOOK, hairColor: "#7ee8a2" };
  assert.equal(unlockedLook(look, []).hairColor, look.hairColor);
  assert.equal(unlockedLook(look, ["#7ee8a2"]).hairColor, "#7ee8a2");
});

test("every lipstick color stays available without a wardrobe purchase", () => {
  for (const { id } of LIPS) {
    const look = { ...DEFAULT_LOOK, lips: id };
    assert.equal(unlockedLook(look, []).lips, id);
  }
});

test("cleanWardrobe keeps known, unique ids and drops the rest", () => {
  const known = SHOP_ITEMS[0].id;
  assert.deepEqual(cleanWardrobe([known, known, "mystery-box", 3]), [known]);
  assert.deepEqual(cleanWardrobe("nope"), []);
  assert.deepEqual(cleanWardrobe(undefined), []);
});

test("the closet lists free options and owned shop items only", () => {
  const owned = SHOP_ITEMS.find((item) => item.slot === "outfit");
  assert.ok(owned);
  const options = wearable(OUTFITS, [owned.id]);
  assert.ok(options.some((option) => option.id === owned.id));
  assert.ok(!options.some((option) => option.id === "glam-faux-fur"));
  assert.deepEqual(
    wearable(OUTFITS, []).map((option) => option.id),
    [
      "flares",
      "mini",
      "fur",
      "jeans",
      "shorts",
      "blouse",
      // menswear is free: a new player of either build has clothes to wear
      "denim-shirt",
      "striped-shirt",
      "puffer",
      "white-tee",
      "suit",
      "overalls",
      "filipiniana-terno",
    ],
  );
});

test("every store's items have shelf names and can be worn", () => {
  for (const store of ["boutique", "beauty", "salon", "thrift"] as const) {
    const items = itemsIn(store);
    assert.ok(items.length > 0, store);
    for (const item of items) {
      assert.notEqual(itemLabel(item), item.id, item.id);
      // jewelry parts are worn through the jewelry counter, not on their own
      if (
        item.slot === "jewelryPiece" ||
        item.slot === "jewelryMetal" ||
        item.slot === "jewelryStone"
      )
        continue;
      const worn = wearItem(DEFAULT_LOOK, item);
      assert.equal(
        item.slot === "piercing" ? piercingsOf(worn).nose : worn[item.slot],
        item.id,
      );
    }
  }
});

test("fine jewelry goes in at any spot, and comes out when it isn't owned", () => {
  const look = pierce(DEFAULT_LOOK, "brow", "diamond-stud");
  assert.equal(piercingsOf(look).brow, "diamond-stud");
  assert.equal(piercingsOf(unlockedLook(look, [])).brow, "none");
  assert.equal(
    piercingsOf(unlockedLook(look, ["diamond-stud"])).brow,
    "diamond-stud",
  );
  const silver = pierce(DEFAULT_LOOK, "lip", "silver-ring");
  assert.equal(piercingsOf(unlockedLook(silver, [])).lip, "silver-ring");
  assert.equal(pierce(DEFAULT_LOOK, "lip", "made-up"), DEFAULT_LOOK);
});

test("the thrift shop's find of the day is a boutique outfit at half price", () => {
  const finds = new Set<string>();
  for (let day = 0; day < 8; day++) {
    const find = thriftFind(day);
    const full = shopItem(find.id);
    assert.equal(full?.store, "boutique");
    assert.equal(find.price, Math.round((full?.price ?? 0) / 2));
    finds.add(find.id);
  }
  assert.ok(finds.size > 1, "the find changes from day to day");
});

test("buying the find pays the thrift price, and dyes stay available", () => {
  const find = thriftFind(3);
  const r = buyItem({ coins: find.price, wardrobe: [] }, find.id, "thrift", 3);
  assert.deepEqual(r, { ok: true, state: { coins: 0, wardrobe: [find.id] } });
  assert.equal(
    buyItem({ coins: find.price, wardrobe: [] }, find.id).ok,
    false,
    "at the boutique it's full price",
  );
  const dyed = { ...DEFAULT_LOOK, outfitColor: "#c9a227" } as const;
  assert.equal(unlockedLook(dyed, []).outfitColor, dyed.outfitColor);
  assert.equal(unlockedLook(dyed, ["#c9a227"]).outfitColor, "#c9a227");
});

test("shoes: the outfit's own by default, Platform Palace's once bought", () => {
  const boots = itemsIn("shoes").find((i) => i.id === "boots");
  assert.ok(boots);
  const booted = wearItem(DEFAULT_LOOK, boots);
  assert.equal(booted.shoes, "boots");
  assert.ok(validateLook(booted));
  assert.equal(shoesOf(booted), "boots");
  assert.equal(shoesOf(DEFAULT_LOOK), shoesOf({ ...DEFAULT_LOOK }));
  // not owned: they come off, and the key goes with them
  const unowned = unlockedLook(booted, []);
  assert.equal("shoes" in unowned, false);
  assert.ok(validateLook(unowned));
  assert.equal(unlockedLook(booted, ["boots"]).shoes, "boots");
  // sneakers are everyone's
  assert.equal(
    unlockedLook({ ...DEFAULT_LOOK, shoes: "sneakers" }, []).shoes,
    "sneakers",
  );
  assert.equal(validateLook({ ...DEFAULT_LOOK, shoes: "heels" }), false);
});

test("dev builds can unlock every shoe without buying it", () => {
  const boots = { ...DEFAULT_LOOK, shoes: "stiletto-booties" } as const;
  assert.equal("shoes" in unlockedLook(boots, []), false);
  assert.equal(wearable(SHOES, []).length < SHOES.length, true);
  unlockAllShoes(true);
  try {
    assert.equal(unlockedLook(boots, []).shoes, "stiletto-booties");
    assert.equal(wearable(SHOES, []).length, SHOES.length);
    // only shoes: outfits stay locked
    assert.equal(wearable(OUTFITS, []).length < OUTFITS.length, true);
  } finally {
    unlockAllShoes(false);
  }
  assert.equal("shoes" in unlockedLook(boots, []), false);
});

test("garments split from a boutique outfit are locked until it is bought", () => {
  const corset = shopItem("corset-maxi");
  assert.ok(corset, "the corset outfit is a shop item");
  const ids = (wardrobe: string[]) =>
    wearableGarments(wardrobe).map((g) => g.id);
  assert.equal(ids([]).includes("corset"), false);
  assert.equal(ids([]).includes("tee"), true);
  assert.equal(ids(["corset-maxi"]).includes("maxi-skirt"), true);
  const laced = {
    ...DEFAULT_LOOK,
    wear: encodeWear({
      top: { id: "corset", color: "#141018" },
      bottom: { id: "skinny-jeans", color: "#3a5a8a" },
    }),
  };
  // not owned: the wear code comes off and the look wears its outfit
  const unowned = unlockedLook(laced, []);
  assert.equal("wear" in unowned, false);
  assert.ok(validateLook(unowned));
  assert.equal(unlockedLook(laced, ["corset-maxi"]).wear, laced.wear);
  // trying on a whole outfit takes the mixed garments off
  assert.equal("wear" in wearItem(laced, corset), false);
});

test("ownsGarment, garmentPrice and garmentShopItem reflect shop outfits", () => {
  const corset = garment("corset");
  const tee = garment("tee");
  const tights = garment("tights");
  assert.ok(corset && tee && tights);

  assert.equal(ownsGarment(corset, []), false);
  assert.equal(ownsGarment(corset, ["corset-maxi"]), true);
  assert.equal(ownsGarment(tee, []), true);
  assert.equal(ownsGarment(tights, []), true);

  assert.equal(garmentPrice(corset), 90);
  assert.equal(garmentPrice(tee), null);
  assert.equal(garmentPrice(tights), null);

  assert.equal(garmentShopItem(corset)?.id, "corset-maxi");
  assert.equal(garmentShopItem(corset)?.store, "boutique");
  assert.equal(garmentShopItem(tee), undefined);
  assert.equal(garmentShopItem(tights), undefined);

  assert.equal(shopName("boutique"), "Glitterbox");
});

test("ownsOutfit, outfitPrice and outfitShopItem reflect shop outfits", () => {
  assert.equal(ownsOutfit("tracksuit-y2k", []), false);
  assert.equal(ownsOutfit("tracksuit-y2k", ["tracksuit-y2k"]), true);
  assert.equal(ownsOutfit("flares", []), true);

  assert.equal(outfitPrice("tracksuit-y2k"), 60);
  assert.equal(outfitPrice("flares"), null);

  assert.equal(outfitShopItem("tracksuit-y2k")?.id, "tracksuit-y2k");
  assert.equal(outfitShopItem("tracksuit-y2k")?.store, "boutique");
  assert.equal(outfitShopItem("flares"), undefined);
});

test("the jewelry case sells precious metals, stones, watches and statement pieces", () => {
  const sold = (part: "piece" | "metal" | "stone", id: string) =>
    shopItem(jewelId(part, id))?.store;
  assert.equal(sold("metal", "gold"), "piercing");
  assert.equal(sold("metal", "rose-gold"), "piercing");
  assert.equal(sold("stone", "diamond"), "piercing");
  assert.equal(sold("stone", "emerald"), "piercing");
  assert.equal(sold("piece", "watch-dress"), "piercing");
  assert.equal(sold("piece", "hoop-huge"), "piercing");
  // silver, plain stones and everyday pieces stay free
  assert.equal(sold("metal", "silver"), undefined);
  assert.equal(sold("stone", "none"), undefined);
  assert.equal(sold("piece", "stud"), undefined);
  const label = (id: string) => {
    const item = shopItem(id);
    assert.ok(item, id);
    return itemLabel(item);
  };
  assert.equal(label("stone-emerald"), "Emerald");
  assert.equal(label("piece-watch-dress"), "Dress watch");
  assert.equal(cleanWardrobe(["metal-gold", "metal-bronze"]).length, 1);
});

test("a jewelry piece the case does not price is free and owned, so new pieces never break it", () => {
  for (const { id } of JEWELRY) {
    const item = shopItem(jewelId("piece", id));
    // priced pieces cost real coins; every other id, including ones added
    // later, is free with no shop row
    if (item) assert.ok(item.price > 0, id);
    else assert.equal(ownsJewel("piece", id, []), true, id);
  }
  assert.equal(shopItem(jewelId("piece", "future-hair-clip")), undefined);
  assert.equal(ownsJewel("piece", "future-hair-clip", []), true);
});

test("unowned jewelry comes off: a piece, then a metal, then a stone", () => {
  const worn = wearPiece(NO_JEWELRY, "wristL", {
    piece: "watch-dress",
    metal: "gold",
    stone: "emerald",
  });
  const both = wearPiece(worn, "lobeL", {
    piece: "stud",
    metal: "rose-gold",
    stone: "diamond",
  });
  const look: Look = { ...DEFAULT_LOOK, jewelry: encodeJewelry(both) };
  const bare = jewelryOf(unlockedLook(look, []));
  assert.equal(bare.wristL, null);
  // the free stud stays, in silver with no stone
  assert.deepEqual(bare.lobeL, {
    piece: "stud",
    metal: "silver",
    stone: "none",
  });
  const owned = jewelryOf(
    unlockedLook(look, ["piece-watch-dress", "metal-gold", "stone-emerald"]),
  );
  assert.deepEqual(owned.wristL, {
    piece: "watch-dress",
    metal: "gold",
    stone: "emerald",
  });
  // a look with no jewelry stays without a code
  assert.equal(unlockedLook(DEFAULT_LOOK, []).jewelry, undefined);
});

test("a new piece starts in a finish the wardrobe owns", () => {
  assert.deepEqual(startFinish([], null, true), {
    metal: "silver",
    stone: "none",
  });
  assert.deepEqual(startFinish(["metal-gold", "stone-diamond"], null, true), {
    metal: "gold",
    stone: "diamond",
  });
  assert.equal(startFinish(["stone-diamond"], null, false).stone, "none");
  assert.equal(startFinish(["stone-diamond"], null, "color").stone, "none");
  assert.equal(
    startFinish([], { metal: "black", stone: "onyx" }, true).metal,
    "black",
  );
  assert.equal(ownsJewel("metal", "gold", []), false);
  assert.equal(ownsJewel("metal", "black", []), true);
});

test("a fabric hair piece's color is free: no stone to buy", () => {
  const j = wearPiece(NO_JEWELRY, "hairBack", {
    piece: "scrunchie",
    metal: "gold",
    stone: "ruby",
  });
  const look: Look = { ...DEFAULT_LOOK, jewelry: encodeJewelry(j) };
  assert.equal(jewelryOf(unlockedLook(look, [])).hairBack?.stone, "ruby");
  assert.equal(ownsFinish("scrunchie", "ruby", []), true);
  // a tiara's stones are real stones, bought at the case
  assert.equal(ownsFinish("tiara", "ruby", []), false);
});

test("custom RGB jewelry colors are free and kept when switching pieces", () => {
  assert.equal(ownsJewel("metal", "#ff00aa", []), true);
  assert.equal(ownsJewel("stone", "#00cc88", []), true);
  assert.equal(ownsFinish("tiara", "#00cc88", []), true);
  assert.deepEqual(
    startFinish([], { metal: "#ff00aa", stone: "#00cc88" }, true),
    { metal: "#ff00aa", stone: "#00cc88" },
  );
  const j = wearPiece(NO_JEWELRY, "lobeL", {
    piece: "stud",
    metal: "#ff00aa",
    stone: "#00cc88",
  });
  const look: Look = { ...DEFAULT_LOOK, jewelry: encodeJewelry(j) };
  assert.deepEqual(jewelryOf(unlockedLook(look, [])).lobeL, {
    piece: "stud",
    metal: "#ff00aa",
    stone: "#00cc88",
  });
});

test("unlockedLook drops a saved outfit's unowned shop garment", () => {
  // velour-hoodie is split from the paid tracksuit-y2k outfit
  const look: Look = {
    ...DEFAULT_LOOK,
    wear: "skinny-jeans#141018~denim+velour-hoodie#ff2f9a",
  };
  assert.equal(unlockedLook(look, []).wear, undefined);
  assert.equal(unlockedLook(look, ["tracksuit-y2k"]).wear, look.wear);
});

test("wearItem handles every slot including color, piercing, jewelry, and invalid ids", () => {
  const color = OUTFIT_COLORS[0].id;
  const hairColor = HAIR_COLORS[0].id;
  const shadow = EYESHADOWS[0].id;
  const outfitColorItem = {
    id: color,
    slot: "outfitColor" as const,
    store: "boutique" as const,
    price: 10,
  };
  assert.equal(wearItem(DEFAULT_LOOK, outfitColorItem).outfitColor, color);
  assert.equal(
    wearItem(DEFAULT_LOOK, { ...outfitColorItem, id: "no-such-color" }),
    DEFAULT_LOOK,
  );
  const hairColorItem = {
    id: hairColor,
    slot: "hairColor" as const,
    store: "salon" as const,
    price: 10,
  };
  assert.equal(wearItem(DEFAULT_LOOK, hairColorItem).hairColor, hairColor);
  assert.equal(
    wearItem(DEFAULT_LOOK, { ...hairColorItem, id: "no-such-hair-color" }),
    DEFAULT_LOOK,
  );
  const shadowItem = {
    id: shadow,
    slot: "shadow" as const,
    store: "beauty" as const,
    price: 10,
  };
  assert.equal(wearItem(DEFAULT_LOOK, shadowItem).shadow, shadow);
  assert.equal(
    wearItem(DEFAULT_LOOK, { ...shadowItem, id: "no-such-shadow" }),
    DEFAULT_LOOK,
  );
  const piercingItem = shopItem("diamond-stud");
  assert.ok(piercingItem);
  assert.equal(
    piercingsOf(wearItem(DEFAULT_LOOK, piercingItem)).nose,
    "diamond-stud",
  );
  for (const id of ["metal-gold", "stone-diamond", "piece-watch-dress"]) {
    const item = shopItem(id);
    assert.ok(item, id);
    assert.equal(wearItem(DEFAULT_LOOK, item), DEFAULT_LOOK);
  }
  assert.equal(
    wearItem(DEFAULT_LOOK, {
      id: "no-such-outfit",
      slot: "outfit",
      store: "boutique",
      price: 10,
    }),
    DEFAULT_LOOK,
  );
  assert.equal(
    wearItem(DEFAULT_LOOK, {
      id: "no-such-style",
      slot: "hairStyle",
      store: "salon",
      price: 10,
    }),
    DEFAULT_LOOK,
  );
  assert.equal(
    wearItem(DEFAULT_LOOK, {
      id: "no-such-lips",
      slot: "lips",
      store: "beauty",
      price: 10,
    }),
    DEFAULT_LOOK,
  );
  assert.equal(
    wearItem(DEFAULT_LOOK, {
      id: "no-such-shoes",
      slot: "shoes",
      store: "shoes",
      price: 10,
    }),
    DEFAULT_LOOK,
  );
  assert.equal(
    itemLabel({
      id: "missing-label-id",
      slot: "outfit",
      store: "boutique",
      price: 10,
    }),
    "missing-label-id",
  );
});

test("outfitPrice and garmentPrice return null for unknown or non-outfit items", () => {
  assert.equal(outfitPrice("not-an-outfit"), null);
  assert.equal(outfitShopItem("not-an-outfit"), undefined);
  assert.equal(
    outfitPrice("boots"),
    null,
    "shoes are sold, not priced as outfits",
  );
  assert.equal(outfitShopItem("boots"), undefined);
});
