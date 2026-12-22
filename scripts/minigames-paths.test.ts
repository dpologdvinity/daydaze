// Tests scripts/minigames-paths.ts, which decides whether a PR needs to run
// the 2D minigames Playwright suite.
import assert from "node:assert/strict";
import { test } from "node:test";
import { affectsMinigames } from "./minigames-paths.ts";

const FILES: Record<string, string> = {
  "src/minigames/fixture.tsx": `import "./Dialog.css";\nimport { Bassline } from "./bassline/Bassline.tsx";\n`,
  "src/minigames/Dialog.css": ".dialog {}",
  "src/minigames/bassline/Bassline.tsx": `import { play } from "../../audio/instrumentSynths.ts";\n`,
  "src/audio/instrumentSynths.ts": "export const play = () => {};",
  "tests/minigames.spec.ts": `import { test } from "@playwright/test";\n`,
};
const read = (p: string) => FILES[p];

test("skips minigames for unrelated avatar, city, UI, and server changes", () => {
  assert.equal(
    affectsMinigames(
      [
        "public/models/doll/hair-new.glb",
        "public/closet/hair-new.webp",
        "src/client/avatar/human/HumanDoll.tsx",
        "src/client/city/City.tsx",
        "src/client/ui/MirrorPanel.tsx",
        "server/src/worker/index.ts",
      ],
      read,
    ),
    false,
  );
});

test("runs minigames for files in its import closure, src/minigames/, and config files", () => {
  for (const path of [
    "src/minigames/fixture.tsx",
    "src/minigames/newGame/index.tsx",
    "src/minigames/Dialog.css",
    "src/audio/instrumentSynths.ts",
    "tests/minigames.spec.ts",
    "minigames.html",
    "playwright.minigames.config.ts",
    "vite.config.ts",
    ".github/workflows/playwright.yml",
  ]) {
    assert.equal(affectsMinigames([path], read), true, path);
  }
});

test("fails safe when the changed list is empty or an entry cannot be read", () => {
  assert.equal(affectsMinigames([], read), true);
  assert.equal(
    affectsMinigames(["src/client/city/City.tsx"], () => undefined),
    true,
  );
});
