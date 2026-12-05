// Select appearance-changing paths from a NUL-delimited Git diff on stdin.
import { readFileSync } from "node:fs";

const DIRECTORIES = [
  "art/doll/",
  "public/doll/",
  "public/models/doll/",
  "public/closet/",
  "src/client/avatar/",
  "src/client/effects/",
];

const FILES = new Set([
  ".github/workflows/appearance-gallery.yml",
  "package.json",
  "package-lock.json",
  "vite.config.ts",
  ".nvmrc",
  "src/game/dance/clips.ts",
  "src/game/dance/stride.ts",
  "src/game/dance/mocap.ts",
  ...[
    "look",
    "body",
    "brows",
    "beard",
    "gaits",
    "graphics",
    "jewelry",
    "wardrobe",
    "starterLooks",
    "shop",
  ].map((name) => `src/game/${name}.ts`),
  ...[
    "MirrorPanel",
    "Dressing",
    "WardrobePicker",
    "Onboarding",
    "LookChip",
    "BrowPicker",
    "JewelryCounter",
    "PiercingPanel",
    "GraphicsPanel",
    "controls",
  ].map((name) => `src/client/ui/${name}.tsx`),
  ...[
    "World.tsx",
    "CreatorFrame.tsx",
    "AutoExposure.tsx",
    "Effects.tsx",
    "quality.ts",
    "ready.ts",
  ].map((name) => `src/client/world/${name}`),
  "scripts/optimize-doll.sh",
  "scripts/pruneMorphs.ts",
  "scripts/hairAnchors.ts",
]);

export function affectsAppearance(paths: readonly string[]): boolean {
  return paths.some(
    (path) =>
      !path.endsWith(".test.ts") &&
      !path.endsWith(".md") &&
      (FILES.has(path) ||
        DIRECTORIES.some((prefix) => path.startsWith(prefix)) ||
        path.startsWith("public/models/doll-") ||
        path.startsWith("scripts/appearance-")),
  );
}

if (import.meta.main)
  console.log(affectsAppearance(readFileSync(0, "utf8").split("\0")));
