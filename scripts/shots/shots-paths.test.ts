// Tests for the path rule that decides when main's screenshot gallery is stale.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FRAME_PATHS, canChangeFrame } from "./shots-paths.ts";

test("game files can change a frame; docs, server, tests and CI cannot", () => {
  assert.equal(
    canChangeFrame(["src/client/rooms/outdoors/plaza/Plaza.tsx"]),
    true,
  );
  assert.equal(canChangeFrame(["public/models/car.glb"]), true);
  assert.equal(canChangeFrame(["index.html"]), true);
  assert.equal(canChangeFrame(["docs/a.md", "package-lock.json"]), true);
  assert.equal(
    canChangeFrame(["README.md", "server/src/x.ts", "tests/a.ts"]),
    false,
  );
  assert.equal(
    canChangeFrame([".github/workflows/ci.yml", "scripts/x.ts"]),
    false,
  );
  assert.equal(
    canChangeFrame(["srcx/a.ts", "publicity.txt", "docs/src/a.md"]),
    false,
  );
  assert.equal(canChangeFrame([]), false);
  assert.equal(canChangeFrame(["", "  "]), false);
});

test("the paths equal the push trigger of screenshots.yml", () => {
  const yml = readFileSync(
    new URL("../../.github/workflows/screenshots.yml", import.meta.url),
    "utf8",
  );
  const push = /^ {2}push:\n(?:.*\n)*?^ {4}paths:\n((?: {6}- .*\n)+)/m.exec(
    yml,
  );
  assert.ok(push?.[1], "push paths not found");
  const paths = [...push[1].matchAll(/- "?([^"\n]+)"?/g)].map((m) => m[1]);
  assert.deepEqual(paths, [...FRAME_PATHS]);
});

test("the command line prints true or false", () => {
  const run = (input: string): string =>
    execFileSync(
      process.execPath,
      [
        "--experimental-strip-types",
        new URL("./shots-paths.ts", import.meta.url).pathname,
      ],
      { input, encoding: "utf8" },
    ).trim();
  assert.equal(run("docs/a.md\nsrc/a.ts\n"), "true");
  assert.equal(run("docs/a.md\n"), "false");
});
