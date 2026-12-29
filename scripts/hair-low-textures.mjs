// Writes a 1024 px texture twin (`hair-<id>[-m]-1k.glb`) of every near hair
// model in public/models/doll whose maps exceed 1024 px (#1176).
// optimize-doll.sh keeps near hair at its authored map size (bob 3600, slick-pony
// 4096), which is right for high and ultra but costs the low tier ~200 MB of
// GPU texture memory per bob. The client wears the twin on the low model
// detail (src/client/avatar/human/hairTexture.ts); geometry is untouched.
// Rerun after rebuilding the doll: node scripts/hair-low-textures.mjs
import { readFile, readdir, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { textureVariant } from "../art/doll/hair-texture-variant.mjs";

/** Doll model folder and the largest map side (px) the low-detail twin keeps. */
const DIR = new URL("../public/models/doll/", import.meta.url);
const LIMIT = 1024;

/** Largest embedded image side of a GLB (0 when it has none). */
async function largestMap(glb) {
  const json = JSON.parse(
    glb.subarray(20, 20 + glb.readUInt32LE(12)).toString(),
  );
  const bin = glb.subarray(28 + glb.readUInt32LE(12));
  let max = 0;
  for (const img of json.images ?? []) {
    const view = json.bufferViews[img.bufferView];
    const start = view.byteOffset ?? 0;
    const { width = 0, height = 0 } = await sharp(
      bin.subarray(start, start + view.byteLength),
    ).metadata();
    max = Math.max(max, width, height);
  }
  return max;
}

// Near hair models only: not the far (`-lo`) variants or the twins themselves.
const names = (await readdir(DIR)).filter(
  (f) => /^hair-[a-z0-9-]+\.glb$/.test(f) && !/-(lo|1k)\.glb$/.test(f),
);
for (const name of names) {
  const twin = new URL(name.replace(/\.glb$/, "-1k.glb"), DIR);
  const near = await readFile(new URL(name, DIR));
  if ((await largestMap(near)) <= LIMIT) {
    await rm(twin, { force: true }); // a rebuilt model that no longer needs one
    continue;
  }
  await writeFile(twin, await textureVariant(near, LIMIT, true));
  console.log(name.replace(/\.glb$/, ""));
}
