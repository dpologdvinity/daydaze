// Converts the CC0 ambientCG and archived 3DTextures sets behind the closet's fabrics into
// public/textures/fabrics/<id>.webp (a grey color map, so the garment's dye
// sets the hue), <id>_n.webp (its normal map), and newer <id>_rm.webp
// (packed roughness/metalness), 512 px for legacy sets and 1024 px for newer sets.
//   node --experimental-strip-types scripts/assets/fetch-fabrics.ts
// Sources and credits: docs/assets.md, src/game/core/credits.ts. The fabric ids
// are src/game/avatar/fabrics.ts's; the patterns it draws itself need no file.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

// Repo root, the git-ignored download cache, the output folder and the output size in pixels.
const ROOT = join(import.meta.dirname, "../..");
const CACHE = join(ROOT, "art", "textures", ".cache", "fabrics");
const OUT = join(ROOT, "public", "textures", "fabrics");
const SIZE = 512;
// The original 1K maps for the newer materials stay at their source resolution.
const SOURCE_SIZE = new Set(["satin", "fur", "wool", "mesh", "sequin"]);
const selection = process.argv.slice(2);

/** Fabric id here, and the ambientCG set it comes from. */
const SETS: readonly (readonly [string, string])[] = [
  ["denim", "Fabric077"],
  ["cotton", "Fabric039"],
  ["knit", "Fabric019"],
  ["tweed", "Fabric031"],
  ["terry", "Fabric020"],
  ["leather", "Leather011"],
  ["satin", "Fabric036"],
  ["fur", "Fabric084"],
  ["wool", "Fabric085"],
  ["mesh", "Fabric070"],
  ["sequin", "Fabric_Sequin_001"],
];

/** Read the individual sequin maps directly from the verified original
 * source archive. Fetch origin/original-assets first in a shallow clone. */
function sequinMap(
  name: "basecolor" | "normal" | "roughness" | "metallic",
): Buffer {
  return execFileSync(
    "git",
    [
      "show",
      `origin/original-assets:textures/3dtextures-sequin/Fabric_Sequin_001_${name}.jpg`,
    ],
    { cwd: ROOT, maxBuffer: 16 * 1024 * 1024 },
  );
}

// Per fabric: download and unzip its set once (cached), then write a
// greyscale color map `<id>.webp` and a normal map `<id>_n.webp`. The color map
// is greyscale so the garment's chosen tint shows through.
mkdirSync(CACHE, { recursive: true });
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [id, src] of SETS) {
  if (selection.length && !selection.includes(id)) continue;
  const dir = join(CACHE, src);
  // The CC0 sequin source ships individual maps instead of an ambientCG ZIP.
  const sequin = id === "sequin";
  if (!sequin && !existsSync(dir)) {
    const zip = join(CACHE, `${src}.zip`);
    const res = await fetch(`https://ambientcg.com/get?file=${src}_1K-JPG.zip`);
    if (!res.ok) throw new Error(`${res.status} ${src}`);
    // the body is untrusted: keep only a zip of a sane size (1K JPG sets
    // run a few MB), so a wrong or hostile answer never reaches unzip
    const body = Buffer.from(await res.arrayBuffer());
    if (
      body.length > 64e6 ||
      body.subarray(0, 4).toString("latin1") !== "PK\x03\x04"
    )
      throw new Error(`${src}: not a zip (${body.length} bytes)`);
    writeFileSync(zip, body);
    execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
  }
  for (const [suffix, name, grey] of [
    ["Color", `${id}.webp`, true],
    ["NormalGL", `${id}_n.webp`, false],
  ] as const) {
    const jpg = sequin
      ? sequinMap(grey ? "basecolor" : "normal")
      : readFileSync(join(dir, `${src}_1K-JPG_${suffix}.jpg`));
    const webp = await page.evaluate(
      async ({ data, size, grey }) => {
        const img = new Image();
        img.src = `data:image/jpeg;base64,${data}`;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = size;
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("no 2d context");
        ctx.drawImage(img, 0, 0, size, size);
        if (grey) {
          // luminance, scaled so the mean sits near 0.85: tinted, the cloth
          // keeps the picked color's brightness and only adds its weave
          const px = ctx.getImageData(0, 0, size, size);
          const d = px.data;
          let sum = 0;
          for (let i = 0; i < d.length; i += 4)
            sum +=
              0.299 * (d[i] ?? 0) +
              0.587 * (d[i + 1] ?? 0) +
              0.114 * (d[i + 2] ?? 0);
          const gain = (0.85 * 255) / (sum / (d.length / 4));
          for (let i = 0; i < d.length; i += 4) {
            const l =
              0.299 * (d[i] ?? 0) +
              0.587 * (d[i + 1] ?? 0) +
              0.114 * (d[i + 2] ?? 0);
            // stretch the contrast about the mean so weave and plaid read at
            // arm's length, then clamp
            const m = 0.85 * 255;
            d[i] =
              d[i + 1] =
              d[i + 2] =
                Math.max(0, Math.min(255, m + (l * gain - m) * 2.2));
          }
          ctx.putImageData(px, 0, 0);
        }
        return c.toDataURL("image/webp", 0.85);
      },
      {
        data: jpg.toString("base64"),
        size: SOURCE_SIZE.has(id) ? 1024 : SIZE,
        grey,
      },
    );
    writeFileSync(
      join(OUT, name),
      Buffer.from(webp.split(",")[1] ?? "", "base64"),
    );
  }
  // One linear texture serves both standard-material data slots: roughness
  // in G and metalness in B. Nonmetallic weaves have a zero metalness channel.
  if (SOURCE_SIZE.has(id)) {
    const roughness = sequin
      ? sequinMap("roughness")
      : readFileSync(join(dir, `${src}_1K-JPG_Roughness.jpg`));
    const metallic = sequin ? sequinMap("metallic") : null;
    const webp = await page.evaluate(
      async ({ rough, metal }) => {
        const size = 1024;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no 2d context");
        async function pixels(data: string) {
          const img = new Image();
          img.src = `data:image/jpeg;base64,${data}`;
          await img.decode();
          if (!ctx) throw new Error("no 2d context");
          ctx.drawImage(img, 0, 0, size, size);
          return ctx.getImageData(0, 0, size, size);
        }
        const r = await pixels(rough);
        const m = metal ? await pixels(metal) : null;
        for (let i = 0; i < r.data.length; i += 4) {
          r.data[i + 1] = r.data[i] ?? 0;
          r.data[i] = 0;
          r.data[i + 2] = m?.data[i] ?? 0;
        }
        ctx.putImageData(r, 0, 0);
        return canvas.toDataURL("image/webp", 0.95);
      },
      {
        rough: roughness.toString("base64"),
        metal: metallic?.toString("base64") ?? null,
      },
    );
    writeFileSync(
      join(OUT, `${id}_rm.webp`),
      Buffer.from(webp.split(",")[1] ?? "", "base64"),
    );
  }
  console.log("ok", id);
}
await browser.close();
