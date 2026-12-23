// Derive a bounded-texture GLB while retaining source geometry and material data.
// Usage: node art/doll/hair-texture-variant.mjs input.glb output.glb 1024|2048
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

export async function textureVariant(input, limit) {
  if (![1024, 2048].includes(limit)) throw new Error("Expected 1024 or 2048");
  if (input.readUInt32LE(0) !== 0x46546c67 || input.readUInt32LE(4) !== 2 || input.readUInt32LE(8) !== input.length)
    throw new Error("Expected a complete GLB 2 file");
  const jsonLength = input.readUInt32LE(12);
  if (input.readUInt32LE(16) !== 0x4e4f534a) throw new Error("Missing JSON chunk");
  const json = JSON.parse(input.subarray(20, 20 + jsonLength).toString());
  const binHeader = 20 + jsonLength;
  if (input.readUInt32LE(binHeader + 4) !== 0x004e4942 || binHeader + 8 + input.readUInt32LE(binHeader) !== input.length)
    throw new Error("Expected one binary chunk and no additional chunks");
  const bin = input.subarray(binHeader + 8);
  const replacements = [];
  for (const img of json.images ?? []) {
    if (img.bufferView === undefined || img.uri || !["image/png", "image/jpeg", "image/webp"].includes(img.mimeType))
      throw new Error("Images must be embedded PNG, JPEG or WebP");
    const view = json.bufferViews[img.bufferView];
    if (!view || view.buffer !== 0 || view.extensions) throw new Error("Unsupported image buffer view");
    const start = view.byteOffset ?? 0;
    const imageEnd = start + view.byteLength;
    const end = imageEnd + (4 - imageEnd % 4) % 4;
    if (imageEnd > json.buffers[0].byteLength || end > bin.length) throw new Error("Image outside binary buffer");
    if (replacements.some((part) => part.view === img.bufferView)) continue;
    const bytes = bin.subarray(start, imageEnd);
    const meta = await sharp(bytes).metadata();
    if (!meta.width || !meta.height) throw new Error("Missing image dimensions");
    const output = Math.max(meta.width, meta.height) > limit
      ? await sharp(bytes).resize(limit, limit, { fit: "inside", withoutEnlargement: true }).toBuffer()
      : bytes;
    replacements.push({ view: img.bufferView, start, end, output });
  }
  replacements.sort((a, b) => a.start - b.start);
  for (let i = 1; i < replacements.length; i++)
    if (replacements[i].start < replacements[i - 1].end) throw new Error("Overlapping image views");
  const offset = (n) => {
    let delta = 0;
    for (const part of replacements) {
      if (n >= part.end) delta += part.output.length + (4 - part.output.length % 4) % 4 - (part.end - part.start);
      else if (n > part.start) throw new Error("Buffer data overlaps an image");
    }
    return n + delta;
  };
  for (const [index, view] of json.bufferViews.entries()) {
    const start = view.byteOffset ?? 0;
    const part = replacements.find((entry) => entry.view === index);
    if (view.buffer === 0) {
      if (!part && replacements.some((entry) => start < entry.end && start + view.byteLength > entry.start))
        throw new Error("Buffer view overlaps an image");
      view.byteOffset = offset(start);
      if (part) view.byteLength = part.output.length;
    }
    const compressed = view.extensions?.EXT_meshopt_compression;
    if (compressed?.buffer === 0) {
      const begin = compressed.byteOffset ?? 0;
      if (replacements.some((entry) => begin < entry.end && begin + compressed.byteLength > entry.start))
        throw new Error("Compressed data overlaps an image");
      compressed.byteOffset = offset(begin);
    }
  }
  const chunks = [];
  let cursor = 0;
  for (const part of replacements) {
    chunks.push(bin.subarray(cursor, part.start), part.output, Buffer.alloc((4 - part.output.length % 4) % 4));
    cursor = part.end;
  }
  chunks.push(bin.subarray(cursor));
  const outBin = Buffer.concat(chunks);
  json.buffers[0].byteLength = outBin.length;
  const data = Buffer.from(JSON.stringify(json));
  const jsonPad = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4, 0x20)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + jsonPad.length + outBin.length, 8);
  header.writeUInt32LE(jsonPad.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(outBin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonPad, bh, outBin]);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const [, , source, destination, size] = process.argv;
  if (!source || !destination || !size || resolve(source) === resolve(destination))
    throw new Error("Provide distinct input, output and size");
  await writeFile(destination, await textureVariant(await readFile(source), Number(size)), { flag: "wx" });
}
