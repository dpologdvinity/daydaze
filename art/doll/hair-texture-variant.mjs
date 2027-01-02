// Derive a bounded-texture GLB while retaining source geometry and material data.
// Usage: node art/doll/hair-texture-variant.mjs input.glb output.glb 1024|2048
//
// Where it fits: an optional step after scripts/optimize-doll.sh. It shrinks
// only the embedded textures of a (meshopt-compressed) hair GLB to at most
// `limit` px, rewriting buffer-view offsets so geometry, morphs and materials
// stay byte-for-byte. `textureVariant` is also imported by the self-check,
// hair-texture-variant.test.mjs. It refuses anything it cannot vouch for:
// unknown glTF extensions, linked or non-8-bit images, color-profile
// metadata, extra chunks. The output file is created with flag "wx" so an
// existing file is never overwritten.
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// The glTF extensions this script understands. They use ordinary glTF references, except meshopt which carries
// a byte range explicitly remapped below. Reject unknown extension layouts.
const SUPPORTED = new Set([
  "EXT_meshopt_compression",
  "EXT_texture_webp",
  "KHR_mesh_quantization",
  "KHR_materials_specular",
  "KHR_materials_ior",
  "KHR_materials_pbrSpecularGlossiness",
  "KHR_materials_clearcoat",
  "KHR_materials_unlit",
  "KHR_texture_transform",
]);
// Throws on any extension outside SUPPORTED, or one in a location the byte
// remapping below does not know how to move.
function checkExtensions(node, path = "") {
  if (!node || typeof node !== "object") return;
  if (node.extensions)
    for (const key of Object.keys(node.extensions)) {
      if (!SUPPORTED.has(key)) throw new Error(`Unsupported extension: ${key}`);
      if (
        key === "EXT_meshopt_compression" &&
        !/^(buffers|bufferViews)\/\d+$/.test(path)
      )
        throw new Error("Unsupported meshopt extension location");
      if (key === "EXT_texture_webp" && !/^textures\/\d+$/.test(path))
        throw new Error("Unsupported WebP extension location");
      if (key.startsWith("KHR_materials_") && !/^materials\/\d+$/.test(path))
        throw new Error("Unsupported material extension location");
      if (key === "KHR_texture_transform" && !/^materials\/\d+\//.test(path))
        throw new Error("Unsupported texture transform location");
      if (key === "KHR_mesh_quantization")
        throw new Error("Unexpected quantization extension object");
    }
  for (const [key, value] of Object.entries(node))
    if (key !== "extras") checkExtensions(value, path ? `${path}/${key}` : key);
}
// Throws when a PNG carries gamma, chromaticity or ICC/sRGB chunks: resizing
// would drop them and change the color the renderer decodes.
function checkPngColorChunks(bytes) {
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = bytes.readUInt32BE(at),
      type = bytes.toString("ascii", at + 4, at + 8);
    if (at + size + 12 > bytes.length) throw new Error("Invalid PNG chunk");
    if (["gAMA", "cHRM", "iCCP", "sRGB"].includes(type))
      throw new Error("PNG color profile or gamma metadata is unsupported");
    at += size + 12;
    if (type === "IEND") return;
  }
  throw new Error("Incomplete PNG");
}

// Returns the GLB (a Buffer) with each embedded image resized to fit within
// `limit` px. `ignoreColorMetadata`: accept PNG gamma/ICC/sRGB tags (they are dropped on
// resample). Safe for glTF, whose loaders decode with no color conversion
// and fix the color space by the material slot; the batch script sets it.
export async function textureVariant(input, limit, ignoreColorMetadata = false) {
  if (![1024, 2048].includes(limit)) throw new Error("Expected 1024 or 2048");
  if (
    input.length < 28 ||
    input.readUInt32LE(0) !== 0x46546c67 ||
    input.readUInt32LE(4) !== 2 ||
    input.readUInt32LE(8) !== input.length
  )
    throw new Error("Expected a complete GLB 2 file");
  const jsonLength = input.readUInt32LE(12);
  if (input.readUInt32LE(16) !== 0x4e4f534a)
    throw new Error("Missing JSON chunk");
  const json = JSON.parse(input.subarray(20, 20 + jsonLength).toString());
  checkExtensions(json);
  for (const extension of [
    ...(json.extensionsUsed ?? []),
    ...(json.extensionsRequired ?? []),
  ])
    if (!SUPPORTED.has(extension))
      throw new Error(`Unsupported extension: ${extension}`);
  if (
    !json.buffers?.length ||
    json.buffers[0].uri ||
    !Array.isArray(json.bufferViews)
  )
    throw new Error("Expected an embedded GLB buffer");
  const binHeader = 20 + jsonLength;
  if (
    input.readUInt32LE(binHeader + 4) !== 0x004e4942 ||
    binHeader + 8 + input.readUInt32LE(binHeader) !== input.length
  )
    throw new Error("Expected one binary chunk and no additional chunks");
  const bin = input.subarray(binHeader + 8);
  const replacements = [];
  for (const img of json.images ?? []) {
    if (
      img.bufferView === undefined ||
      img.uri ||
      !["image/png", "image/jpeg", "image/webp"].includes(img.mimeType)
    )
      throw new Error("Images must be embedded PNG, JPEG or WebP");
    const view = json.bufferViews[img.bufferView];
    if (!view || view.buffer !== 0 || view.extensions)
      throw new Error("Unsupported image buffer view");
    const start = view.byteOffset ?? 0;
    const imageEnd = start + view.byteLength;
    const end = imageEnd + ((4 - (imageEnd % 4)) % 4);
    if (imageEnd > json.buffers[0].byteLength || end > bin.length)
      throw new Error("Image outside binary buffer");

    const bytes = bin.subarray(start, imageEnd);
    const meta = await sharp(bytes).metadata();
    if (!meta.width || !meta.height)
      throw new Error("Missing image dimensions");
    if (
      meta.depth !== "uchar" ||
      (meta.hasProfile && !ignoreColorMetadata) ||
      !["srgb", "b-w"].includes(meta.space)
    )
      throw new Error("Unsupported image bit depth or color profile");
    if (img.mimeType === "image/png" && !ignoreColorMetadata)
      checkPngColorChunks(bytes);
    const formats = {
      "image/png": "png",
      "image/jpeg": "jpeg",
      "image/webp": "webp",
    };
    if (meta.format !== formats[img.mimeType] || (meta.pages ?? 1) !== 1)
      throw new Error(
        "Image format does not match its MIME type or is animated",
      );
    if (replacements.some((part) => part.view === img.bufferView)) continue;
    let output = bytes;
    if (Math.max(meta.width, meta.height) > limit) {
      const resized = sharp(bytes).resize(limit, limit, {
        fit: "inside",
        withoutEnlargement: true,
      });
      if (meta.format === "png") resized.png();
      else if (meta.format === "webp")
        resized.webp({ quality: 90, alphaQuality: 100, exact: true });
      else resized.jpeg({ quality: 95, chromaSubsampling: "4:4:4" });
      output = await resized.toBuffer();
    }
    replacements.push({ view: img.bufferView, start, end, output });
  }
  replacements.sort((a, b) => a.start - b.start);
  for (let i = 1; i < replacements.length; i++)
    if (replacements[i].start < replacements[i - 1].end)
      throw new Error("Overlapping image views");
  // Pad each image to a 4-byte boundary of its ABSOLUTE new offset (glTF
  // spec), not of its own length: an unaligned view start would otherwise
  // leave the data after it misaligned. `shift` is the total delta once the
  // part is passed.
  let delta = 0;
  for (const part of replacements) {
    const start = part.start + delta;
    const end = Math.ceil((start + part.output.length) / 4) * 4;
    part.pad = end - start - part.output.length;
    delta += end - start - (part.end - part.start);
    part.shift = delta;
  }
  const offset = (n) => {
    let moved = 0;
    for (const part of replacements) {
      if (n >= part.end) moved = part.shift;
      else if (n > part.start) throw new Error("Buffer data overlaps an image");
    }
    return n + moved;
  };
  for (const [index, view] of json.bufferViews.entries()) {
    const start = view.byteOffset ?? 0;
    const part = replacements.find((entry) => entry.view === index);
    if (view.buffer === 0) {
      if (
        !part &&
        replacements.some(
          (entry) => start < entry.end && start + view.byteLength > entry.start,
        )
      )
        throw new Error("Buffer view overlaps an image");
      view.byteOffset = offset(start);
      if (part) view.byteLength = part.output.length;
    }
    const compressed = view.extensions?.EXT_meshopt_compression;
    if (compressed?.buffer === 0) {
      const begin = compressed.byteOffset ?? 0;
      if (
        replacements.some(
          (entry) =>
            begin < entry.end && begin + compressed.byteLength > entry.start,
        )
      )
        throw new Error("Compressed data overlaps an image");
      compressed.byteOffset = offset(begin);
    }
  }
  const chunks = [];
  let cursor = 0;
  for (const part of replacements) {
    chunks.push(
      bin.subarray(cursor, part.start),
      part.output,
      Buffer.alloc(part.pad),
    );
    cursor = part.end;
  }
  chunks.push(bin.subarray(cursor));
  const outBin = Buffer.concat(chunks);
  json.buffers[0].byteLength = outBin.length;
  const data = Buffer.from(JSON.stringify(json));
  const jsonPad = Buffer.concat([
    data,
    Buffer.alloc((4 - (data.length % 4)) % 4, 0x20),
  ]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + jsonPad.length + outBin.length, 8);
  header.writeUInt32LE(jsonPad.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(outBin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonPad, bh, outBin]);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))
) {
  const [, , source, destination, size] = process.argv;
  if (
    !source ||
    !destination ||
    !size ||
    resolve(source) === resolve(destination)
  )
    throw new Error("Provide distinct input, output and size");
  await writeFile(
    destination,
    await textureVariant(await readFile(source), Number(size)),
    { flag: "wx" },
  );
}
