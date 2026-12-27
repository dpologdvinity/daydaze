// Tests for the merge train's footprints and the interaction rule that decides
// which pull requests may land as one group (scripts/merge-train/interact.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestMapEntry } from "../select-tests.ts";
import { footprint, interacts, type Footprint } from "./interact.ts";

const MAP: TestMapEntry[] = [
  {
    title: "Ramen Rush: a shift",
    files: ["src/client/App.tsx", "src/game/minigames/ramen.ts"],
  },
  {
    title: "the zoo's gate",
    files: [
      "src/client/App.tsx",
      "src/game/venues/outdoors/zoo.ts",
      "src/game/zoo2.ts",
    ],
  },
  {
    title: "Lune: take a chair",
    files: ["src/client/App.tsx", "src/game/venues/nightlife/lune.ts"],
  },
  {
    title: "Vinyl Vault sells a record",
    files: ["src/client/App.tsx", "src/game/vinyl.ts"],
  },
];
const none = new Set<string>();
const fp = (...files: string[]) => footprint(files, none, MAP, none);

test("interacts: disjoint game files with no shared test don't interact", () => {
  assert.equal(
    interacts(
      fp("src/game/venues/outdoors/zoo.ts"),
      fp("src/game/venues/nightlife/lune.ts"),
    ),
    false,
  );
});

test("interacts: a file every test loads interacts with any game change", () => {
  assert.equal(
    interacts(fp("src/client/App.tsx"), fp("src/game/venues/outdoors/zoo.ts")),
    true,
  );
});

test("interacts: different files that share a test interact", () => {
  assert.equal(
    interacts(fp("src/game/venues/outdoors/zoo.ts"), fp("src/game/zoo2.ts")),
    true,
  );
});

test("interacts: two PRs that each need every test interact", () => {
  const [a, b] = [fp("package.json"), fp("tests/test-map.ts")];
  assert.equal(a.tests, "all");
  assert.equal(b.tests, "all");
  assert.equal(interacts(a, b), true);
});

test("interacts: docs-only PRs group unless they share a file", () => {
  assert.equal(interacts(fp("docs/a.md"), fp("docs/b.md")), false);
  assert.equal(interacts(fp("docs/a.md"), fp("docs/a.md")), true);
});

test("interacts: docs-only never interacts with game code", () => {
  assert.equal(interacts(fp("README.md"), fp("src/client/App.tsx")), false);
});

test("interacts: package.json interacts with every game change", () => {
  assert.equal(
    interacts(fp("package.json"), fp("src/game/venues/outdoors/zoo.ts")),
    true,
  );
  assert.equal(interacts(fp("package.json"), fp("docs/a.md")), false);
});

test("footprint: added files don't force the full suite", () => {
  const f = footprint(
    ["src/game/new.ts", "src/game/venues/outdoors/zoo.ts"],
    new Set(["src/game/new.ts"]),
    MAP,
    none,
  );
  assert.deepEqual(f.tests, new Set(["the zoo's gate"]));
  assert.ok(f.files.has("src/game/new.ts"));
});

test("footprint: only added files is game code with no tests", () => {
  const f = footprint(
    ["src/game/new.ts"],
    new Set(["src/game/new.ts"]),
    MAP,
    none,
  );
  assert.equal(f.game, true);
  assert.deepEqual(f.tests, new Set());
});

test("footprint: spec edits alone are not game code", () => {
  assert.equal(fp("tests/client.spec.ts").game, false);
});

test("footprint: a spec helper still means all", () => {
  assert.equal(fp("tests/test-map.ts").tests, "all");
});

test("footprint: an added config file is not exempt from the lookup", () => {
  // Vite loads postcss.config.js on its own: no modified file imports it
  const f = footprint(
    ["postcss.config.js"],
    new Set(["postcss.config.js"]),
    MAP,
    none,
  );
  assert.equal(f.tests, "all");
});

test("footprint: an added file a spec imports is not exempt either", () => {
  const f = footprint(
    ["src/game/new.ts"],
    new Set(["src/game/new.ts"]),
    MAP,
    new Set(["src/game/new.ts"]),
  );
  assert.equal(f.tests, "all");
});

test("footprint: a truncated file list is marked unknown", () => {
  assert.equal(fp("docs/a.md", "*").unknown, true);
  assert.equal(fp("docs/a.md").unknown, undefined);
});

test("interacts: an unknown footprint may share any file, so it meets any nonempty one", () => {
  const unknown: Footprint = { ...fp("docs/b.md"), unknown: true };
  assert.equal(interacts(unknown, fp("docs/a.md")), true);
  assert.equal(interacts(fp("docs/a.md"), unknown), true);
  assert.equal(interacts(unknown, unknown), true);
  // nothing changed on the other side: nothing to share
  assert.equal(interacts(unknown, fp()), false);
  // complete lists still match by path
  assert.equal(interacts(fp("docs/b.md"), fp("docs/a.md")), false);
});
