// Builds the doll's iris-pattern textures from MakeHuman eye materials.
//
// Run on demand (not part of the build; `sharp` is already installed):
//   node scripts/assets/mh-irises.mjs <system-assets-dir> <eye-materials01-dir> \
//        <eye-materials03-dir> [--out public/models/doll/textures/iris] [--sheet sheet.png]
// where each dir is a fresh extraction of makehuman_system_assets_cc0.zip,
// system_eye_materials01_cc0.zip and system_eye_materials03_cc-by.zip. The
// sources are untrusted data: this script only reads PNGs and JSON from them.
//
// Every MakeHuman eye texture is one 1024 px sheet holding two whole
// eyeballs. For each source this finds the iris of the lower-left eyeball (the
// non-sclera disc), then resamples it into the doll's eyeball layout: a 512 px
// square, sclera #f4ece8 everywhere, the iris centered with radius IRIS_R
// (0.27 of the square, as `paintIris` in src/client/avatar/human/faceCanvas.ts
// paints it). The source's own pupil, fibers and limbal ring are kept, so the
// eye shader's pupil, size and limbal-ring controls act on it as on the painted
// iris. Output: <out>/<id>.webp, plus the catalog rows for
// src/game/avatar/irisPatterns.ts, docs/assets.md and credits.ts on stdout.
import { readFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import sharp from "sharp";

// Constants: S is the output square in px; IRIS_R the iris radius as a fraction of it;
// SCLERA the RGB the whole sheet outside the iris is filled with.
const S = 512; // output size, px
const IRIS_R = 0.27; // keep equal to faceCanvas.ts
const SCLERA = [0xf4, 0xec, 0xe8];
/** Where the lower-left eyeball's iris sits on every MakeHuman eye sheet. */
const GUESS = [0.29, 0.71];

/** Hand-written labels; the id is the .mhmat's name. */
const LABELS = {
  brown: "Brown",
  brownlight: "Light brown",
  bluegreen: "Blue-green",
  blue: "Blue",
  deepblue: "Deep blue",
  green: "Green",
  grey: "Grey",
  ice: "Ice",
  lightblue: "Light blue",
  bobby_03_diffuse_amber_eyes: "Amber",
  bobby_03_diffuse_blue_eyes: "Clear blue",
  bobby_03_diffuse_grey_eyes: "Steel grey",
  bobby_03_diffuse_hazel_eyes: "Hazel",
  bobby_03_diffuse_sea_breeze_eyes: "Sea breeze",
  mindfront_brown_eye_02: "Dark brown",
  nyloseth_sapphire_blue_eyes: "Sapphire",
  wojackowl_blue_eyes_toon: "Toon blue",
  wojackowl_brown_eyes_toon: "Toon brown",
  wojackowl_green_eyes_toon: "Toon green",
  spamrakuen_sr_anime_eyes_navy: "Anime navy",
  "spamrakuen_sr_anime_maid-san_blue_eyes": "Anime blue",
  "spamrakuen_sr_anime_maid-san_red_eyes": "Anime red",
  callharvey3d_harvey_eye1: "Soft hazel",
  callharvey3d_harvey_eye2: "Soft blue",
  culturalibre_snake_eyes: "Snake",
  culturalibre_target_eyes: "Target",
  elvs_anime_eye_1: "Cartoon anime",
  "elvs_bads_hippy-cat_eye": "Hippy cat",
  elvs_bionic_eye_red: "Bionic red",
  elvs_blurple_eye: "Blurple",
  elvs_catyellow_rainbow_eye: "Cat yellow rainbow",
  elvs_devilian_eye1: "Devilian",
  elvs_earth_moon_eyes: "Earth and moon",
  elvs_fruitcake_eyes: "Fruitcake",
  elvs_fushia_rainbow_eye: "Fuchsia rainbow",
  elvs_midnight_rainbow_eyes: "Midnight rainbow",
  elvs_rainbow_hueshift_eyes: "Rainbow",
  elvs_santa_helpers_eyes: "Holiday",
  elvs_saphire_rainbow_eyes: "Sapphire rainbow",
  elvs_sunspot_eyes: "Sunspot",
  elvs_zfashion_eye1: "Z fashion",
  mtknife_violet_eyes: "Violet",
};

// CLI: three positional directories, then optional flags (--out, --sheet) read by `opt`.
const [sysDir, dir01, dir03, ...rest] = process.argv.slice(2);
/** Value following a flag in the remaining args, or `fallback`. */
const opt = (name, fallback) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : fallback;
};
const outDir = opt("--out", "public/models/doll/textures/iris");
const sheetPath = opt("--sheet", "");
if (!sysDir || !dir01 || !dir03) {
  console.error(
    "usage: mh-irises.mjs <system> <materials01> <materials03> [--out dir] [--sheet png]",
  );
  process.exit(2);
}

/** The pack's JSON metadata (author, license, source URL) by material name. */
const pack = (dir, file) =>
  JSON.parse(readFileSync(join(dir, "packs", file), "utf8"));
const meta01 = pack(dir01, "system_eye_materials01.json");
const meta03 = pack(dir03, "system_eye_materials03.json");

/** Every source: material name, the PNG named by the .mhmat, and its credit. */
const sources = [];
for (const name of [
  "brown",
  "brownlight",
  "bluegreen",
  "blue",
  "deepblue",
  "green",
  "grey",
  "ice",
  "lightblue",
]) {
  const file = join(sysDir, "eyes/materials", `${name}.mhmat`);
  sources.push({
    name,
    png: join(dirname(file), diffuseOf(file)),
    author: "MakeHuman Community (system assets)",
    license: "CC0",
    source: "http://www.makehumancommunity.org",
  });
}
for (const [dir, meta] of [
  [dir01, meta01],
  [dir03, meta03],
]) {
  for (const [name, m] of Object.entries(meta)) {
    const file = join(dir, "eyes/materials", name, `${name}.mhmat`);
    sources.push({
      name,
      png: join(dirname(file), diffuseOf(file)),
      author: m.author,
      license: m.license,
      source: m.source,
    });
  }
}

/** The `diffuseTexture` file an .mhmat names. */
function diffuseOf(mhmat) {
  const line = readFileSync(mhmat, "utf8")
    .split("\n")
    .find((l) => l.startsWith("diffuseTexture "));
  if (!line) throw new Error(`no diffuseTexture in ${mhmat}`);
  return line.slice("diffuseTexture ".length).trim();
}

/** RGB(A-flattened) pixels of a source as {w, data}. */
async function load(png) {
  const { data, info } = await sharp(png)
    .flatten({ background: { r: SCLERA[0], g: SCLERA[1], b: SCLERA[2] } })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, ch: info.channels, data };
}

/** Finds the iris center and radius (px) near GUESS: pixels unlike the local
 * sclera (median of a ring around the iris) form the disc; the center is its
 * centroid, the radius the median outermost distance over 72 rays. */
function findIris({ w, data, ch }) {
  const px = (x, y) => {
    const i = (Math.round(y) * w + Math.round(x)) * ch;
    return [data[i], data[i + 1], data[i + 2]];
  };
  let cx = GUESS[0] * w;
  let cy = GUESS[1] * w;
  const ring = [];
  for (let a = 0; a < 360; a += 5)
    for (const r of [0.17, 0.185, 0.2]) {
      const rad = (a * Math.PI) / 180;
      ring.push(px(cx + Math.cos(rad) * r * w, cy + Math.sin(rad) * r * w));
    }
  const med = (k) =>
    ring.map((p) => p[k]).sort((p, q) => p - q)[ring.length >> 1];
  const bg = [med(0), med(1), med(2)];
  const isIris = (x, y) => {
    const p = px(x, y);
    return Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) > 55;
  };
  for (let pass = 0; pass < 4; pass++) {
    let sx = 0,
      sy = 0,
      n = 0;
    const lim = 0.15 * w;
    for (let y = cy - lim; y <= cy + lim; y += 2)
      for (let x = cx - lim; x <= cx + lim; x += 2)
        if (Math.hypot(x - cx, y - cy) < lim && isIris(x, y)) {
          sx += x;
          sy += y;
          n++;
        }
    if (n) {
      cx = sx / n;
      cy = sy / n;
    }
  }
  const radii = [];
  for (let a = 0; a < 360; a += 5) {
    const rad = (a * Math.PI) / 180;
    for (let r = 0.16 * w; r > 0.03 * w; r -= 1)
      if (isIris(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r)) {
        radii.push(r);
        break;
      }
  }
  radii.sort((p, q) => p - q);
  return { cx, cy, r: radii[radii.length >> 1] ?? 0.115 * w, bg };
}

// Main: resample every source iris into the doll layout, write <id>.webp, optionally a
// contact sheet (8 columns of 160 px), and print the catalog rows as JSON on stdout.
mkdirSync(outDir, { recursive: true });
const rows = [];
const tiles = [];
for (const s of sources) {
  const img = await load(s.png);
  const { cx, cy, r } = findIris(img);
  // output pixel -> source pixel: the iris radius r maps to IRIS_R * S
  const k = r / (IRIS_R * S);
  const out = Buffer.alloc(S * S * 3);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x + 0.5 - S / 2;
      const dy = y + 0.5 - S / 2;
      const d = Math.hypot(dx, dy);
      // 1.5 px feather: the source's dark limbal ring meets the sclera softly
      const t = Math.max(0, Math.min(1, (IRIS_R * S - d) / 1.5));
      let c = SCLERA;
      if (t > 0) {
        // bilinear sample
        const sx = cx + dx * k - 0.5;
        const sy = cy + dy * k - 0.5;
        const x0 = Math.floor(sx),
          y0 = Math.floor(sy);
        const fx = sx - x0,
          fy = sy - y0;
        c = [0, 1, 2].map((q) => {
          const v = (xx, yy) => img.data[(yy * img.w + xx) * img.ch + q];
          const top = v(x0, y0) * (1 - fx) + v(x0 + 1, y0) * fx;
          const bot = v(x0, y0 + 1) * (1 - fx) + v(x0 + 1, y0 + 1) * fx;
          return (top * (1 - fy) + bot * fy) * t + SCLERA[q] * (1 - t);
        });
      }
      out.set(c.map(Math.round), (y * S + x) * 3);
    }
  // ids are lowercase words joined by hyphens, one per MakeHuman material
  const id = s.name.toLowerCase().replace(/_/g, "-");
  const label = LABELS[s.name];
  if (!label) throw new Error(`no label for ${s.name}`);
  const png = sharp(out, { raw: { width: S, height: S, channels: 3 } });
  await png
    .clone()
    .webp({ quality: 88 })
    .toFile(join(outDir, `${id}.webp`));
  tiles.push({ input: await png.clone().resize(160, 160).png().toBuffer() });
  rows.push({
    id,
    label,
    ...s,
    found: [Math.round(cx), Math.round(cy), Math.round(r)],
  });
  console.error(
    `${id}: center ${Math.round(cx)},${Math.round(cy)} r ${Math.round(r)}`,
  );
}
if (sheetPath) {
  const cols = 8;
  await sharp({
    create: {
      width: cols * 160,
      height: Math.ceil(tiles.length / cols) * 160,
      channels: 3,
      background: "#808080",
    },
  })
    .composite(
      tiles.map((t, i) => ({
        ...t,
        left: (i % cols) * 160,
        top: Math.floor(i / cols) * 160,
      })),
    )
    .png()
    .toFile(sheetPath);
}
console.log(
  JSON.stringify(
    rows.map(({ id, label, name, author, license, source }) => ({
      id,
      label,
      name,
      author,
      license,
      source,
    })),
    null,
    2,
  ),
);
