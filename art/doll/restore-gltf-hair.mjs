// Transfer an authored glTF material to an already-fitted full-resolution
// hairstyle, leaving all fitted geometry, skin and morph data intact.
// Usage: node art/doll/restore-gltf-hair.mjs source.gltf old=source[,old=source] hair.glb ...
// The exact source triangle count and required texture UV attributes are
// checked on near models. Distant twins retain a 128 px diffuse.
//
// Where it fits: a post-processing step after build_doll.py and
// scripts/optimize-doll.sh, run from the repo root with Node (sharp is a
// project dependency). It rewrites each GLB in place. `old=source` pairs name
// the fitted material (hair_<style>) and the source glTF material whose
// textures replace it. The replacement material is renamed hair_original_<style>
// and carries hair_source_luminance/_color extras, which the client's runtime
// dye reads (mirroring refit_hair.set_source_luminance).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, basename } from "node:path";
import sharp from "sharp";

// argv: the source .gltf, the "fitted=source" material pairs, then the GLBs to patch.
const [sourceFile, mappings, ...files] = process.argv.slice(2);
if (!sourceFile || !mappings || !files.length)
  throw new Error(
    "Expected source glTF, fitted=source material names and GLBs",
  );
const source = JSON.parse(readFileSync(sourceFile, "utf8"));
// One binding per pair: the fitted material's name, the authored material and
// its authored triangle count (compared with the fitted model's later).
const bindings = mappings.split(",").map((pair) => {
  const [fitted, name] = pair.split("=");
  const index = source.materials.findIndex((m) => m.name === name);
  if (index < 0) throw new Error(`Missing source material: ${name}`);
  const triangles = source.meshes
    .flatMap((m) => m.primitives)
    .filter((p) => p.material === index)
    .reduce((sum, p) => sum + source.accessors[p.indices].count / 3, 0);
  return { fitted, material: source.materials[index], triangles };
});
// Source images are read once and shared by every GLB patched in this run.
const imageCache = new Map();
// The external PNG or JPEG file behind a source texture (embedded or other
// formats are refused: the bytes are copied into the GLB untouched).
async function imageFor(textureIndex) {
  const texture = source.textures[textureIndex];
  if (imageCache.has(texture.source)) return imageCache.get(texture.source);
  const image = source.images[texture.source];
  if (!image.uri || image.uri.startsWith("data:"))
    throw new Error("Expected external authored image");
  const path = resolve(dirname(sourceFile), decodeURIComponent(image.uri));
  const bytes = readFileSync(path);
  const metadata = await sharp(bytes).metadata();
  if (metadata.format !== "png" && metadata.format !== "jpeg")
    throw new Error(`Unsupported image: ${path}`);
  const result = { bytes, metadata, name: basename(path) };
  imageCache.set(texture.source, result);
  return result;
}
// sRGB byte -> linear value, for averaging colors in linear light.
const linear = Array.from({ length: 256 }, (_, byte) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
// The mean base color (alpha-weighted unless the material is OPAQUE) as a
// linear luminance and an sRGB hex color: the extras the client dyes by.
async function dyeMetadata(image, opaque) {
  const rgba = await sharp(image.bytes).ensureAlpha().raw().toBuffer();
  const rgb = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = opaque ? 1 : rgba[i + 3] / 255;
    for (let c = 0; c < 3; c++) rgb[c] += alpha * linear[rgba[i + c]];
    weight += alpha;
  }
  const mean = rgb.map((sum) => sum / Math.max(weight, 1));
  const luminance = Math.max(
    0.001,
    mean[0] * 0.2126 + mean[1] * 0.7152 + mean[2] * 0.0722,
  );
  const color =
    "#" +
    mean
      .map((c) =>
        Math.round(
          255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055),
        )
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  return { hair_source_luminance: luminance, hair_source_color: color };
}
for (const binding of bindings) {
  const map = binding.material.pbrMetallicRoughness?.baseColorTexture;
  if (!map) throw new Error(`Missing base map: ${binding.material.name}`);
  binding.extras = await dyeMetadata(
    await imageFor(map.index),
    (binding.material.alphaMode ?? "OPAQUE") === "OPAQUE",
  );
}
// Patch each GLB: parse its JSON and binary chunks, append the original images
// to the binary, swap the material and write the file back.
for (const file of files) {
  const input = readFileSync(file);
  if (input.readUInt32LE(0) !== 0x46546c67) throw new Error("Expected GLB");
  const jsonLength = input.readUInt32LE(12);
  const gltf = JSON.parse(input.subarray(20, 20 + jsonLength).toString());
  const bin = input.subarray(
    28 + jsonLength,
    28 + jsonLength + gltf.buffers[0].byteLength,
  );
  // Distant twins (-lo) keep only a 128 px diffuse: no normal, ORM or emissive maps.
  const far = file.endsWith("-lo.glb");
  const pieces = [bin];
  let length = bin.length;
  // Copies one source texture into this GLB (image, sampler, texture) and
  // returns the textureInfo that points at it. Appended chunks stay 4-byte aligned.
  async function transfer(textureInfo, diffuse = false) {
    const sourceTexture = source.textures[textureInfo.index];
    const image = await imageFor(textureInfo.index);
    const bytes =
      far && diffuse
        ? await sharp(image.bytes)
            .resize(128, 128, { fit: "inside", withoutEnlargement: true })
            .png()
            .toBuffer()
        : image.bytes;
    const mimeType =
      "image/" + (far && diffuse ? "png" : image.metadata.format);
    const padding = (4 - (length % 4)) % 4;
    pieces.push(Buffer.alloc(padding), bytes);
    length += padding;
    const bufferView =
      gltf.bufferViews.push({
        buffer: 0,
        byteOffset: length,
        byteLength: bytes.length,
      }) - 1;
    length += bytes.length;
    const imageIndex =
      gltf.images.push({ name: image.name, bufferView, mimeType }) - 1;
    const sampler = source.samplers?.[sourceTexture.sampler];
    const samplerIndex = sampler ? gltf.samplers.push(sampler) - 1 : undefined;
    const index =
      gltf.textures.push({ source: imageIndex, sampler: samplerIndex }) - 1;
    if (textureInfo.extensions)
      gltf.extensionsUsed = [
        ...new Set([
          ...(gltf.extensionsUsed ?? []),
          ...Object.keys(textureInfo.extensions),
        ]),
      ];
    return { ...textureInfo, index };
  }
  for (const { fitted, material, triangles, extras } of bindings) {
    const index = gltf.materials.findIndex((m) => m.name === fitted);
    if (index < 0) throw new Error(`${file}: missing ${fitted}`);
    const primitives = gltf.meshes
      .flatMap((m) => m.primitives)
      .filter((p) => p.material === index);
    const count = primitives.reduce(
      (sum, p) => sum + gltf.accessors[p.indices].count / 3,
      0,
    );
    if (!far && count !== triangles)
      throw new Error(
        `${file}: ${count} fitted vs ${triangles} source triangles`,
      );
    const original = structuredClone(material);
    original.name = "hair_original_" + fitted.slice("hair_".length);
    original.extras = { ...original.extras, ...extras };
    // These sources use the core PBR material. Fail instead of silently
    // dropping data from an unsupported material extension.
    if (original.extensions)
      throw new Error(
        `Unsupported source material extension on ${material.name}`,
      );
    const maps = [
      [original.pbrMetallicRoughness, "baseColorTexture"],
      [original.pbrMetallicRoughness, "metallicRoughnessTexture"],
      [original, "normalTexture"],
      [original, "occlusionTexture"],
      [original, "emissiveTexture"],
    ];
    for (const [owner, key] of maps) {
      if (!owner?.[key]) continue;
      if (far && key !== "baseColorTexture") {
        delete owner[key];
        continue;
      }
      const info = owner[key];
      const uv =
        info.extensions?.KHR_texture_transform?.texCoord ?? info.texCoord ?? 0;
      if (primitives.some((p) => p.attributes[`TEXCOORD_${uv}`] === undefined))
        throw new Error(`${file}: missing original UV ${uv}`);
      owner[key] = await transfer(info, key === "baseColorTexture");
    }
    gltf.materials[index] = original;
    // The root-to-tip vertex shading is baked light the source already has.
    for (const p of primitives) delete p.attributes.COLOR_0;
    console.log(
      `${file}: ${fitted} ${count} triangles (${triangles} authored), ${material.name}`,
    );
  }
  // Re-pack the GLB: header, JSON chunk (space padded), binary chunk (zero padded).
  pieces.push(Buffer.alloc((4 - (length % 4)) % 4));
  const binary = Buffer.concat(pieces);
  gltf.buffers[0].byteLength = binary.length;
  const json = Buffer.from(JSON.stringify(gltf));
  const padded = Buffer.concat([
    json,
    Buffer.alloc((4 - (json.length % 4)) % 4, 0x20),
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
}
