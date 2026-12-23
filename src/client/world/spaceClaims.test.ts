// Every room minigame panel that listens for Space must claim and release Space
// ownership so pressing Space drives the minigame instead of jumping.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

function walkTsx(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkTsx(full));
    else if (name.endsWith(".ts") || name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

test("every room Space handler claims and releases Space ownership", () => {
  const files = walkTsx("src/client/rooms");
  const handlers: string[] = [];
  for (const file of files) {
    const src = readFileSync(file, "utf8");
    if (!/e\.code\s*[!=]==\s*["']Space["']/.test(src)) continue;
    handlers.push(file);
    assert.match(
      src,
      /claimSpace\(\)/,
      `${file} handles Space without calling claimSpace()`,
    );
    assert.match(
      src,
      /return\s*\(\)\s*=>\s*\{[\s\S]*releaseSpace\(\)/,
      `${file} claims Space without releasing it in cleanup`,
    );
  }
  assert.ok(
    handlers.length >= 5,
    `expected >= 5 Space handlers, found ${handlers.length}`,
  );
});
