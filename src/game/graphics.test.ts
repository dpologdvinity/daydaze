// Tests for the graphics settings model: presets, advanced changes,
// validation of stored values and the move from the old quality setting.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  staticAssetDetail,
  TIERS,
  aoLook,
  autoGraphics,
  changeAdvanced,
  cleanGraphics,
  defaultGraphics,
  detailOf,
  forcedGraphics,
  modelDetailOf,
  presetGraphics,
  resolveModelDetail,
  modelDistanceTier,
} from "./graphics.ts";

test("auto starts on Balanced's values", () => {
  const auto = defaultGraphics();
  assert.equal(auto.preset, "auto");
  assert.deepEqual({ ...auto, preset: "balanced" }, presetGraphics("balanced"));
});

test("presets map to the three tiers and Performance keeps today's low look", () => {
  assert.equal(presetGraphics("performance").tier, "low");
  assert.equal(presetGraphics("balanced").tier, "high");
  assert.equal(presetGraphics("realistic").tier, "ultra");
  const low = presetGraphics("performance");
  assert.equal(low.post, false);
  assert.equal(low.reflections, false);
  assert.equal(low.scale, 1);
  assert.equal(low.distance, "medium");
});

test("changing one advanced setting switches to Custom and keeps the rest", () => {
  const next = changeAdvanced(presetGraphics("realistic"), { ao: false });
  assert.equal(next.preset, "custom");
  assert.equal(next.ao, false);
  assert.equal(next.tier, "ultra");
  assert.equal(next.shadows, true);
});

test("only Realistic is natural color, with a low bloom", () => {
  assert.equal(presetGraphics("realistic").natural, true);
  assert.ok(
    presetGraphics("realistic").bloom < presetGraphics("balanced").bloom,
  );
  for (const p of ["auto", "performance", "balanced"] as const)
    assert.equal(presetGraphics(p).natural, false);
});

test("cleanGraphics keeps a custom natural flag and repairs a bad one", () => {
  const custom = changeAdvanced(presetGraphics("balanced"), { natural: true });
  assert.equal(cleanGraphics(JSON.parse(JSON.stringify(custom))).natural, true);
  assert.equal(cleanGraphics({ ...custom, natural: "yes" }).natural, false);
});

test("auto steps down: resolution first, then the Performance tier", () => {
  assert.equal(autoGraphics(0).scale, 1.5);
  assert.equal(autoGraphics(1).scale, 1);
  assert.equal(autoGraphics(1).tier, "high");
  // ambient occlusion and distance detail step down at step 1
  assert.equal(autoGraphics(0).ao, true);
  assert.equal(autoGraphics(0).lod, "balanced");
  assert.equal(autoGraphics(1).ao, false);
  assert.equal(autoGraphics(1).lod, "performance");
  assert.equal(autoGraphics(2).tier, "low");
  assert.equal(autoGraphics(2).lod, "performance");
  assert.equal(autoGraphics(9).tier, "low");
});

test("a forced tier (the ?quality flag) uses that tier's preset", () => {
  assert.deepEqual(forcedGraphics("low"), presetGraphics("performance"));
  assert.deepEqual(forcedGraphics("ultra"), presetGraphics("realistic"));
});

test("cleanGraphics keeps a valid custom object", () => {
  const custom = changeAdvanced(presetGraphics("balanced"), {
    bloom: 0.5,
    fpsCap: 30,
    scale: 0.75,
    distance: "far",
  });
  assert.deepEqual(cleanGraphics(JSON.parse(JSON.stringify(custom))), custom);
});

test("a named preset always takes its own values, not stored ones", () => {
  const tampered = { ...presetGraphics("performance"), post: true, bloom: 2 };
  assert.deepEqual(cleanGraphics(tampered), presetGraphics("performance"));
});

test("cleanGraphics repairs custom fields one by one", () => {
  const fixed = cleanGraphics({
    preset: "custom",
    tier: "ultra",
    shadows: "yes",
    ao: true,
    reflections: false,
    post: true,
    bloom: 99,
    distance: "forever",
    scale: 1.1,
    fpsCap: 45,
  });
  const base = presetGraphics("balanced");
  assert.equal(fixed.preset, "custom");
  assert.equal(fixed.tier, "ultra");
  assert.equal(fixed.shadows, base.shadows);
  assert.equal(fixed.ao, true);
  assert.equal(fixed.reflections, false);
  assert.equal(fixed.bloom, base.bloom);
  assert.equal(fixed.distance, base.distance);
  assert.equal(fixed.scale, base.scale);
  assert.equal(fixed.fpsCap, base.fpsCap);
});

test("garbage gives auto; the old quality setting migrates", () => {
  for (const raw of [null, undefined, 3, "low", [], { preset: "ultra" }])
    assert.deepEqual(cleanGraphics(raw), defaultGraphics());
  assert.equal(cleanGraphics(undefined, "low").preset, "performance");
  assert.equal(cleanGraphics(undefined, "high").preset, "balanced");
  assert.equal(cleanGraphics(undefined, "auto").preset, "auto");
  assert.equal(cleanGraphics(undefined, "ultra").preset, "auto");
  // a stored object beats the legacy value
  assert.equal(
    cleanGraphics(presetGraphics("realistic"), "low").preset,
    "realistic",
  );
});

test("only Realistic enables atmosphere shafts and film camera switches by default", () => {
  const real = presetGraphics("realistic");
  assert.equal(real.shafts, true);
  assert.equal(real.dof, true);
  assert.equal(real.motionBlur, true);
  assert.equal(real.film, true);
  assert.equal(real.lod, "visuals");
  assert.equal(presetGraphics("performance").lod, "performance");
  assert.equal(presetGraphics("balanced").lod, "balanced");
  assert.equal(presetGraphics("auto").lod, "balanced");
  for (const p of ["auto", "performance", "balanced"] as const) {
    const g = presetGraphics(p);
    assert.equal(g.shafts, false);
    assert.equal(g.dof, false);
    assert.equal(g.motionBlur, false);
    assert.equal(g.film, false);
  }
});

test("cleanGraphics keeps valid custom lod mode and falls back by tier", () => {
  const custom = changeAdvanced(presetGraphics("performance"), {
    lod: "visuals",
  });
  assert.equal(
    cleanGraphics(JSON.parse(JSON.stringify(custom))).lod,
    "visuals",
  );
  assert.equal(cleanGraphics({ ...custom, lod: "extreme" }).lod, "performance");
  assert.equal(
    cleanGraphics({
      ...presetGraphics("performance"),
      preset: "custom",
      lod: undefined,
    }).lod,
    "performance",
  );
  assert.equal(
    cleanGraphics({
      ...presetGraphics("balanced"),
      preset: "custom",
      lod: undefined,
    }).lod,
    "balanced",
  );
  assert.equal(
    cleanGraphics({
      ...presetGraphics("realistic"),
      preset: "custom",
      lod: undefined,
    }).lod,
    "visuals",
  );
});

test("cleanGraphics keeps valid custom atmosphere switches and repairs invalid ones", () => {
  const custom = changeAdvanced(presetGraphics("balanced"), {
    shafts: true,
    dof: true,
    motionBlur: true,
    film: true,
  });
  assert.deepEqual(cleanGraphics(JSON.parse(JSON.stringify(custom))), custom);
  const repaired = cleanGraphics({
    ...custom,
    shafts: "yes",
    dof: 1,
    motionBlur: null,
    film: [],
  });
  assert.equal(repaired.shafts, false);
  assert.equal(repaired.dof, false);
  assert.equal(repaired.motionBlur, false);
  assert.equal(repaired.film, false);
});

test("two-entry tables use high's numbers for Balanced and Realistic", () => {
  assert.equal(detailOf("low"), "low");
  assert.equal(detailOf("high"), "high");
  assert.equal(detailOf("ultra"), "high");
});

test("Balanced and Realistic have ambient occlusion, Performance bakes it", () => {
  assert.equal(presetGraphics("balanced").ao, true);
  assert.equal(presetGraphics("realistic").ao, true);
  assert.equal(presetGraphics("performance").ao, false);
});

test("Realistic occlusion is finer than Balanced's, both reach city scale", () => {
  const balanced = aoLook("high");
  const realistic = aoLook("ultra");
  assert.equal(balanced.quality, "performance");
  assert.notEqual(realistic.quality, "performance");
  // wall bases and car undersides are meters across, not centimeters or tens of meters
  for (const look of [balanced, realistic]) {
    assert.ok(look.radius >= 1 && look.radius <= 4);
    assert.ok(look.falloff > 0 && look.falloff <= 1);
  }
});

test("ultra keeps the medium model out to 30 m, like every static asset", () => {
  assert.equal(staticAssetDetail("ultra", 25 ** 2), "medium");
  assert.equal(staticAssetDetail("high", 25 ** 2), "low");
});

test("static props gain geometry and texture detail as the camera approaches", () => {
  for (const tier of TIERS) {
    assert.equal(staticAssetDetail(tier, 40 ** 2), "low");
    assert.notEqual(staticAssetDetail(tier, 4 ** 2), "low");
  }
  assert.equal(staticAssetDetail("low", 4 ** 2), "medium");
  assert.equal(staticAssetDetail("high", 4 ** 2), "high");
  assert.equal(staticAssetDetail("ultra", 10 ** 2), "high");
  assert.equal(staticAssetDetail("high", 16 ** 2), "medium");
});

test("high-quality models can be enabled independently of Performance lighting", () => {
  const performance = presetGraphics("performance");
  assert.equal(modelDetailOf(performance), "low");
  assert.equal(modelDetailOf(presetGraphics("balanced")), "high");
  assert.equal(modelDetailOf(presetGraphics("realistic")), "high");
  const custom = changeAdvanced(performance, { highDetail: true });
  assert.equal(custom.preset, "custom");
  assert.equal(custom.tier, "low");
  assert.equal(custom.shadows, false);
  assert.equal(modelDetailOf(custom), "high");
  assert.deepEqual(cleanGraphics(JSON.parse(JSON.stringify(custom))), custom);
});

test("old custom saves and Auto retain their tier's model detail by default", () => {
  assert.equal(
    modelDetailOf(cleanGraphics({ preset: "custom", tier: "low" })),
    "low",
  );
  assert.equal(
    modelDetailOf(
      cleanGraphics({ preset: "custom", tier: "ultra", highDetail: "yes" }),
    ),
    "high",
  );
  assert.equal(modelDetailOf(autoGraphics(0)), "high");
  assert.equal(modelDetailOf(autoGraphics(2)), "low");
});

test("a scene shows the player's model detail only for the tier it was set on", () => {
  const lowButDetailed = changeAdvanced(presetGraphics("performance"), {
    highDetail: true,
  });
  assert.equal(resolveModelDetail(lowButDetailed, "low"), "high");
  const highButLight = changeAdvanced(presetGraphics("realistic"), {
    highDetail: false,
  });
  assert.equal(resolveModelDetail(highButLight, "ultra"), "low");
  // a preview forced to another tier ignores the setting and uses the tier's
  assert.equal(resolveModelDetail(lowButDetailed, "high"), "high");
  assert.equal(resolveModelDetail(highButLight, "low"), "low");
});

test("cleanGraphics keeps every valid stored tier and repairs an invalid one", () => {
  for (const tier of ["low", "high", "ultra"] as const)
    assert.equal(cleanGraphics({ preset: "custom", tier }).tier, tier);
  assert.equal(
    cleanGraphics({ preset: "custom", tier: "extreme" }).tier,
    defaultGraphics().tier,
  );
});

test("model distance tiers honor the independent detail setting", () => {
  for (const tier of ["low", "high", "ultra"] as const) {
    const graphics = forcedGraphics(tier);
    const enabled = modelDistanceTier({ ...graphics, highDetail: true }, tier);
    const disabled = modelDistanceTier(
      { ...graphics, highDetail: false },
      tier,
    );
    assert.equal(staticAssetDetail(enabled, 4 ** 2), "high");
    assert.equal(staticAssetDetail(enabled, 40 ** 2), "low");
    assert.equal(staticAssetDetail(disabled, 4 ** 2), "medium");
    assert.equal(staticAssetDetail(disabled, 40 ** 2), "low");
    assert.equal(modelDistanceTier(graphics, tier), tier);
  }
  assert.equal(modelDistanceTier(presetGraphics("balanced"), "ultra"), "ultra");
});
