// Tests gallery coverage, validated looks and feature-visible baselines.
import assert from "node:assert/strict";
import test from "node:test";
import { appearanceCases, appearanceCaseForModel } from "./appearanceCases.ts";
import { BODY_TRAITS } from "../../game/avatar/body.ts";
import { GAITS } from "../../game/avatar/gaits.ts";
import * as look from "../../game/avatar/look.ts";
import {
  GARMENTS,
  garmentAvailable,
  SLOTS,
  wearOf,
} from "../../game/avatar/wardrobe.ts";
import {
  JEWELRY,
  JEWELRY_GROUPS,
  JEWELRY_SIDES,
  STONES,
  piecesFor,
  jewelryOf,
  slotsFor,
} from "../../game/avatar/jewelry.ts";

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
    look.CLOSET_HAIR_STYLES.map((o) => o.id),
  );
  assert.deepEqual(
    values("Skin tone").map((c) => c.look.skin),
    look.SKINS.map((o) => o.id),
  );
  assert.deepEqual(
    values("Walk style").map((c) => c.look.gait),
    GAITS.filter((g) => g.id !== "carrying").map((g) => g.id),
  );
  for (const g of GARMENTS.filter(garmentAvailable)) {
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

test("every wardrobe slot gets its own color palette", () => {
  const cases = appearanceCases();
  for (const slot of SLOTS) {
    const palette = cases.filter((c) =>
      c.id.startsWith(`feminine-garment-color-${slot}-`),
    );
    assert.deepEqual(
      palette.map((c) => wearOf(c.look)[slot]?.color),
      look.OUTFIT_COLORS.map((o) => o.id),
    );
  }
});

test("jewelry groups include bare and side choices", () => {
  const cases = appearanceCases();
  for (const group of JEWELRY_GROUPS) {
    const bare = cases.find(
      (c) => c.id === `feminine-jewel-${group.id.toLowerCase()}-none`,
    );
    assert.ok(bare);
    assert.ok(group.slots.every((slot) => jewelryOf(bare.look)[slot] === null));
    if (group.slots.length < 2) continue;
    for (const { id: side } of JEWELRY_SIDES) {
      const c = cases.find(
        (entry) => entry.id === `feminine-jewel-side-${group.id}-${side}`,
      );
      assert.ok(c);
      assert.deepEqual(
        group.slots.filter((slot) => jewelryOf(c.look)[slot]),
        slotsFor(group.id, side),
      );
    }
  }
});

test("jewelry catalogs show both gem and fabric palettes where available", () => {
  const cases = appearanceCases();
  for (const group of JEWELRY_GROUPS) {
    const pieces = piecesFor(group.id);
    for (const finish of [true, "color"]) {
      if (!pieces.some((piece) => piece.stone === finish)) continue;
      const prefix = `feminine-${finish === true ? "stone" : "fabric"}-${group.id.toLowerCase()}-`;
      const rows = cases.filter((c) => c.id.startsWith(prefix));
      assert.deepEqual(
        rows.map((row) => {
          const worn = jewelryOf(row.look)[group.slots[0]];
          assert.equal(
            pieces.find((piece) => piece.id === worn?.piece)?.stone,
            finish,
          );
          return worn?.stone;
        }),
        STONES.map((stone) => stone.id),
      );
    }
  }
});

test("targeted model screenshots use a complete look and the requested body", () => {
  for (const body of ["feminine", "masculine"] as const) {
    const hat = appearanceCaseForModel("hat-beanie", body);
    assert.ok(hat);
    assert.equal(hat.look.body, body);
    assert.equal(wearOf(hat.look).hat?.id, "beanie");
    assert.ok(look.validateLook(hat.look));
    const shoe = appearanceCaseForModel("shoes-pirate-boots", body);
    assert.equal(shoe?.look.shoes, "pirate-boots");
  }
});
