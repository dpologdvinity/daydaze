// The ready-made dolls: each is a valid Look made only of free pieces, and
// together they cover every skin tone, both builds, every figure and the hair
// textures and features the first-visit picker promises.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  decodeFace,
  decodeMakeup,
  FIGURES,
  SKINS,
  validateLook,
  DEFAULT_MAKEUP,
  DEFAULT_LOOK,
} from "./look.ts";
import { shopItem, unlockedLook } from "../economy/shop.ts";
import {
  HAIR_TEXTURES,
  STARTER_LOOKS,
  starterGroup,
  wearStarter,
  wearsStarter,
} from "./starterLooks.ts";
import { wearOf } from "./wardrobe.ts";

test("there are 16 to 40 starter looks with unique labels", () => {
  assert.ok(STARTER_LOOKS.length >= 16 && STARTER_LOOKS.length <= 40);
  const labels = STARTER_LOOKS.map((s) => s.label);
  assert.equal(new Set(labels).size, labels.length);
});

test("every starter look is valid and uses only free items", () => {
  for (const { label, look } of STARTER_LOOKS) {
    assert.ok(validateLook(look), label);
    // nothing from a shop: a new player owns none of it
    assert.deepEqual(unlockedLook(look, []), look, label);
    const ids = [
      look.outfit,
      look.hairStyle,
      look.hairColor,
      look.outfitColor,
      look.lips,
      look.shadow,
      look.shoes ?? "sneakers",
      ...Object.values(wearOf(look)).map((w) => w.id),
    ];
    for (const id of ids)
      assert.equal(shopItem(id), undefined, `${label}: ${id}`);
  }
});

test("the starter looks cover every skin and every figure", () => {
  const skins = new Set(STARTER_LOOKS.map((s) => s.look.skin));
  for (const skin of SKINS) assert.ok(skins.has(skin.id), skin.label);
  const figures = new Set(
    STARTER_LOOKS.map(
      (s) => decodeFace(s.look.face ?? "")?.figure ?? "classic",
    ),
  );
  for (const figure of FIGURES) assert.ok(figures.has(figure.id), figure.id);
});

test("the starter looks span both builds and every hair texture", () => {
  const bodies = STARTER_LOOKS.map((s) => s.look.body ?? "feminine");
  assert.ok(bodies.includes("masculine") && bodies.includes("feminine"));
  const textures = new Set(STARTER_LOOKS.map((s) => s.texture));
  for (const t of HAIR_TEXTURES) assert.ok(textures.has(t.id), t.id);
});

test("the starter looks include the represented features", () => {
  const makeups = STARTER_LOOKS.map((s) => ({
    ...DEFAULT_MAKEUP,
    ...(s.look.makeup ? decodeMakeup(s.look.makeup) : {}),
  }));
  assert.ok(makeups.some((m) => m.glasses !== "none"));
  assert.ok(makeups.some((m) => m.freckles !== "none"));
  assert.ok(makeups.some((m) => m.vitiligo !== "none"));
  assert.ok(makeups.some((m) => m.hearing !== "none"));
  assert.ok(STARTER_LOOKS.some((s) => s.look.hairStyle === "hijab"));
  assert.ok(STARTER_LOOKS.some((s) => s.look.hairStyle === "head-wrap"));
  assert.ok(STARTER_LOOKS.some((s) => (s.look.beard ?? "none") !== "none"));
  for (const id of ["short-locs", "braid-pony", "afro", "cornrows"])
    assert.ok(
      STARTER_LOOKS.some((s) => s.look.hairStyle === id),
      id,
    );
  assert.ok(
    STARTER_LOOKS.some(
      (s) => s.look.hairStyle === "buzz" || s.look.hairStyle === "bald",
    ),
  );
});

test("filters pick by build and hair texture", () => {
  assert.equal(
    starterGroup(STARTER_LOOKS, "all", "all").length,
    STARTER_LOOKS.length,
  );
  const men = starterGroup(STARTER_LOOKS, "masculine", "all");
  assert.ok(men.length > 0 && men.every((s) => s.look.body === "masculine"));
  const covered = starterGroup(STARTER_LOOKS, "all", "covered");
  assert.ok(
    covered.length > 0 && covered.every((s) => s.texture === "covered"),
  );
});

test("picking a starter replaces the style but keeps pronouns, walk and limbs", () => {
  const current = {
    ...DEFAULT_LOOK,
    beard: "full" as const,
    face: "stale",
    pronouns: "they/them",
    gait: "swagger",
    limbs: "10",
  };
  const starter = STARTER_LOOKS.find((s) => s.look.gait === "stride")?.look;
  assert.ok(starter);
  const next = wearStarter(current, starter);
  assert.equal(next.beard, starter.beard);
  assert.equal(next.face, starter.face);
  assert.equal(next.pronouns, "they/them");
  assert.equal(next.gait, "swagger");
  assert.equal(next.limbs, "10");
  assert.ok(validateLook(next));
  // a starter's own walk fills in when the player has none
  assert.equal(wearStarter(DEFAULT_LOOK, starter).gait, "stride");
  // and a starter without a beard clears the closet's
  const plain = STARTER_LOOKS[0]?.look;
  assert.ok(plain);
  assert.equal(wearStarter(current, plain).beard, undefined);
});

test("a look matches its starter until the closet changes its style", () => {
  const starter = STARTER_LOOKS[4]?.look;
  assert.ok(starter);
  const worn = wearStarter({ ...DEFAULT_LOOK, gait: "swagger" }, starter);
  assert.ok(wearsStarter(worn, starter));
  assert.equal(wearsStarter({ ...worn, hairColor: "#7b4dff" }, starter), false);
  assert.equal(wearsStarter(DEFAULT_LOOK, starter), false);
  for (const other of STARTER_LOOKS)
    assert.equal(
      wearsStarter(starter, other.look),
      other.look === starter,
      other.label,
    );
});
