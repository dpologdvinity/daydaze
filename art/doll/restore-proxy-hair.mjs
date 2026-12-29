// Restore the original MakeHuman maps on full-geometry fitted hair GLBs.
// The fitted positions, UVs, skin weights and morphs stay byte-for-byte intact.
// Usage: node art/doll/restore-proxy-hair.mjs <style> <source-folder> <glb>...
// A source geometry count mismatch requires a Blender rebuild first.
//
// Where it fits: a post-processing step after build_doll.py and
// scripts/optimize-doll.sh for MakeHuman proxy and community hair (the PROXY
// table in blender/doll_hair.py). Run from the repo root with Node (sharp is a
// project dependency); it rewrites each GLB in place, swapping the grayed
// material for the proxy's own diffuse, normal, occlusion and specular maps,
// stored as WebP, plus hair_source_* extras for the client's runtime dye.
// Sibling of restore-gltf-hair.mjs, which does the same for Sketchfab glTF hair.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import sharp from "sharp";

// argv: the style id, the unpacked MakeHuman proxy folder, then the GLBs
// (hair-<style>[-m][-lo].glb) to patch.
const [style, folder, ...files] = process.argv.slice(2);
if (!style || !folder || !files.length) {
  throw new Error("Expected style, MakeHuman source folder and fitted GLBs");
}
// The Blender catalog is the canonical source pairing; never apply a
// same-sized atlas from a different proxy to this fitted geometry.
const catalog = readFileSync(new URL("blender/doll_hair.py", import.meta.url), "utf8");
const proxies = catalog.slice(catalog.indexOf("PROXY = {"), catalog.indexOf("PROXY |="));
const expected = [...proxies.matchAll(/^ {4}"([a-z0-9-]+)": "([^"]+)"/gm)]
  .find((entry) => entry[1] === style)?.[2];
const expectedFolder = expected?.endsWith(".mhclo") ? basename(dirname(expected)) : expected;
if (!expectedFolder || expectedFolder !== basename(folder)) {
  throw new Error(`${style}: expected source folder ${expectedFolder}, got ${basename(folder)}`);
}
const validNames = ["", "-m", "-lo", "-m-lo"].map((suffix) => `hair-${style}${suffix}.glb`);
if (files.some((file) => !validNames.includes(basename(file))))
  throw new Error(`${style}: a target file belongs to another hairstyle`);
const mhclo = readdirSync(folder).find((name) => name.endsWith(".mhclo"));
if (!mhclo) throw new Error("Missing MakeHuman proxy");
const proxy = readFileSync(join(folder, mhclo), "utf8");
const materialName = /^material\s+(.+)$/m.exec(proxy)?.[1]?.trim();
const objectName = /^obj_file\s+(.+)$/m.exec(proxy)?.[1]?.trim();
if (!materialName || !objectName) throw new Error("Incomplete MakeHuman proxy");
const material = readFileSync(join(folder, materialName), "utf8");
const obj = readFileSync(join(folder, objectName), "utf8");
// Triangles the proxy's .obj authors: a fitted near model must match exactly.
const triangles = obj.split("\n").reduce((sum, line) => {
  return (
    sum + (line.startsWith("f ") ? line.trim().split(/\s+/).length - 3 : 0)
  );
}, 0);
// The .mhmat settings (diffuseTexture, normalmap, shininess, ...) by key.
const properties = new Map(
  material.split("\n").flatMap((line) => {
    const match = /^(\w+)\s+(.+)$/.exec(line.trim());
    return match ? [[match[1], match[2]]] : [];
  }),
);
// Loads the proxy's map for `role` (diffuse, normalmap, aomap, specularmap),
// re-encoded as WebP, or null when the material names none.
const source = async (role) => {
  const name = properties.get(role + "Texture");
  if (!name) return null;
  const path = join(folder, basename(name.replaceAll("\\", "/")));
  const bytes = readFileSync(path);
  const metadata = await sharp(bytes).metadata();
  if (metadata.format !== "png" && metadata.format !== "jpeg") {
    throw new Error(`Unsupported source map: ${path}`);
  }
  // Source PNGs are 3600 px and ~10 MB each: three maps put a style past the
  // 25 MiB Cloudflare Workers asset limit. Same pixels, lossy WebP at q92.
  const webp = await sharp(bytes).webp({ quality: 92, effort: 4 }).toBuffer();
  return {
    bytes: webp,
    name: basename(path),
    metadata: { ...metadata, format: "webp" },
  };
};
// The diffuse is required; the other maps are optional.
const base = await source("diffuse");
if (!base) throw new Error("Missing source diffuse map");
const normal = await source("normalmap");
const ao = await source("aomap");
const specular = await source("specularmap");

// Compute the mean in the same linear light space as the renderer. Weight
// by alpha so blank atlas space cannot brighten the visible strands.
const rgba = await sharp(base.bytes).ensureAlpha().raw().toBuffer();
const linear = (byte) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const linearBytes = Array.from({ length: 256 }, (_, byte) => linear(byte));
const rgb = [0, 0, 0];
let weight = 0;
let cutout = false;
for (let i = 0; i < rgba.length; i += 4) {
  const alpha = rgba[i + 3] / 255;
  for (let c = 0; c < 3; c++) rgb[c] += alpha * linearBytes[rgba[i + c]];
  weight += alpha;
  cutout ||= alpha < 0.99;
}
const average = rgb.map((sum) => sum / Math.max(weight, 1));
const mean = Math.max(
  average[0] * 0.2126 + average[1] * 0.7152 + average[2] * 0.0722,
  0.001,
);
const sourceColor =
  "#" +
  average
    .map((c) =>
      Math.round(
        255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055),
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

// Patch each GLB in place (see the header).
for (const file of files) {
  const input = readFileSync(file);
  if (input.readUInt32LE(0) !== 0x46546c67) throw new Error("Expected GLB");
  const jsonLength = input.readUInt32LE(12);
  const json = JSON.parse(input.subarray(20, 20 + jsonLength).toString());
  const binStart = 28 + jsonLength;
  const bin = input.subarray(binStart, binStart + json.buffers[0].byteLength);
  const index = json.materials.findIndex(
    (m) => m.name === `hair_${style}` || m.name === `hair_original_${style}`,
  );
  if (index < 0) throw new Error(`${file}: missing source hair material`);
  const primitives = json.meshes
    .flatMap((m) => m.primitives)
    .filter((p) => p.material === index);
  const count = primitives.reduce(
    (sum, p) => sum + json.accessors[p.indices].count / 3,
    0,
  );
  const far = file.endsWith("-lo.glb");
  if (
    (!far && count !== triangles) ||
    primitives.some((p) => p.attributes.TEXCOORD_0 === undefined)
  ) {
    throw new Error(
      `${file}: expected ${triangles} source triangles and UVs, got ${count}`,
    );
  }
  const pieces = [bin];
  let length = bin.length;
  // Embeds a map (or finds the same embedded one) and returns its texture index.
  const insert = (map) => {
    // Reuse identical embedded images, including on repeat runs.
    const existing = json.textures.findIndex((texture) => {
      const image =
        json.images[
          texture.source ?? texture.extensions?.EXT_texture_webp?.source
        ];
      if (!image || image.name !== map.name) return false;
      const view = json.bufferViews[image.bufferView];
      return (
        view.buffer === 0 &&
        bin
          .subarray(
            view.byteOffset ?? 0,
            (view.byteOffset ?? 0) + view.byteLength,
          )
          .equals(map.bytes)
      );
    });
    if (existing >= 0) return existing;
    const padding = (4 - (length % 4)) % 4;
    pieces.push(Buffer.alloc(padding), map.bytes);
    length += padding;
    const view =
      json.bufferViews.push({
        buffer: 0,
        byteOffset: length,
        byteLength: map.bytes.length,
      }) - 1;
    length += map.bytes.length;
    const image =
      json.images.push({
        name: map.name,
        mimeType: "image/" + map.metadata.format,
        bufferView: view,
      }) - 1;
    if (map.metadata.format !== "webp")
      return json.textures.push({ source: image, sampler: 0 }) - 1;
    for (const key of ["extensionsUsed", "extensionsRequired"])
      json[key] = [...new Set([...(json[key] ?? []), "EXT_texture_webp"])];
    return (
      json.textures.push({
        sampler: 0,
        extensions: { EXT_texture_webp: { source: image } },
      }) - 1
    );
  };
  // Distant twins keep a 128 px diffuse only.
  const diffuse = far
    ? {
        ...base,
        bytes: await sharp(base.bytes)
          .resize(128, 128, { fit: "inside", withoutEnlargement: true })
          .png()
          .toBuffer(),
        metadata: { ...base.metadata, format: "png" },
      }
    : base;
  const original = {
    name: `hair_original_${style}`,
    alphaMode: cutout ? "BLEND" : "OPAQUE",
    doubleSided: true,
    extras: {
      hair_source_luminance: mean,
      hair_source_coverage: cutout,
      hair_source_color: sourceColor,
    },
    pbrMetallicRoughness: {
      baseColorTexture: { index: insert(diffuse) },
      metallicFactor: 0,
      roughnessFactor: Math.max(
        0,
        Math.min(1, 1 - 0.75 * Number(properties.get("shininess") ?? 0.5)),
      ),
    },
  };
  if (normal && !far)
    original.normalTexture = {
      index: insert(normal),
      scale: Number(properties.get("normalmapIntensity") ?? 1),
    };
  if (ao && !far)
    original.occlusionTexture = {
      index: insert(ao),
      strength: Number(properties.get("aomapIntensity") ?? 1),
    };
  if (specular && !far) {
    // MakeHuman's RGB specular map modulates reflected light. glTF's
    // specularColorTexture likewise uses RGB rather than the alpha channel.
    original.extensions = {
      KHR_materials_specular: {
        specularColorTexture: { index: insert(specular) },
      },
    };
    json.extensionsUsed = [
      ...new Set([...(json.extensionsUsed ?? []), "KHR_materials_specular"]),
    ];
  }
  json.materials[index] = original;
  // The previous vertex shade multiplied another light pattern over the
  // authored diffuse. The root-cap primitive retains its own attributes.
  for (const p of primitives) delete p.attributes.COLOR_0;

  pieces.push(Buffer.alloc((4 - (length % 4)) % 4));
  const binary = Buffer.concat(pieces);
  json.buffers[0].byteLength = binary.length;
  const jsonBytes = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([
    jsonBytes,
    Buffer.alloc((4 - (jsonBytes.length % 4)) % 4, 0x20),
  ]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + padded.length + binary.length, 8);
  header.writeUInt32LE(padded.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binary.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  writeFileSync(file, Buffer.concat([header, padded, binHeader, binary]));
  console.log(
    `${file}: ${count} triangles, ${far ? "128 px distant" : `${base.metadata.width}x${base.metadata.height} source`} diffuse, ${(binary.length / 1048576).toFixed(1)} MiB`,
  );
}
