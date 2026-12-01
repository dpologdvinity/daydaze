// Tests for picking which browser tests a pull request runs from the files it
// changed and the test map recorded on main (scripts/select-tests.ts).
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  grepFor,
  isDependencyOnly,
  selectTests,
  specImportClosure,
  toolchainChanged,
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
    "tests/client.spec.ts",
    "tests/test-map.ts",
    "tests/fixtures/data.json",
    "playwright.config.ts",
    "playwright.online.config.ts",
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
    "tests/client.spec.ts": `import { a } from "../src/game/a.ts";\nimport { x } from "@playwright/test";\nimport { d } from "./dock.ts";`,
    "tests/dock.ts": `export const d = 1;`,
    "src/game/a.ts": `import { b } from "./b.ts";\nexport { c } from "./sub/c.ts";`,
    "src/game/b.ts": `export const b = 1;`,
    "src/game/sub/c.ts": `export const c = 1;`,
  };
  const read = (p: string) => files[p];
  assert.deepEqual(
    [...specImportClosure(["tests/client.spec.ts"], read)].sort(),
    [
      "src/game/a.ts",
      "src/game/b.ts",
      "src/game/sub/c.ts",
      "tests/client.spec.ts",
      "tests/dock.ts",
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
