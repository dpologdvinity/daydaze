// Tests gallery coverage, validated looks and feature-visible baselines.
import assert from "node:assert/strict";
import test from "node:test";
import { appearanceCases } from "./appearanceCases.ts";
import { BODY_TRAITS } from "../../game/body.ts";
import { GAITS } from "../../game/gaits.ts";
import * as look from "../../game/look.ts";
import { GARMENTS, wearOf } from "../../game/wardrobe.ts";
import { JEWELRY } from "../../game/jewelry.ts";

test("ids are unique safe filenames and both builds cover the same choices", () => {
  const cases = appearanceCases();
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  for (const c of cases) {
    assert.match(c.id, /^[a-z0-9-]+$/);
    assert.ok(look.validateLook(JSON.parse(JSON.stringify(c.look))), c.id);
    if (c.swim) assert.ok(look.validateSwim(c.swim), c.id);
  }
  const ids = (build: look.Body) =>
    cases
      .filter((c) => c.look.body === build)
      .map((c) => c.id.slice(build.length + 1));
  assert.deepEqual(ids("feminine"), ids("masculine"));
});

test("covers current catalogs, unlocked and purchased options, and slider endpoints", () => {
  const cases = appearanceCases().filter((c) => c.look.body === "feminine");
  const values = (feature: string) =>
    cases.filter((c) => c.feature === feature);
  assert.deepEqual(
    values("Hair style").map((c) => c.look.hairStyle),
    look.HAIR_STYLES.map((o) => o.id),
  );
  assert.deepEqual(
    values("Skin tone").map((c) => c.look.skin),
    look.SKINS.map((o) => o.id),
  );
  assert.deepEqual(
    values("Walk style").map((c) => c.look.gait),
    GAITS.filter((g) => g.id !== "carrying").map((g) => g.id),
  );
  for (const g of GARMENTS) {
    const c = cases.find((item) => item.id === `feminine-garment-${g.id}`);
    assert.ok(c, g.id);
    assert.equal(wearOf(c.look)[g.slot]?.id, g.id);
  }
  for (const piece of JEWELRY)
    assert.ok(
      cases.some((c) => c.option === piece.label),
      piece.id,
    );
  for (const trait of BODY_TRAITS) {
    assert.deepEqual(
      cases
        .filter((c) => c.id.startsWith(`feminine-body-${trait}-`))
        .map((c) => c.body[trait]),
      [0, 50, 100],
    );
  }
  for (const { id } of look.FACE_SLIDERS) {
    assert.deepEqual(
      cases
        .filter((c) => c.id.startsWith(`feminine-face-${id.toLowerCase()}-`))
        .map((c) => look.faceOf(c.look)[id]),
      [-1, 0, 1],
    );
  }
});

test("secondary colors and strength have a visible baseline", () => {
  const cases = appearanceCases();
  for (const c of cases.filter((item) => item.feature === "Blush strength"))
    assert.notEqual(look.makeupOf(c.look).blush, "none");
  for (const c of cases.filter((item) => item.feature === "Eyeshadow color"))
    assert.notEqual(look.makeupOf(c.look).shadowStyle, "none");
  for (const c of cases.filter((item) => item.feature === "Lens tint"))
    assert.notEqual(look.makeupOf(c.look).glasses, "none");
  for (const c of cases.filter((item) => item.feature === "Hearing aids")) {
    assert.equal(c.look.hairStyle, "bald");
    assert.equal(c.framing, "ear");
  }
});
