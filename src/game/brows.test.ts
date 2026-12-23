// Shared eyebrow curves must preserve existing faces while supporting new arches.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BROW_COLORS,
  BROW_DESIGNS,
  DEFAULT_BROW_TUNE,
  browColor,
  browRise,
  tunedBrow,
} from "./brows.ts";

test("existing sculpted brows keep their original curve", () => {
  const brow = BROW_DESIGNS["brows-sculpted-espresso"];
  for (const t of [0, 0.1, 0.35, 0.6, 0.7, 1]) {
    const old =
      0.046 +
      0.022 * Math.sin(Math.PI * Math.min(t / 0.7, 1)) * (t < 0.7 ? 1 : 0) +
      0.004 * t -
      (t > 0.7 ? (t - 0.7) * 0.05 : 0);
    assert.ok(Math.abs(browRise(brow, t) - old) < 1e-10);
  }
});

test("straight brows stay flat across the inner brow and angled brows peak farther out", () => {
  const straight = BROW_DESIGNS["brows-natural-straight"];
  assert.equal(browRise(straight, 0.15), browRise(straight, 0.6));
  const angled = BROW_DESIGNS["brows-angled"];
  assert.ok(browRise(angled, 0.55) > browRise(angled, 0.35));
  assert.ok(BROW_DESIGNS["brows-full-straight"].thickness > straight.thickness);
});

test("new brow designs stay within the painter's range and differ from the old", () => {
  const bushy = BROW_DESIGNS["brows-bushy"];
  const pencil = BROW_DESIGNS["brows-pencil"];
  assert.ok(bushy.thickness > BROW_DESIGNS["brows-full-straight"].thickness);
  assert.ok(pencil.thickness < BROW_DESIGNS["brows-y2k-thin"].thickness);
  // the tails: downturned drops below its inner end, upswept climbs past it
  const down = BROW_DESIGNS["brows-downturned"];
  const up = BROW_DESIGNS["brows-upswept"];
  assert.ok(browRise(down, 0.95) < browRise(down, 0.05));
  assert.ok(browRise(up, 0.95) > browRise(up, 0.05));
  for (const design of Object.values(BROW_DESIGNS)) {
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const rise = browRise(design, t);
      assert.ok(rise > 0 && rise < 0.12, `${rise} at ${t}`);
    }
  }
});

test("browColor resolves custom color when provided and falls back to design color", () => {
  assert.equal(
    browColor({ brows: "brows-sculpted-espresso" }),
    BROW_DESIGNS["brows-sculpted-espresso"].color,
  );
  assert.equal(
    browColor({ brows: "brows-y2k-thin" }),
    BROW_DESIGNS["brows-y2k-thin"].color,
  );
  assert.equal(
    browColor({ brows: "brows-sculpted-espresso", browColor: "#ff0088" }),
    "#ff0088",
  );
  assert.equal(
    browColor({ brows: "brows-feathered-honey", browColor: "#123456" }),
    "#123456",
  );
});

test("natural eyebrow color presets are valid RGB colors", () => {
  for (const preset of BROW_COLORS) {
    assert.match(preset.id, /^#[0-9a-fA-F]{6}$/);
    assert.ok(preset.label.length > 0);
  }
});

test("brow sliders lift, tilt, thicken and lengthen a design without touching it at zero", () => {
  const base = BROW_DESIGNS["brows-soft-arch"];
  const same = tunedBrow(base, DEFAULT_BROW_TUNE);
  for (const t of [0, 0.5, 1])
    assert.ok(Math.abs(browRise(same, t) - browRise(base, t)) < 1e-12);
  assert.equal(same.thickness, base.thickness);
  const up = tunedBrow(base, { ...DEFAULT_BROW_TUNE, height: 1 });
  assert.ok(browRise(up, 0.3) > browRise(base, 0.3));
  const tilted = tunedBrow(base, { ...DEFAULT_BROW_TUNE, tilt: -1 });
  assert.ok(browRise(tilted, 0.95) < browRise(base, 0.95));
  assert.ok(Math.abs(browRise(tilted, 0) - browRise(base, 0)) < 1e-12);
  assert.ok(
    tunedBrow(base, { ...DEFAULT_BROW_TUNE, fullness: 1 }).thickness >
      base.thickness,
  );
  assert.ok(
    (tunedBrow(base, { ...DEFAULT_BROW_TUNE, length: -1 }).reach ?? 1) < 1,
  );
});
