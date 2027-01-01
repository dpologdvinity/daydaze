// Downloads the Poly Haven (CC0) furniture and fixtures the third-wave food
// rooms use (Kamayan Hall, Espresso Lab, Skate-Up Diner, Lune) and optimizes each to
// a single meshopt + WebP glb in public/models/food/<id>.glb.
//   node art/food/fetch_wave3_models.mjs [id...]
// Sources are recorded in docs/assets.md and src/game/core/credits.ts. Raw
// downloads go to art/food/.cache (git-ignored). Needs network and npx.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const CACHE = join(import.meta.dirname, ".cache");
const OUT = join(ROOT, "public", "models", "food");

/** id -> simplify ratio (triangle share kept) so each lands near its budget. */
const MODELS = {
  vintage_electric_kettle: 0.12,
  metal_stool_03: 0.1,
  hanging_industrial_lamp: 0.1,
  wooden_cutting_board: 0.5,
  brass_pan_01: 0.6,
  wooden_bowl_01: 0.2,
  bananas: 0.08,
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
      "--texture-size", "512", "--simplify-ratio", String(ratio),
      "--simplify-error", "0.02",
    ],
    { stdio: "inherit" },
  );
}
