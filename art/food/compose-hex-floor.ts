// Composes the black-and-white hexagon tile floor of Bistro Rue Vert
// (public/textures/hex_tile_bw) from two CC0 ambientCG sets that share one
// hexagon layout: Tiles071 (white, public/textures/hex_tile_white) and Tiles072
// (black, hex_tile_black). The white set is the field; staggered black
// rosettes (discs of about two hexagons) are cut in from the black set, on a
// lattice that wraps, so the tile repeats seamlessly. The normal and roughness
// maps are the white set's. Run after `node scripts/assets/fetch-textures.ts
// hex_tile_white hex_tile_black`: `node art/food/compose-hex-floor.ts`.

import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

// Two levels up: this script lives in art/food/, the textures in the repo root.
const ROOT = join(import.meta.dirname, "..", "..", "public", "textures");
const SIZE = 512;
/** Rosette lattice: rows `STEP` apart, odd rows shifted half a step. */
const STEP = 128;
const RADIUS = 21;

/** An SVG alpha mask: white discs on black, with wrap-around copies. */
function mask(): Buffer {
  const discs: string[] = [];
  for (let row = 0; row * STEP <= SIZE; row++) {
    const shift = row % 2 ? STEP / 2 : 0;
    for (let col = -1; col * STEP <= SIZE + STEP; col++) {
      const x = col * STEP + shift + STEP / 2;
      const y = row * STEP;
      discs.push(`<circle cx="${x}" cy="${y}" r="${RADIUS}" fill="#fff"/>`);
    }
  }
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">` +
      `<rect width="${SIZE}" height="${SIZE}" fill="#000"/>${discs.join("")}</svg>`,
  );
}

const out = join(ROOT, "hex_tile_bw");
mkdirSync(out, { recursive: true });
const alpha = await sharp(mask()).grayscale().raw().toBuffer();
const black = await sharp(join(ROOT, "hex_tile_black", "diff.webp"))
  .resize(SIZE, SIZE)
  .removeAlpha()
  .raw()
  .toBuffer();
// the black set with the mask as its alpha channel
const rgba = Buffer.alloc(SIZE * SIZE * 4);
for (let i = 0; i < SIZE * SIZE; i++) {
  rgba[i * 4] = black[i * 3] ?? 0;
  rgba[i * 4 + 1] = black[i * 3 + 1] ?? 0;
  rgba[i * 4 + 2] = black[i * 3 + 2] ?? 0;
  rgba[i * 4 + 3] = alpha[i] ?? 0;
}
const rosettes = await sharp(rgba, {
  raw: { width: SIZE, height: SIZE, channels: 4 },
})
  .png()
  .toBuffer();
await sharp(join(ROOT, "hex_tile_white", "diff.webp"))
  .resize(SIZE, SIZE)
  .composite([{ input: rosettes }])
  .webp({ quality: 85 })
  .toFile(join(out, "diff.webp"));
for (const f of ["nor.webp", "rough.webp"])
  copyFileSync(join(ROOT, "hex_tile_white", f), join(out, f));
console.log("ok hex_tile_bw");
