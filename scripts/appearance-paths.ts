// Select appearance-changing paths from a NUL-delimited Git diff on stdin.
import { readFileSync } from "node:fs";

// art/doll/, public/closet/, and offline build scripts (optimize-doll.sh,
// pruneMorphs.ts, hairAnchors.ts) are deliberately absent: the gallery renders
// avatar/lineup.html from the shipped models, not Blender sources or 2D icons.
const DIRECTORIES = [
  "public/doll/",
  "public/models/doll/",
  "src/client/avatar/",
  "src/client/effects/",
];

// src/client/ui/ is deliberately absent: the gallery loads avatar/lineup.html,
// whose import graph reaches no UI file (only src/client/world/*, listed below).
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
    "World.tsx",
    "CreatorFrame.tsx",
    "AutoExposure.tsx",
    "Effects.tsx",
    "dataset.ts",
    "guards.ts",
    "quality.ts",
    "ready.ts",
    "view.ts",
  ].map((name) => `src/client/world/${name}`),
]);

export function affectsAppearance(paths: readonly string[]): boolean {
  return paths.some(
    (path) =>
      !path.endsWith(".test.ts") &&
      !path.endsWith(".test.tsx") &&
      !path.endsWith(".md") &&
      !path.endsWith(".py") &&
      (FILES.has(path) ||
        DIRECTORIES.some((prefix) => path.startsWith(prefix)) ||
        path.startsWith("public/models/doll/textures/doll-") ||
        path.startsWith("scripts/appearance-")),
  );
}

if (import.meta.main)
  console.log(affectsAppearance(readFileSync(0, "utf8").split("\0")));
