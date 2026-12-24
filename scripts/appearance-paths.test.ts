// Tests the gallery's PR path selection independently of the screenshot sampler.
import assert from "node:assert/strict";
import test from "node:test";
import { affectsAppearance } from "./appearance-paths.ts";

test("selects changed appearance inputs, including deleted paths", () => {
  for (const path of [
    "src/client/avatar/human/HumanDoll.tsx",
    "public/doll/lips-nude-pink-gloss.png",
    "public/models/doll/body.glb",
    "public/models/doll/textures/doll-face-m.png",
    "src/game/wardrobe.ts",
    "src/game/gaits.ts",
    "src/client/world/quality.ts",
    "src/client/world/view.ts",
    "src/client/world/dataset.ts",
    "src/client/world/guards.ts",
    "src/client/world/ready.ts",
    "src/game/dance/clips.ts",
    "src/game/dance/stride.ts",
    "src/game/dance/mocap.ts",
    "src/game/graphics.ts",
    "src/client/world/Effects.tsx",
    "scripts/appearance-gallery.ts",
    ".github/workflows/appearance-gallery.yml",
  ])
    assert.ok(affectsAppearance(["README.md", path]), path);
});

test("unrelated and test-only changes skip rendering", () => {
  assert.equal(affectsAppearance([]), false);
  assert.equal(
    affectsAppearance([
      "docs/specs/2026-11-18-character-gallery-design.md",
      "src/client/city/City.tsx",
      "src/client/rooms/garden/Dressing.tsx",
      "src/game/audio.ts",
      "src/net/protocol.ts",
      "src/client/avatar/human/jewelryAssets.test.ts",
      "src/client/avatar/human/HumanDoll.test.tsx",
      "art/doll/blender/build_doll.py",
      "public/closet/eye-round.webp",
      "scripts/optimize-doll.sh",
      "scripts/pruneMorphs.ts",
      "scripts/hairAnchors.ts",
      "scripts/appearance-paths.test.ts",
    ]),
    false,
  );
});

test("UI frame-only changes skip the doll lab gallery", () => {
  // The gallery loads avatar/lineup.html, which imports nothing under src/client/ui.
  for (const path of [
    "src/client/ui/Onboarding.tsx",
    "src/client/ui/PiercingPanel.tsx",
    "src/client/ui/MirrorPanel.tsx",
    "src/client/ui/kit/Panel.tsx",
    "src/client/ui/styles/panels.css",
  ])
    assert.equal(affectsAppearance([path]), false, path);
});
