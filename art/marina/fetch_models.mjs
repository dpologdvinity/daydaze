// Downloads the Poly Haven (CC0) dock and shore props the water rooms use
// (Marina, Open Water, Reef Dive, Mermaid Cove) and optimizes each to a single
// meshopt + WebP glb in public/models/water/<id>.glb.
//   node art/marina/fetch_models.mjs [id...]
// Sources are recorded in docs/assets.md and src/game/core/credits.ts. Raw
// downloads go to art/marina/.cache (git-ignored). Needs network and npx.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const CACHE = join(import.meta.dirname, ".cache");
const OUT = join(ROOT, "public", "models", "water");

/** id -> simplify ratio (triangle share kept) so each lands near its budget. */
const MODELS = {
  ocean_buoy: 0.15,
  lateral_sea_marker: 0.3,
  old_tyre: 0.15,
  wooden_crate_01: 0.3,
  coast_rocks_05: 0.006,
  lambis_shell: 0.08,
  treasure_chest: 0.04,
  rock_moss_set_01: 0.08,
};

mkdirSync(OUT, { recursive: true });
const wanted = process.argv.slice(2);
for (const [id, ratio] of Object.entries(MODELS)) {
  if (wanted.length && !wanted.includes(id)) continue;
  const out = join(OUT, `${id}.glb`);
  if (existsSync(out)) continue;
  const files = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const gltf = files.gltf["1k"].gltf;
  const dir = join(CACHE, id);
  const fetchTo = async (url, rel) => {
    const to = join(dir, rel);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, Buffer.from(await (await fetch(url)).arrayBuffer()));
  };
  await fetchTo(gltf.url, `${id}.gltf`);
  for (const [rel, f] of Object.entries(gltf.include)) await fetchTo(f.url, rel);
  execFileSync(
    "npx",
    [
      "-y", "@gltf-transform/cli@4.5.1", "optimize",
      join(dir, `${id}.gltf`), out,
      "--compress", "meshopt", "--texture-compress", "webp",
      "--texture-size", "1024", "--simplify-ratio", String(ratio),
      "--simplify-error", "0.02",
    ],
    { stdio: "inherit" },
  );
}
