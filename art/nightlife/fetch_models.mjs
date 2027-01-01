// Downloads the Poly Haven (CC0) furniture and fixtures the four nightlife
// rooms use (Velvet Room, Violet Hour, Pulse, La Noche) and optimizes each to
// a single meshopt + WebP glb in public/models/nightlife/<id>.glb.
//   node art/nightlife/fetch_models.mjs [id...]
// Sources are recorded in docs/assets.md and src/game/core/credits.ts. Raw
// downloads go to art/nightlife/.cache (git-ignored). Needs network and npx.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const CACHE = join(import.meta.dirname, ".cache");
const OUT = join(ROOT, "public", "models", "nightlife");

/** id -> simplify ratio (triangle share kept) so each lands near its budget. */
const MODELS = {
  Chandelier_01: 0.12,
  Chandelier_02: 0.15,
  Chandelier_03: 0.1,
  ArmChair_01: 0.5,
  ClassicConsole_01: 0.5,
  brass_vase_02: 0.25,
  ornate_mirror_01: 0.15,
  caged_hanging_light: 0.1,
  throw_pillows_01: 0.4,
  // wave 2: Back Room, Cellar 214, tiki bar, jazz club
  vintage_telephone_wall_clock: 0.1,
  wine_barrel_01: 0.2,
  CheeseBox_01: 1,
  wooden_lantern_01: 0.2,
  round_wooden_table_01: 0.25,
  brass_goblets: 0.12,
  dining_chair_02: 0.1,
  // wave 4: Skylark, Marquise Rooftop, warehouse, yacht
  outdoor_table_chair_set_01: 0.3,
  wooden_picnic_table: 0.25,
  planter_box_03: 0.1,
  industrial_pipe_lamp: 0.1,
  modular_chainlink_fence: 0.012,
  rollershutter_door: 1,
  portable_generator: 0.06,
  potted_plant_01: 0.02,
  // wave 5: apartment, studio, hospital, jail, haunted house
  wheelchair_01: 0.1,
  medical_box: 0.15,
  vintage_crutches_01: 0.15,
  fire_alarm: 0.3,
  clipboard: 0.3,
  metal_stool_01: 0.2,
  security_camera_01: 0.15,
  industrial_caged_sconce: 0.15,
  korean_public_payphone_01: 0.08,
  tool_cart: 0.1,
  GothicCabinet_01: 0.1,
  GothicCommode_01: 0.1,
  GothicBed_01: 0.08,
  gothic_statue: 0.05,
  dead_tree_trunk: 0.05,
  Lantern_01: 0.2,
  Rockingchair_01: 0.1,
  Sofa_01: 0.1,
  exterior_aircon_unit: 0.1,
  desk_lamp_arm_01: 0.2,
  mid_century_lounge_chair: 0.1,
  Ukulele_01: 0.15,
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
