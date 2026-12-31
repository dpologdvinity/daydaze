// Guards the Blender/asset generators in art/ against writing to a directory
// that a refactor moved or removed: every `src/...` TypeScript path literal in
// art/**/*.py must sit in a directory that exists, with its file tracked, so a
// generator cannot silently create stray output the game never imports (#2089).
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "..");

/** Every .py file under `dir`, skipping virtual environments. */
function pyFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (name === ".venv" || name === "node_modules") return [];
    return statSync(full).isDirectory()
      ? pyFiles(full)
      : full.endsWith(".py")
        ? [full]
        : [];
  });
}

test("art scripts only write src/ TypeScript to directories that exist", () => {
  const stale: string[] = [];
  for (const file of pyFiles(join(ROOT, "art"))) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(/["'](src\/[\w./-]+\.ts)["']/g)) {
      if (!existsSync(join(ROOT, dirname(m[1]))))
        stale.push(`${file}: ${m[1]}`);
      // generated files are committed, so the target itself must exist too
      else if (m[1].endsWith(".generated.ts") && !existsSync(join(ROOT, m[1])))
        stale.push(`${file}: ${m[1]}`);
    }
  }
  assert.deepEqual(stale, []);
});
