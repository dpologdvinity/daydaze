// Jewelry: catalogs are well formed, codes round-trip, older (shorter) codes
// decode with the new slots empty, and junk from storage or the network is
// rejected.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  JEWELRY,
  JEWELRY_SLOTS,
  METALS,
  NO_JEWELRY,
  STONES,
  decodeJewelry,
  encodeJewelry,
  jewelryOf,
  stoneWorn,
  piecesFor,
  refinish,
  seededJewelry,
  slotsFor,
  wearIn,
  wearPiece,
} from "./jewelry.ts";
import { DEFAULT_LOOK, validateLook } from "./look.ts";

test("catalog ids are unique and every kind fits one base-36 digit", () => {
  for (const list of [JEWELRY, JEWELRY_SLOTS, METALS, STONES]) {
    const ids = list.map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length);
  }
  for (const slot of JEWELRY_SLOTS) {
    const n = piecesFor(slot.kind).length;
    assert.ok(
      n >= (slot.kind === "forehead" || slot.kind === "septum" ? 1 : 8),
      `${slot.kind} has ${n} pieces; aim for 8+ variants`,
    );
    assert.ok(n <= 35, `${slot.kind} overflows one base-36 digit`);
  }
  // a finish (metal and stone) is one base-36 digit
  assert.ok(METALS.length * STONES.length <= 36);
});

test("an empty code decodes to no jewelry and encodes back to empty", () => {
  assert.deepEqual(decodeJewelry(""), NO_JEWELRY);
  assert.equal(encodeJewelry(NO_JEWELRY), "");
  assert.deepEqual(jewelryOf({}), NO_JEWELRY);
});

test("every piece round-trips in every slot of its kind", () => {
  for (const slot of JEWELRY_SLOTS)
    for (const piece of piecesFor(slot.kind)) {
      const worn = wearPiece(NO_JEWELRY, slot.id, {
        piece: piece.id,
        metal: "rose-gold",
        stone: "opal",
      });
      assert.deepEqual(decodeJewelry(encodeJewelry(worn)), worn);
    }
});

test("trailing empty slots are dropped, so codes stay short", () => {
  const worn = wearPiece(NO_JEWELRY, "lobeL", {
    piece: "hoop-small",
    metal: "gold",
    stone: "none",
  });
  assert.equal(encodeJewelry(worn).length, 2);
});

test("a shorter code from before newer slots decodes them as empty", () => {
  const worn = wearPiece(NO_JEWELRY, "lobeR", {
    piece: "stud",
    metal: "silver",
    stone: "diamond",
  });
  const code = encodeJewelry(worn);
  assert.equal(code.length, 4);
  const back = decodeJewelry(code);
  assert.ok(back);
  assert.equal(back.ankleR, null);
});

test("pieces only go in slots of their kind", () => {
  const ring = JEWELRY.find((p) => p.kind === "hand");
  assert.ok(ring);
  assert.deepEqual(
    wearPiece(NO_JEWELRY, "lobeL", {
      piece: ring.id,
      metal: "gold",
      stone: "none",
    }),
    NO_JEWELRY,
  );
});

test("junk codes are rejected", () => {
  for (const bad of [
    null,
    7,
    "1",
    "100",
    "z0",
    "1 ",
    "-1",
    "10".repeat(JEWELRY_SLOTS.length + 1),
    "1.",
    "AB",
  ])
    assert.equal(decodeJewelry(bad), null, String(bad));
  // an empty slot never carries a finish, so a code has one spelling
  assert.equal(decodeJewelry("01"), null);
});

test("every slot full uses two characters per slot", () => {
  let all = NO_JEWELRY;
  for (const slot of JEWELRY_SLOTS) {
    const last = piecesFor(slot.kind).at(-1);
    assert.ok(last);
    all = wearPiece(all, slot.id, {
      piece: last.id,
      metal: "black",
      stone: "turquoise",
    });
  }
  const code = encodeJewelry(all);
  assert.ok(code.length === JEWELRY_SLOTS.length * 2, `${code.length} chars`);
  assert.deepEqual(decodeJewelry(code), all);
});

test("validateLook accepts a jewelry code and rejects a bad one", () => {
  const worn = wearPiece(NO_JEWELRY, "neck", {
    piece: "pearl-choker",
    metal: "gold",
    stone: "pearl",
  });
  assert.ok(validateLook({ ...DEFAULT_LOOK, jewelry: encodeJewelry(worn) }));
  assert.equal(validateLook({ ...DEFAULT_LOOK, jewelry: "zzz" }), false);
  assert.equal(validateLook({ ...DEFAULT_LOOK, jewelry: 5 }), false);
});

test("a pick goes to both of a pair, or one side, or the one neck slot", () => {
  assert.deepEqual(slotsFor("lobe", "both"), ["lobeL", "lobeR"]);
  assert.deepEqual(slotsFor("lobe", "left"), ["lobeL"]);
  assert.deepEqual(slotsFor("hand", "right"), ["handR"]);
  assert.deepEqual(slotsFor("necklace", "right"), ["chest"]);
  const pair = wearIn(NO_JEWELRY, slotsFor("lobe", "both"), {
    piece: "hoop-small",
    metal: "gold",
    stone: "none",
  });
  assert.equal(pair.lobeL?.piece, "hoop-small");
  assert.equal(pair.lobeR?.piece, "hoop-small");
  assert.equal(wearIn(pair, slotsFor("lobe", "right"), null).lobeR, null);
});

test("seeded stranger jewelry is stable, valid, sparse and varied", () => {
  assert.deepEqual(seededJewelry(7), seededJewelry(7));
  const codes = new Set<string>();
  const kinds = new Set<string>();
  let bare = 0;
  for (let seed = 1; seed <= 500; seed++) {
    const j = seededJewelry(seed);
    const code = encodeJewelry(j);
    assert.deepEqual(decodeJewelry(code), j);
    const worn = JEWELRY_SLOTS.filter((s) => j[s.id]);
    assert.ok(worn.length <= 4, `seed ${seed} wears ${worn.length} pieces`);
    if (worn.length === 0) bare++;
    for (const s of worn) kinds.add(s.kind);
    codes.add(code);
  }
  // some strangers wear none, and the rest vary: ears, a chain and a watch
  assert.ok(bare > 20 && bare < 300, `${bare} of 500 are bare`);
  assert.ok(codes.size > 40);
  assert.deepEqual([...kinds].sort(), ["lobe", "necklace", "wrist"]);
});

test("a finish change keeps each side's own piece and skips empty slots", () => {
  let j = wearPiece(NO_JEWELRY, "lobeL", {
    piece: "pearl-drop",
    metal: "silver",
    stone: "none",
  });
  j = wearPiece(j, "lobeR", {
    piece: "hoop-large",
    metal: "silver",
    stone: "none",
  });
  const gold = refinish(j, slotsFor("lobe", "both"), { metal: "gold" });
  assert.deepEqual(gold.lobeL, {
    piece: "pearl-drop",
    metal: "gold",
    stone: "none",
  });
  assert.deepEqual(gold.lobeR, {
    piece: "hoop-large",
    metal: "gold",
    stone: "none",
  });
  const one = refinish(NO_JEWELRY, slotsFor("wrist", "both"), {
    stone: "ruby",
  });
  assert.deepEqual(one, NO_JEWELRY);
  assert.deepEqual(refinish(j, ["lobeL"], { metal: "plastic" }), j);
});

test("hair pieces ride in three slots after the jewelry, so old codes still decode", () => {
  const ids = JEWELRY_SLOTS.map((s) => s.id);
  assert.deepEqual(ids.slice(12, 15), ["crown", "hairBack", "hairSide"]);
  assert.deepEqual(ids.slice(0, 12).at(-1), "ankleR");
  // a code from before the hair slots: same jewelry, no hair pieces
  const old = wearPiece(NO_JEWELRY, "ankleR", {
    piece: "chain-anklet",
    metal: "gold",
    stone: "none",
  });
  const back = decodeJewelry(encodeJewelry(old));
  assert.ok(back);
  assert.equal(back.crown, null);
  const crowned = wearPiece(old, "crown", {
    piece: "tiara",
    metal: "silver",
    stone: "diamond",
  });
  assert.deepEqual(decodeJewelry(encodeJewelry(crowned)), crowned);
  assert.deepEqual(slotsFor("crown", "left"), ["crown"]);
});

test("the stone controls show for any selected piece that takes a stone", () => {
  const hoop = { piece: "hoop-small", metal: "gold", stone: "none" };
  const stud = { piece: "stud", metal: "gold", stone: "ruby" };
  let j = wearPiece(NO_JEWELRY, "lobeL", hoop);
  const both = slotsFor("lobe", "both");
  assert.equal(stoneWorn(j, both), null);
  j = wearPiece(j, "lobeR", stud);
  // a stoneless hoop on the left must not hide the stud's stone on the right
  assert.deepEqual(stoneWorn(j, both), stud);
  assert.equal(stoneWorn(j, slotsFor("lobe", "left")), null);
  assert.deepEqual(stoneWorn(j, slotsFor("lobe", "right")), stud);
});

test("custom RGB metal and stone colors round-trip and leave preset codes unchanged", () => {
  const preset = wearPiece(NO_JEWELRY, "lobeL", {
    piece: "stud",
    metal: "gold",
    stone: "ruby",
  });
  const presetCode = encodeJewelry(preset);
  assert.ok(!presetCode.includes("|"));

  const customMetal = wearPiece(NO_JEWELRY, "lobeL", {
    piece: "stud",
    metal: "#ff00aa",
    stone: "diamond",
  });
  assert.deepEqual(decodeJewelry(encodeJewelry(customMetal)), customMetal);

  const customStone = wearPiece(NO_JEWELRY, "chest", {
    piece: "heart",
    metal: "gold",
    stone: "#00cc88",
  });
  assert.deepEqual(decodeJewelry(encodeJewelry(customStone)), customStone);

  const both = wearPiece(NO_JEWELRY, "hairBack", {
    piece: "scrunchie",
    metal: "#112233",
    stone: "#445566",
  });
  assert.deepEqual(decodeJewelry(encodeJewelry(both)), both);

  // refinish applies custom colors to worn pieces and keeps each piece
  const pair = wearPiece(customMetal, "lobeR", {
    piece: "hoop-large",
    metal: "silver",
    stone: "none",
  });
  const tinted = refinish(pair, slotsFor("lobe", "both"), {
    metal: "#123456",
  });
  assert.equal(tinted.lobeL?.metal, "#123456");
  assert.equal(tinted.lobeR?.metal, "#123456");
  assert.equal(tinted.lobeL?.piece, "stud");
  assert.equal(tinted.lobeR?.piece, "hoop-large");
  assert.deepEqual(decodeJewelry(encodeJewelry(tinted)), tinted);

  // custom colors validate inside a Look
  assert.ok(validateLook({ ...DEFAULT_LOOK, jewelry: encodeJewelry(both) }));
});

test("every slot full with custom RGB colors still round-trips", () => {
  let all = NO_JEWELRY;
  for (const slot of JEWELRY_SLOTS) {
    const last = piecesFor(slot.kind).at(-1);
    assert.ok(last);
    all = wearPiece(all, slot.id, {
      piece: last.id,
      metal: "#123456",
      stone: "#abcdef",
    });
  }
  const code = encodeJewelry(all);
  assert.ok(code.length <= 352, `${code.length} chars`);
  assert.deepEqual(decodeJewelry(code), all);
});

test("malformed custom jewelry color codes are rejected", () => {
  for (const bad of [
    "10|",
    "10|0:",
    "10|0#xyz:",
    "10|0#ff00aa",
    "10|0#ff00aa:#00ffaa:#111111",
    "10|1#ff00aa:",
    "00|0#ff00aa:",
    "10|0#ff00aa:,0:#00ffaa",
    "10|z#ff00aa:",
    "10|0#ff00aa:|0:#00ffaa",
    // non-zero base metal/stone index conflicts with custom override
    "19|0#ff00aa:",
    "11|0:#00ffaa",
  ])
    assert.equal(decodeJewelry(bad), null, bad);
});
