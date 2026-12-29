// Tests for picking which browser tests a pull request runs from the files it
// changed and the test map recorded on main (scripts/select-tests.ts).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  grepFor,
  importersIn,
  isDependencyOnly,
  selectTests,
  specImportClosure,
  specTitlesOf,
  toolchainChanged,
  moduleFiles,
  toolchainMovedSince,
  type TestMapEntry,
} from "./select-tests.ts";

const MAP: TestMapEntry[] = [
  {
    title: "Ramen Rush: a shift",
    files: [
      "src/client/App.tsx",
      "src/game/ramen.ts",
      "public/models/bowl.glb",
    ],
  },
  { title: "the zoo's gate", files: ["src/client/App.tsx", "src/game/zoo.ts"] },
  {
    title: "Lune: take a chair",
    files: ["src/client/App.tsx", "src/game/lune.ts", "server/src/chat.ts"],
  },
  {
    title: "Vinyl Vault sells a record",
    files: ["src/client/App.tsx", "src/game/vinyl.ts"],
  },
];
const none = new Set<string>();

test("a change to files only some tests load runs just those tests", () => {
  assert.deepEqual(selectTests(["src/game/ramen.ts"], MAP, none, false), {
    kind: "some",
    titles: ["Ramen Rush: a shift"],
  });
  assert.deepEqual(
    selectTests(
      ["src/game/zoo.ts", "public/models/bowl.glb"],
      MAP,
      none,
      false,
    ),
    {
      kind: "some",
      titles: ["Ramen Rush: a shift", "the zoo's gate"],
    },
  );
});

test("docs and unit tests alone run no browser tests", () => {
  assert.deepEqual(
    selectTests(["README.md", "src/game/ramen.test.ts"], MAP, none, false),
    {
      kind: "none",
    },
  );
  // the unit test is ignored, the module it tests still selects
  assert.deepEqual(
    selectTests(
      ["src/game/ramen.test.ts", "src/game/ramen.ts"],
      MAP,
      none,
      false,
    ),
    {
      kind: "some",
      titles: ["Ramen Rush: a shift"],
    },
  );
});

test("anything the map cannot vouch for runs the full suite", () => {
  const all = (changed: string[], specImports = none) =>
    selectTests(changed, MAP, specImports, false).kind;
  assert.equal(selectTests(["src/game/ramen.ts"], [], none, false).kind, "all"); // no map yet
  assert.equal(all(["src/game/new-thing.ts"]), "all"); // no recorded test loaded it
  assert.equal(all(["index.html"]), "all");
  assert.equal(all(["src/game/ramen.ts", "vite.config.ts"]), "all");
  // a spec imports it directly, so its expectations can change with it
  assert.equal(
    all(["src/game/ramen.ts"], new Set(["src/game/ramen.ts"])),
    "all",
  );
});

test("a dependency-only change runs no browser tests, like Dependabot", () => {
  const pick = (changed: string[], toolchainMoved = false) =>
    selectTests(changed, MAP, none, toolchainMoved);
  assert.deepEqual(pick(["package-lock.json"]), { kind: "none" });
  assert.deepEqual(pick(["package.json", "package-lock.json"]), {
    kind: "none",
  });
  // no map yet still skips: the bump needs no map to vouch for it
  assert.deepEqual(selectTests(["package-lock.json"], [], none, false), {
    kind: "none",
  });
  // mixed with game code, only the game code selects
  assert.deepEqual(pick(["package-lock.json", "src/game/zoo.ts"]), {
    kind: "some",
    titles: ["the zoo's gate"],
  });
  // a Playwright or Vite bump changes how the tests run
  assert.equal(pick(["package-lock.json"], true).kind, "all");
  assert.equal(pick(["package.json", "src/game/zoo.ts"], true).kind, "all");
});

test("server files select by the test map, not a hand-written list", () => {
  const pick = (changed: string[], specImports = none) =>
    selectTests(changed, MAP, specImports, false);
  // no test loaded it: the Worker cannot change a browser test
  assert.deepEqual(pick(["server/src/worker/index.ts"]), { kind: "none" });
  assert.deepEqual(
    pick(["server/migrations/0001.sql", "server/wrangler.jsonc"]),
    {
      kind: "none",
    },
  );
  // the client imports it: the tests that load it run
  assert.deepEqual(pick(["server/src/chat.ts"]), {
    kind: "some",
    titles: ["Lune: take a chair"],
  });
  // a spec importing it directly still runs everything
  assert.equal(
    pick(
      ["server/src/worker/index.ts"],
      new Set(["server/src/worker/index.ts"]),
    ).kind,
    "all",
  );
  // with no map nothing can be vouched for
  assert.equal(
    selectTests(["server/src/worker/index.ts"], [], none, false).kind,
    "all",
  );
});

test("test infrastructure always runs the full suite", () => {
  for (const f of [
    "e2e/client.spec.ts",
    "e2e/test-map.ts",
    "e2e/fixtures/data.json",
    "e2e/config/playwright.config.ts",
    "e2e/config/playwright.online.config.ts",
    ".github/workflows/playwright.yml",
  ])
    assert.equal(selectTests([f], MAP, none, false).kind, "all", f);
});

test("a change most tests load runs the full suite instead of a long list", () => {
  assert.equal(
    selectTests(["src/client/App.tsx"], MAP, none, false).kind,
    "all",
  );
});

test("grepFor matches each selected title literally", () => {
  const re = new RegExp(
    grepFor(["Ramen Rush: a shift", "the zoo's gate (1+1)"]),
  );
  assert.ok(re.test("Ramen Rush: a shift"));
  assert.ok(re.test("chromium › client.spec.ts › the zoo's gate (1+1)"));
  assert.ok(re.test("chromium › client.spec.ts › Ramen Rush: a shift @slow"));
  assert.ok(!re.test("Lune: take a chair"));
  // parentheses and plus signs are literal, not regex syntax
  assert.ok(!re.test("the zoo's gate 11"));
});

test("specImportClosure follows relative imports transitively", () => {
  const files: Record<string, string> = {
    "e2e/client.spec.ts": `import { a } from "../src/game/a.ts";\nimport { x } from "@playwright/test";\nimport { d } from "./dock.ts";`,
    "e2e/dock.ts": `export const d = 1;`,
    "src/game/a.ts": `import { b } from "./b.ts";\nexport { c } from "./sub/c.ts";`,
    "src/game/b.ts": `export const b = 1;`,
    "src/game/sub/c.ts": `export const c = 1;`,
  };
  const read = (p: string) => files[p];
  assert.deepEqual(
    [...specImportClosure(["e2e/client.spec.ts"], read)].sort(),
    [
      "e2e/client.spec.ts",
      "e2e/dock.ts",
      "src/game/a.ts",
      "src/game/b.ts",
      "src/game/sub/c.ts",
    ],
  );
});

const lock = (versions: Record<string, string>) => ({
  packages: {
    "": { devDependencies: { vite: "^8.0.0" } },
    ...Object.fromEntries(
      Object.entries(versions).map(([name, version]) => [
        `node_modules/${name}`,
        { version },
      ]),
    ),
  },
});
const pkg = {
  devDependencies: { vite: "^8.0.0", "@playwright/test": "^1.60.0" },
};

test("toolchainChanged sees Playwright and Vite moving, not other packages", () => {
  const base = {
    pkg,
    lock: lock({
      vite: "8.0.1",
      "cross-spawn": "7.0.6",
      "@playwright/test": "1.60.0",
    }),
  };
  const withLock = (versions: Record<string, string>) => ({
    pkg,
    lock: lock({ vite: "8.0.1", "@playwright/test": "1.60.0", ...versions }),
  });
  assert.equal(
    toolchainChanged(base, withLock({ "cross-spawn": "7.1.2" })),
    false,
  );
  assert.equal(
    toolchainChanged(base, withLock({ "cross-spawn": "7.0.6", vite: "8.0.2" })),
    true,
  );
  assert.equal(
    toolchainChanged(
      base,
      withLock({ "cross-spawn": "7.0.6", "@playwright/test": "1.61.0" }),
    ),
    true,
  );
  assert.equal(
    toolchainChanged(
      base,
      withLock({ "cross-spawn": "7.0.6", "@vitejs/plugin-react": "5.0.0" }),
    ),
    true,
  );
  assert.equal(
    toolchainChanged(
      base,
      withLock({ "cross-spawn": "7.0.6", "playwright-core": "1.61.0" }),
    ),
    true,
  );
  // a nested copy counts too
  assert.equal(
    toolchainChanged(
      base,
      withLock({ "cross-spawn": "7.0.6", "x/node_modules/vite": "7.0.0" }),
    ),
    true,
  );
  // a changed declared range counts even if the lockfile did not move
  assert.equal(
    toolchainChanged(base, {
      pkg: {
        devDependencies: { vite: "^8.1.0", "@playwright/test": "^1.60.0" },
      },
      lock: base.lock,
    }),
    true,
  );
  // unreadable shapes compare equal to themselves, not to a real lockfile
  assert.equal(
    toolchainChanged({ pkg: null, lock: null }, { pkg: null, lock: null }),
    false,
  );
});

test("isDependencyOnly is true for a lockfile bump alone", () => {
  assert.equal(isDependencyOnly(["package-lock.json"], false), true);
  assert.equal(
    isDependencyOnly(["package-lock.json", "docs/x.md"], false),
    true,
  );
  assert.equal(isDependencyOnly(["package-lock.json"], true), false);
  assert.equal(
    isDependencyOnly(["package-lock.json", "src/game/zoo.ts"], false),
    false,
  );
  assert.equal(isDependencyOnly(["docs/x.md"], false), false);
});

test("a package.json change to how Vite starts counts as a toolchain move", () => {
  const withScripts = (dev: string) => ({
    pkg: { ...pkg, scripts: { dev, build: "vite build" } },
    lock: lock({ vite: "8.0.1" }),
  });
  assert.equal(
    toolchainChanged(withScripts("vite"), withScripts("vite")),
    false,
  );
  assert.equal(
    toolchainChanged(withScripts("vite"), withScripts("vite --host")),
    true,
  );
});

test("toolchainMovedSince fails safe when it cannot compare", () => {
  const same = { pkg, lock: lock({ vite: "8.0.1" }) };
  const bumped = { pkg, lock: lock({ vite: "8.0.2" }) };
  const reader = (base: unknown, head: unknown) => (rev: string | undefined) =>
    rev === undefined ? { pkg, lock: head } : { pkg, lock: base };
  const dep = ["package-lock.json"];
  // not a dependency change: nothing to compare
  assert.equal(toolchainMovedSince(["src/a.ts"], undefined), false);
  // no base revision, or an unreadable manifest: assume moved
  assert.equal(toolchainMovedSince(dep, undefined), true);
  assert.equal(
    toolchainMovedSince(dep, "HEAD^1", () => ({ pkg, lock: undefined })),
    true,
  );
  assert.equal(
    toolchainMovedSince(dep, "HEAD^1", reader(same.lock, same.lock)),
    false,
  );
  assert.equal(
    toolchainMovedSince(dep, "HEAD^1", reader(same.lock, bumped.lock)),
    true,
  );
});

// a module no recorded test loaded (new since main's map): its importers decide
const importersOf =
  (graph: Record<string, string[]>) =>
  (f: string): string[] =>
    graph[f] ?? [];

test("a new module runs the tests of the modules that import it", () => {
  const ctx = {
    importers: importersOf({
      "src/game/new.ts": ["src/game/zoo.ts"],
    }),
  };
  assert.deepEqual(selectTests(["src/game/new.ts"], MAP, none, false, ctx), {
    kind: "some",
    titles: ["the zoo's gate"],
  });
});

test("a new module looks through new importers, and nobody importing it runs nothing", () => {
  const ctx = {
    importers: importersOf({
      "src/game/a.ts": ["src/game/b.ts"],
      "src/game/b.ts": ["src/game/ramen.ts"],
    }),
  };
  assert.deepEqual(selectTests(["src/game/a.ts"], MAP, none, false, ctx), {
    kind: "some",
    titles: ["Ramen Rush: a shift"],
  });
  assert.deepEqual(selectTests(["src/game/orphan.ts"], MAP, none, false, ctx), {
    kind: "none",
  });
});

test("a new module still runs the full suite when it can't be vouched for", () => {
  const ctx = { importers: importersOf({ "src/game/a.ts": ["e2e/x.ts"] }) };
  // an importer outside the game code, or one a spec imports
  assert.equal(
    selectTests(["src/game/a.ts"], MAP, none, false, ctx).kind,
    "all",
  );
  assert.equal(
    selectTests(["src/game/b.ts"], MAP, new Set(["src/game/s.ts"]), false, {
      importers: importersOf({ "src/game/b.ts": ["src/game/s.ts"] }),
    }).kind,
    "all",
  );
  // an asset is referenced by string, not import; no importer lookup at all
  assert.equal(
    selectTests(["public/models/new.glb"], MAP, none, false, ctx).kind,
    "all",
  );
  assert.equal(selectTests(["src/game/a.ts"], MAP, none, false).kind, "all");
});

test("an edited browser spec runs its own tests plus the mapped ones", () => {
  const ctx = { specTitles: () => ["a brand new test"] };
  assert.deepEqual(
    selectTests(
      ["e2e/real-city.spec.ts", "src/game/zoo.ts"],
      MAP,
      none,
      false,
      ctx,
    ),
    { kind: "some", titles: ["a brand new test", "the zoo's gate"] },
  );
  // unreadable titles, or another spec or helper: the full suite
  assert.equal(selectTests(["e2e/city.spec.ts"], MAP, none, false).kind, "all");
  assert.equal(
    selectTests(["e2e/test-map.ts"], MAP, none, false, ctx).kind,
    "all",
  );
});

test("specTitlesOf lists literal titles and the fixed part of template ones", () => {
  const src = [
    `test("real city: facades build", async () => {});`,
    `  test.skip('single quoted title', async () => {});`,
    "  test(`${room}: the game starts from its panel`, async () => {});",
    `  expect(/x/.test(url)).toBe(true); test.beforeEach(() => {});`,
  ].join("\n");
  assert.deepEqual(specTitlesOf(src), [
    "real city: facades build",
    "single quoted title",
    ": the game starts from its panel",
  ]);
  // a title built at run time, or one too short to name it, can't be listed
  assert.equal(specTitlesOf(`test(name, async () => {});`), undefined);
  assert.equal(specTitlesOf("test(`${a}`, async () => {});"), undefined);
});

test("importersIn maps relative imports to the modules that make them", () => {
  const files: Record<string, string> = {
    "src/a.ts": `import { b } from "./b.ts";`,
    "src/sub/c.tsx": `export * from "../b.ts"; const x = import("../d.ts");`,
  };
  const importers = importersIn(
    () => Object.keys(files),
    (p) => files[p],
  );
  assert.deepEqual(importers("src/b.ts").sort(), ["src/a.ts", "src/sub/c.tsx"]);
  assert.deepEqual(importers("src/d.ts"), ["src/sub/c.tsx"]);
  assert.deepEqual(importers("src/zzz.ts"), []);
});

test("a file a browser spec imports runs that spec's tests and the page users'", () => {
  const specImports = new Set(["src/game/zoo.ts"]);
  const ctx = {
    specsImporting: () => ["e2e/real-city.spec.ts"],
    specTitles: () => ["a real city test"],
  };
  assert.deepEqual(
    selectTests(["src/game/zoo.ts"], MAP, specImports, false, ctx),
    { kind: "some", titles: ["a real city test", "the zoo's gate"] },
  );
  // imported by a spec outside the selection, or no way to tell: full suite
  assert.equal(
    selectTests(["src/game/zoo.ts"], MAP, specImports, false, {
      ...ctx,
      specsImporting: () => ["e2e/online.spec.ts"],
    }).kind,
    "all",
  );
  assert.equal(
    selectTests(["src/game/zoo.ts"], MAP, specImports, false).kind,
    "all",
  );
});

test("a city change every test loads runs a smoke set of the tests that reach most of the city", () => {
  const files = (n: number) => [
    "src/client/city/Core.tsx",
    ...Array.from({ length: n }, (_, i) => `src/game/city/lazy${i}.ts`),
  ];
  const map = Array.from({ length: 40 }, (_, i) => ({
    title: `t${String(i).padStart(2, "0")}`,
    files: files(i),
  }));
  const pick = selectTests(["src/client/city/Core.tsx"], map, none, false, {
    smoke: true,
  });
  // without the opt-in (merge train, catch-up) every test stays in play
  assert.equal(
    selectTests(["src/client/city/Core.tsx"], map, none, false).kind,
    "all",
  );
  assert.equal(pick.kind, "some");
  assert.deepEqual(pick.kind === "some" ? pick.titles.length : 0, 25);
  // the deepest city tests, not the shallow ones
  assert.ok(pick.kind === "some" && pick.titles.includes("t39"));
  assert.ok(pick.kind === "some" && !pick.titles.includes("t00"));
  // a core file outside the city area still runs everything
  const wide = map.map((t) => ({
    ...t,
    files: [...t.files, "src/client/App.tsx"],
  }));
  assert.equal(
    selectTests(["src/client/App.tsx"], wide, none, false).kind,
    "all",
  );
  // mixing a core city file with other code is not confined to the area
  assert.equal(
    selectTests(
      ["src/client/city/Core.tsx", "src/client/App.tsx"],
      wide,
      none,
      false,
    ).kind,
    "all",
  );
});

test("a new server module follows its importers like a src one", () => {
  const ctx = {
    importers: importersOf({
      "server/src/newFilter.ts": ["src/game/zoo.ts"],
      "server/src/workerOnly.ts": ["server/src/worker/index.ts"],
    }),
  };
  assert.deepEqual(
    selectTests(["server/src/newFilter.ts"], MAP, none, false, ctx),
    { kind: "some", titles: ["the zoo's gate"] },
  );
  assert.deepEqual(
    selectTests(["server/src/workerOnly.ts"], MAP, none, false, ctx),
    { kind: "none" },
  );
});

test("a new city module under an importer every test loads runs the smoke set", () => {
  const map = Array.from({ length: 40 }, (_, i) => ({
    title: `t${String(i).padStart(2, "0")}`,
    files: [
      "src/client/city/Core.tsx",
      ...Array.from({ length: i }, (_, j) => `src/game/city/lazy${j}.ts`),
    ],
  }));
  const ctx = {
    smoke: true,
    importers: importersOf({
      "src/game/city/new.ts": ["src/client/city/Core.tsx"],
    }),
  };
  const pick = selectTests(["src/game/city/new.ts"], map, none, false, ctx);
  assert.equal(pick.kind === "some" ? pick.titles.length : 0, 25);
});

test("selection says why, one line per changed file", () => {
  const lines: string[] = [];
  selectTests(["src/game/zoo.ts", "src/game/ramen.ts"], MAP, none, false, {
    log: (l) => lines.push(l),
  });
  assert.deepEqual(lines, [
    "src/game/zoo.ts: loaded by 1 of 4 tests",
    "src/game/ramen.ts: loaded by 1 of 4 tests",
  ]);
});

test("specTitlesOf gives up on escapes, spaced calls it can't count, and empty specs", () => {
  assert.equal(
    specTitlesOf(`test("it's a \\"quoted\\" title", async () => {});`),
    undefined,
  );
  assert.deepEqual(specTitlesOf(`test ("spaced out title", async () => {});`), [
    "spaced out title",
  ]);
  assert.equal(specTitlesOf(`test\n("two\\nlines", () => {});`), undefined);
  assert.equal(specTitlesOf("export const x = 1;"), undefined);
});

test("importersIn drops an import query", () => {
  const files: Record<string, string> = {
    "src/a.ts": `import raw from "./b.ts?raw";`,
  };
  const importers = importersIn(
    () => Object.keys(files),
    (p) => files[p],
  );
  assert.deepEqual(importers("src/b.ts"), ["src/a.ts"]);
});

test("art/ scripts are excluded by docs-only filtering", () => {
  assert.deepEqual(
    selectTests(["art/doll/blender/refit_hair.py"], MAP, none, false, {
      smoke: true,
    }),
    { kind: "none" },
  );
  // paired with a game file, only the game file selects tests
  assert.deepEqual(
    selectTests(
      ["art/doll/blender/refit_hair.py", "src/game/ramen.ts"],
      MAP,
      none,
      false,
      { smoke: true },
    ),
    { kind: "some", titles: ["Ramen Rush: a shift"] },
  );
});

test("unmapped doll and closet assets run the avatar smoke set when smoke is on", () => {
  const avatarMap: TestMapEntry[] = [
    ...Array.from({ length: 12 }, (_, i) => ({
      title: `avatar test ${String(i).padStart(2, "0")}`,
      files: [
        "src/client/App.tsx",
        "src/client/avatar/human/HumanDoll.tsx",
        // tests 10 and 11 load the most doll/closet assets (ranked first)
        ...(i >= 10
          ? ["public/models/doll/body.glb", "public/closet/hair-a.webp"]
          : []),
      ],
    })),
    ...Array.from({ length: 8 }, (_, i) => ({
      title: `weed munchies: unrelated test ${i}`,
      files: ["src/client/App.tsx", "src/game/weed.ts"],
    })),
  ];
  const lines: string[] = [];
  const pick = selectTests(
    [
      "art/doll/blender/refit_hair.py",
      "public/models/doll/hair-new.glb",
      "public/closet/hair-new.webp",
    ],
    avatarMap,
    none,
    false,
    { smoke: true, log: (l) => lines.push(l) },
  );
  if (pick.kind !== "some") assert.fail(`expected some, got ${pick.kind}`);
  assert.equal(pick.titles.length, 10);
  // tests with the most doll/closet assets win; unrelated tests are excluded
  assert.ok(pick.titles.includes("avatar test 10"));
  assert.ok(pick.titles.includes("avatar test 11"));
  assert.ok(!pick.titles.includes("avatar test 08"));
  assert.ok(!pick.titles.includes("avatar test 09"));
  assert.ok(!pick.titles.includes("weed munchies: unrelated test 0"));
  assert.deepEqual(lines, [
    "public/models/doll/hair-new.glb, public/closet/hair-new.webp: not in the map; avatar smoke set of 10 tests",
  ]);
  // public/closet/ and public/doll/ alone also use the avatar smoke set when smoke is on
  assert.equal(
    selectTests(["public/closet/hair-new.webp"], avatarMap, none, false, {
      smoke: true,
    }).kind,
    "some",
  );
  assert.equal(
    selectTests(["public/doll/lips-new.png"], avatarMap, none, false, {
      smoke: true,
    }).kind,
    "some",
  );
  // without smoke enabled, unmapped doll and closet assets fall back to all
  assert.equal(
    selectTests(["public/models/doll/hair-new.glb"], avatarMap, none, false)
      .kind,
    "all",
  );
  assert.equal(
    selectTests(["public/closet/hair-new.webp"], avatarMap, none, false).kind,
    "all",
  );
  // mixed with an unmapped non-avatar public/ file, falls back to all
  assert.equal(
    selectTests(
      ["public/models/doll/hair-new.glb", "public/models/unknown.glb"],
      avatarMap,
      none,
      false,
      { smoke: true },
    ).kind,
    "all",
  );
  // without any avatar tests in the map, smoke falls back to all
  assert.equal(
    selectTests(["public/models/doll/hair-new.glb"], MAP, none, false, {
      smoke: true,
    }).kind,
    "all",
  );
});

test("editing playwright.yml runs a bounded smoke set when smoke is on", () => {
  const map: TestMapEntry[] = Array.from({ length: 20 }, (_, i) => ({
    title: `t${String(i).padStart(2, "0")}`,
    files: Array.from({ length: i + 1 }, (_, j) => `src/game/m${j}.ts`),
  }));
  const pick = selectTests(
    [".github/workflows/playwright.yml"],
    map,
    none,
    false,
    { smoke: true },
  );
  assert.equal(pick.kind, "some");
  assert.equal(pick.kind === "some" ? pick.titles.length : 0, 10);
  // without smoke opt-in, still falls back to all
  assert.equal(
    selectTests([".github/workflows/playwright.yml"], map, none, false).kind,
    "all",
  );
});

test("smoke sets for broad files skip per-room draw-call budget tests", () => {
  const map: TestMapEntry[] = [
    {
      title: "lune renders within the low-tier draw call budget",
      files: [
        "src/client/city/Core.tsx",
        "src/game/city/a.ts",
        "src/game/city/b.ts",
      ],
    },
    {
      title: "the city loads",
      files: ["src/client/city/Core.tsx", "src/game/city/a.ts"],
    },
    {
      title: "downtown walk",
      files: ["src/client/city/Core.tsx"],
    },
  ];
  const pick = selectTests(["src/client/city/Core.tsx"], map, none, false, {
    smoke: true,
  });
  assert.deepEqual(pick, {
    kind: "some",
    titles: ["downtown walk", "the city loads"],
  });
  // when every candidate is a budget test, fall back so the area keeps smoke coverage
  const budgetOnly: TestMapEntry[] = [
    {
      title: "lune renders within the low-tier draw call budget",
      files: ["src/client/city/Core.tsx"],
    },
  ];
  assert.equal(
    selectTests(["src/client/city/Core.tsx"], budgetOnly, none, false, {
      smoke: true,
    }).kind,
    "all",
  );
});

test("tagged tests in a smoke area override reach ranking when present", () => {
  const map: TestMapEntry[] = [
    {
      title: "closet eyeliner test @avatar",
      files: ["src/client/avatar/human/faceCanvas.ts"],
    },
    {
      title: "unrelated room with many assets",
      files: [
        "src/client/avatar/human/faceCanvas.ts",
        "public/models/doll/a.glb",
        "public/closet/b.webp",
      ],
    },
  ];
  const lines: string[] = [];
  const pick = selectTests(
    ["src/client/avatar/human/faceCanvas.ts"],
    map,
    none,
    false,
    { smoke: true, log: (l) => lines.push(l) },
  );
  assert.deepEqual(pick, {
    kind: "some",
    titles: ["closet eyeliner test @avatar"],
  });
  assert.ok(
    lines.some((l) => l.includes("avatar tag (@avatar) set of 1 tests")),
  );
});

test("broad avatar, look, and net changes run their bounded smoke sets instead of the full suite", () => {
  const map: TestMapEntry[] = Array.from({ length: 40 }, (_, i) => ({
    title: `t${String(i).padStart(2, "0")}`,
    files: [
      "src/client/avatar/human/HumanDoll.tsx",
      "src/client/avatar/human/faceCanvas.ts",
      "src/game/avatar/look.ts",
      "src/net/networkProtocol.ts",
      ...(i >= 35
        ? [
            "src/client/ui/wardrobe/MirrorPanel.tsx",
            "src/client/ui/wardrobe/Dressing.tsx",
            "public/closet/hair-a.webp",
          ]
        : []),
      ...(i < 5
        ? ["src/client/net/FriendsPanel.tsx", "server/src/chat.ts"]
        : []),
    ],
  }));

  // avatar + look + net together (like a liner/lash PR) union their smoke sets
  const lines: string[] = [];
  const pick = selectTests(
    [
      "src/client/avatar/human/faceCanvas.ts",
      "src/game/avatar/look.ts",
      "src/net/networkProtocol.ts",
    ],
    map,
    none,
    false,
    { smoke: true, log: (l) => lines.push(l) },
  );
  if (pick.kind !== "some") assert.fail(`expected some, got ${pick.kind}`);
  assert.ok(pick.titles.includes("t39")); // avatar reach winner
  assert.ok(pick.titles.includes("t00")); // net reach winner
  assert.ok(pick.titles.length <= 25); // 15 avatar + 10 net max
  assert.ok(lines.some((l) => l.includes("avatar smoke set of 15 tests")));
  assert.ok(lines.some((l) => l.includes("net smoke set of 10 tests")));

  // without smoke opt-in (merge train, catch-up), still falls back to all
  assert.equal(
    selectTests(["src/client/avatar/human/faceCanvas.ts"], map, none, false)
      .kind,
    "all",
  );
  assert.equal(
    selectTests(["src/game/avatar/look.ts"], map, none, false).kind,
    "all",
  );
  assert.equal(
    selectTests(["src/net/networkProtocol.ts"], map, none, false).kind,
    "all",
  );

  // mixed with a broad file outside every smoke area, still falls back to all
  const wide = map.map((t) => ({
    ...t,
    files: [...t.files, "src/client/App.tsx"],
  }));
  assert.equal(
    selectTests(
      ["src/client/avatar/human/faceCanvas.ts", "src/client/App.tsx"],
      wide,
      none,
      false,
      { smoke: true },
    ).kind,
    "all",
  );
});

test("broad audio and credits changes run the bounded audio smoke set when smoke is on", () => {
  const audioMap: TestMapEntry[] = Array.from({ length: 20 }, (_, i) => ({
    title: `audio test ${String(i).padStart(2, "0")}`,
    files: [
      "src/audio/soundIds.ts",
      "src/audio/ambience.ts",
      "src/game/core/credits.ts",
      ...(i >= 15 ? ["public/audio/city-day.ogg", "src/audio/engine.ts"] : []),
    ],
  }));
  for (const file of [
    "src/audio/soundIds.ts",
    "src/audio/ambience.ts",
    "src/game/core/credits.ts",
  ]) {
    const lines: string[] = [];
    const pick = selectTests([file], audioMap, none, false, {
      smoke: true,
      log: (l) => lines.push(l),
    });
    if (pick.kind !== "some") assert.fail(`expected some, got ${pick.kind}`);
    assert.equal(pick.titles.length, 10);
    assert.ok(pick.titles.includes("audio test 19"));
    assert.ok(pick.titles.includes("audio test 15"));
    assert.ok(lines.some((l) => l.includes("audio smoke set of 10 tests")));

    assert.equal(selectTests([file], audioMap, none, false).kind, "all");
  }
});

test("unmapped audio assets run the audio smoke set when smoke is on", () => {
  const audioMap: TestMapEntry[] = [
    ...Array.from({ length: 12 }, (_, i) => ({
      title: `audio test ${String(i).padStart(2, "0")}`,
      files: [
        "src/client/App.tsx",
        "src/audio/soundIds.ts",
        ...(i >= 10
          ? ["public/audio/city-day.ogg", "src/audio/engine.ts"]
          : []),
      ],
    })),
    ...Array.from({ length: 6 }, (_, i) => ({
      title: `unrelated test ${i}`,
      files: ["src/client/App.tsx", "src/game/zoo.ts"],
    })),
  ];
  const lines: string[] = [];
  const pick = selectTests(
    ["public/audio/new-clip.ogg"],
    audioMap,
    none,
    false,
    { smoke: true, log: (l) => lines.push(l) },
  );
  if (pick.kind !== "some") assert.fail(`expected some, got ${pick.kind}`);
  assert.equal(pick.titles.length, 10);
  assert.ok(pick.titles.includes("audio test 10"));
  assert.ok(pick.titles.includes("audio test 11"));
  assert.ok(!pick.titles.includes("unrelated test 0"));
  assert.deepEqual(lines, [
    "public/audio/new-clip.ogg: not in the map; audio smoke set of 10 tests",
  ]);

  assert.equal(
    selectTests(["public/audio/new-clip.ogg"], audioMap, none, false).kind,
    "all",
  );
  assert.equal(
    selectTests(["public/audio/new-clip.ogg"], MAP, none, false, {
      smoke: true,
    }).kind,
    "all",
  );
});

test("moduleFiles lists non-test sources and skips tests, node_modules and missing dirs", () => {
  const root = mkdtempSync(join(tmpdir(), "mods-"));
  try {
    mkdirSync(join(root, "src/node_modules"), { recursive: true });
    writeFileSync(join(root, "src/a.ts"), "");
    writeFileSync(join(root, "src/b.tsx"), "");
    writeFileSync(join(root, "src/a.test.ts"), "");
    writeFileSync(join(root, "src/readme.md"), "");
    writeFileSync(join(root, "src/node_modules/dep.ts"), "");
    assert.deepEqual(
      moduleFiles([join(root, "src"), join(root, "missing")]).sort(),
      [join(root, "src/a.ts"), join(root, "src/b.tsx")],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("toolchainMovedSince reads real manifests: unknown revision moved, unchanged HEAD not", () => {
  const dep = ["package.json"];
  assert.equal(toolchainMovedSince(dep, "no-such-rev-0000"), true);
  assert.equal(toolchainMovedSince(dep, "HEAD"), false);
});
