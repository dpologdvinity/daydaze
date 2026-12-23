// Runs the offline hair GLB variant regression tests in their own process.
import { execFileSync } from "node:child_process";
import { test } from "node:test";

test("offline hair texture variants preserve GLB data", () => {
  execFileSync(
    process.execPath,
    ["--test", "art/doll/hair-texture-variant.test.mjs"],
    {
      stdio: "pipe",
    },
  );
});
