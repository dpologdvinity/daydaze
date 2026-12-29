// Downloads CC0 PBR texture sets into public/textures/<id>/ as 512px WebP
// (diff, nor, rough), the layout `groundMaps` and `surfaceMaps` load.
// Sources: Poly Haven (api.polyhaven.com) and ambientCG (ambientcg.com/api).
// Both publish under CC0. Existing sets are skipped; delete a folder to
// refetch it. Downloads land in art/textures/.cache/ (git-ignored).
//   node --experimental-strip-types scripts/assets/fetch-textures.ts [id...]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

// TEXTURE_SIZE=1024 for the real-city facade and road sets, 512 otherwise
const SIZE = Number(process.env.TEXTURE_SIZE ?? 512);
const ROOT = join(import.meta.dirname, "../..");
const CACHE = join(ROOT, "art", "textures", ".cache");
const OUT = join(ROOT, "public", "textures");

/** Where a set is downloaded from. */
type Source = "polyhaven" | "ambientcg";
/** Each set: its id here, where it comes from, and the source's own id. */
const SETS: readonly (readonly [string, Source, string?])[] = [
  // floors
  ["marble_01", "polyhaven"],
  ["marble_tiles", "polyhaven"],
  ["marble_mosaic_tiles", "polyhaven"],
  ["terrazzo_tiles", "polyhaven"],
  ["wood_floor", "polyhaven"],
  ["wood_floor_deck", "polyhaven"],
  ["oak_wood_planks", "polyhaven"],
  ["laminate_floor_02", "polyhaven"],
  ["floor_tiles_06", "polyhaven"],
  ["long_white_tiles", "polyhaven"],
  ["square_tiles", "polyhaven"],
  ["rubber_tiles", "polyhaven"],
  ["granite_tile", "polyhaven"],
  ["slate_floor", "polyhaven"],
  ["garage_floor", "polyhaven"],
  ["anti_skid_tiles", "polyhaven"],
  ["carpet", "ambientcg", "Carpet015"],
  ["carpet_red", "ambientcg", "Carpet006"],
  // walls
  ["velour_velvet", "polyhaven"],
  ["quatrefoil_jacquard_fabric", "polyhaven"],
  ["fabric_pattern_05", "polyhaven"],
  ["painted_plaster_wall", "polyhaven"],
  ["white_plaster_02", "polyhaven"],
  ["beige_wall_001", "polyhaven"],
  ["wood_plank_wall", "polyhaven"],
  ["concrete_wall_008", "polyhaven"],
  ["rounded_square_tiled_wall", "polyhaven"],
  ["square_tiled_wall", "polyhaven"],
  ["brick_wall_02", "polyhaven"],
  ["stone_tile_wall", "polyhaven"],
  ["bamboo_wall", "polyhaven"],
  ["wallpaper", "ambientcg", "Wallpaper001A"],
  // surfaces and furniture
  ["leather_white", "polyhaven"],
  ["fabric_leather_02", "polyhaven"],
  ["denim_fabric", "polyhaven"],
  ["metal_plate", "polyhaven"],
  ["rusty_metal", "polyhaven"],
  ["corrugated_iron", "polyhaven"],
  ["painted_metal_shutter", "polyhaven"],
  ["gold", "ambientcg", "Metal034"],
  ["chrome", "ambientcg", "Metal049A"],
  ["wood_veneer", "ambientcg", "Wood049"],
  ["plastic", "ambientcg", "Plastic010"],
  // outdoors
  ["leafy_grass", "polyhaven"],
  ["sparse_grass", "polyhaven"],
  ["coast_sand_01", "polyhaven"],
  ["park_sand", "polyhaven"],
  ["rock_face", "polyhaven"],
  ["cobblestone_floor_04", "polyhaven"],
  ["patterned_paving", "polyhaven"],
  ["clay_roof_tiles", "polyhaven"],
  ["palm_bark", "polyhaven"],
  ["red_sandstone_pavement", "polyhaven"],
  // sidewalks
  ["concrete_pavement", "polyhaven"],
  // rooftops: tar paper and tarred gravel
  ["bitumen", "polyhaven"],
  // real-city facades (src/client/city/buildings/realFacade.ts), fetched at 1024
  ["red_brick_03", "polyhaven"],
  ["brown_brick_02", "polyhaven"],
  ["yellow_brick", "polyhaven"],
  ["painted_brick", "polyhaven"],
  ["white_bricks", "polyhaven"],
  ["dark_brick_wall", "polyhaven"],
  ["brick_wall_005", "polyhaven"],
  ["worn_brick_wall", "polyhaven"],
  ["factory_brick", "polyhaven"],
  ["large_sandstone_blocks", "polyhaven"],
  ["sandstone_blocks_05", "polyhaven"],
  ["white_sandstone_blocks_02", "polyhaven"],
  ["white_stucco", "polyhaven"],
  ["yellow_plaster", "polyhaven"],
  ["grey_plaster_02", "polyhaven"],
  ["blue_plaster_wall", "polyhaven"],
  ["concrete_panels", "polyhaven"],
  ["precast_concrete_wall", "polyhaven"],
  ["weathered_plank_siding", "polyhaven"],
  ["white_planks_clean", "polyhaven"],
  ["grey_roof_01", "polyhaven"],
  ["roof_slates_02", "polyhaven"],
  // real-city roads and sidewalks
  ["road_damaged", "polyhaven"],
  ["clean_asphalt", "polyhaven"],
  ["asphalt_04", "polyhaven"],
  ["cracked_concrete", "polyhaven"],
  ["concrete_pavement_02", "polyhaven"],
  ["pavement_05", "polyhaven"],
  ["tarred_gravel", "polyhaven"],
  // real-city food interiors: quarry and white tile floors,
  // terrazzo, subway tile, wicker and a light wood-look floor
  ["brown_floor_tiles", "polyhaven"],
  ["tiles_white_clean", "ambientcg", "Tiles133A"],
  ["subway_tiles", "ambientcg", "Tiles036"],
  ["terrazzo_light", "ambientcg", "Terrazzo002"],
  ["wicker_weave", "ambientcg", "Wicker010A"],
  ["wood_light_floor", "ambientcg", "Wood096"],
  // real-city food interiors, second wave: hexagon tile floors (white and
  // black, the bistro's and the patisserie's), mahogany bar wood and a white
  // veined marble for the patisserie's case and tables
  ["hex_tile_white", "ambientcg", "Tiles071"],
  ["hex_tile_black", "ambientcg", "Tiles072"],
  ["dark_wood", "polyhaven"],
  ["marble_white", "ambientcg", "Marble014"],
  // real-city park: a mown, mottled green lawn (ambientCG Grass004)
  ["lawn_grass", "ambientcg", "Grass004"],
  // real-city outdoor rooms: forest floor and trail dirt, a gravel farm yard,
  // garden mulch and plaza granite
  ["forest_ground_04", "polyhaven"],
  ["stony_dirt_path", "polyhaven"],
  ["gravel_ground_01", "polyhaven"],
  ["wood_chips", "polyhaven"],
  ["granite_tile_03", "polyhaven"],
  // real-city water rooms: damp beach sand at the waterline and reef sand
  ["damp_sand", "polyhaven"],
  ["coast_sand_02", "polyhaven"],
];

/** Downloads `url` to `to` unless the file is already cached; throws on a non-OK response. */
async function download(url: string, to: string) {
  if (existsSync(to)) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
}

/** The three source images for a set, downloaded into the cache. */
async function fetchSet(id: string, from: Source, srcId = id) {
  const dir = join(CACHE, id);
  mkdirSync(dir, { recursive: true });
  const files = {
    diff: join(dir, "diff.jpg"),
    nor: join(dir, "nor.jpg"),
    rough: join(dir, "rough.jpg"),
  };
  if (from === "polyhaven") {
    const res = await fetch(`https://api.polyhaven.com/files/${srcId}`);
    if (!res.ok) throw new Error(`${res.status} polyhaven ${srcId}`);
    const j: unknown = await res.json();
    const url = (map: string): string => {
      // walk j[map]["1k"].jpg.url without trusting any level to exist
      const u = [map, "1k", "jpg", "url"].reduce<unknown>(
        (node, key) =>
          typeof node === "object" && node !== null
            ? Object.entries(node).find(([k]) => k === key)?.[1]
            : undefined,
        j,
      );
      if (typeof u !== "string") throw new Error(`${srcId}: no 1k ${map}`);
      return u;
    };
    // a set with color variants has no Diffuse, only col_01, col_02...
    const hasDiffuse = typeof j === "object" && j !== null && "Diffuse" in j;
    await download(url(hasDiffuse ? "Diffuse" : "col_01"), files.diff);
    await download(url("nor_gl"), files.nor);
    await download(url("Rough"), files.rough);
  } else {
    const zip = join(dir, "set.zip");
    await download(`https://ambientcg.com/get?file=${srcId}_1K-JPG.zip`, zip);
    execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
    const pick = (suffix: string) => join(dir, `${srcId}_1K-JPG_${suffix}.jpg`);
    for (const [key, suffix] of [
      ["diff", "Color"],
      ["nor", "NormalGL"],
      ["rough", "Roughness"],
    ] as const) {
      const from = pick(suffix);
      if (!existsSync(from)) throw new Error(`${srcId}: no ${suffix}`);
      writeFileSync(files[key], readFileSync(from));
    }
  }
  return files;
}

// Main loop: optional set ids on the command line pick a subset. Each set is
// resized to SIZE px and written as diff/nor/rough .webp; a failure logs and
// moves on to the next set.
const wanted = process.argv.slice(2);
const sets = SETS.filter(([id]) => !wanted.length || wanted.includes(id));
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [id, from, srcId] of sets) {
  const out = join(OUT, id);
  if (existsSync(join(out, "rough.webp"))) continue;
  try {
    const files = await fetchSet(id, from, srcId);
    mkdirSync(out, { recursive: true });
    for (const [key, file] of Object.entries(files)) {
      const src = `data:image/jpeg;base64,${readFileSync(file).toString("base64")}`;
      const webp = await page.evaluate(
        async ({ src, size }) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          const c = document.createElement("canvas");
          c.width = c.height = size;
          c.getContext("2d")?.drawImage(img, 0, 0, size, size);
          return c.toDataURL("image/webp", 0.85);
        },
        { src, size: SIZE },
      );
      writeFileSync(
        join(out, `${key}.webp`),
        Buffer.from(webp.split(",")[1] ?? "", "base64"),
      );
    }
    console.log("ok", id);
  } catch (e) {
    console.log("FAILED", id, e instanceof Error ? e.message : e);
  }
}
await browser.close();
