// Downloads the Poly Haven (CC0) furniture and fixtures the shops and sport rooms use
// (Petal & Stem, Dog-Ear Books, Vinyl Vault, Rewind Video, Thrift Temple,
// Skyline Supply, Swell Surf Co., Blowout Bar, Clay Day, Gallery 44, Ink & Needle, Museo ng Little Manila, the sport rooms) and optimizes each
// to a single meshopt + WebP glb in public/models/shops/<id>.glb.
//   node art/shops/fetch_models.mjs [id...]
// Sources are recorded in docs/assets.md and src/game/core/credits.ts. Raw
// downloads go to a temp folder. Needs network and npx.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const CACHE = join(tmpdir(), "daydaze-shops-cache");
const OUT = join(ROOT, "public", "models", "shops");

/** id -> simplify ratio (triangle share kept) so each lands near its budget. */
const MODELS = {
  wooden_bucket_01: 0.2,
  ceramic_vase_01: 0.2,
  wooden_stool_01: 0.5,
  CashRegister_01: 0.3,
  mid_century_lounge_chair: 0.25,
  boombox: 0.2,
  cassette_player: 0.3,
  vintage_radio_transceiver: 0.2,
  wooden_crate_02: 0.4,
  metal_stool_01: 0.5,
  Television_01: 0.3,
  wall_clock: 0.4,
  BarberShopChair_01: 0.12,
  marble_bust_01: 0.1,
  planter_pot_clay: 0.3,
  Sofa_01: 0.3,
  vintage_cabinet_01: 0.05,
  vintage_suitcase: 0.2,
  Rockingchair_01: 0.2,
  lifebuoy: 0.15,
  ocean_buoy: 0.15,
  lambis_shell: 0.15,
  sungka_board: 0.2,
  carved_wooden_plate: 0.5,
  brass_diya_lantern: 0.1,
  painted_wooden_bench: 1,
  plastic_crate_02: 0.25,
  wooden_crate_01: 0.25,
  garden_gnome: 0.05,
  rubber_duck_toy: 0.3,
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
