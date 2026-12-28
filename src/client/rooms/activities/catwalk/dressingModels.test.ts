// Every model the Catwalk dressing loads is a file under public/models/catwalk,
// and every shipped file is credited: a missing or misnamed GLB would fail to
// load in the room, and a stray one would be an uncredited asset.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../../../../../", import.meta.url);
const source = readFileSync(new URL("Dressing.tsx", import.meta.url), "utf8");
// `model="x"` props and `useFitted("x", …)` / `useFittedParts("x", …)` calls
const used = new Set(
  [
    ...source.matchAll(/(?:model=|useFitted(?:Parts)?\(\s*)"([a-z0-9-]+)"/g),
  ].map((m) => m[1]),
);

test("the dressing's models all exist in public/models/catwalk", () => {
  assert.ok(used.size >= 10, `found ${used.size} models in the source`);
  for (const name of used)
    assert.ok(
      existsSync(new URL(`public/models/catwalk/${name}.glb`, root)),
      `${name}.glb is missing`,
    );
});

test("no model in public/models/catwalk goes unused", () => {
  const files = readdirSync(new URL("public/models/catwalk/", root))
    .filter((f) => f.endsWith(".glb"))
    .map((f) => f.slice(0, -4));
  for (const f of files) assert.ok(used.has(f), `${f}.glb is not used`);
});
