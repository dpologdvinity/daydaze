// Verify texture variants preserve non-image bytes and material metadata.
//
// Tests for hair-texture-variant.mjs; run by `npm test` (Node test runner)
// or `node --test art/doll/hair-texture-variant.test.mjs`. Each test builds a
// tiny GLB in memory (glb below) around generated images, so no model files
// are needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { textureVariant } from "./hair-texture-variant.mjs";

// Packs a glTF JSON object and a binary payload into a GLB 2 container:
// 12-byte header, JSON chunk padded with spaces, BIN chunk padded with zeros.
function glb(json, bin) {
  const data = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([
    data,
    Buffer.alloc((4 - (data.length % 4)) % 4, 32),
  ]);
  const body = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
  const h = Buffer.alloc(20),
    bh = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0);
  h.writeUInt32LE(2, 4);
  h.writeUInt32LE(28 + padded.length + body.length, 8);
  h.writeUInt32LE(padded.length, 12);
  h.writeUInt32LE(0x4e4f534a, 16);
  bh.writeUInt32LE(body.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, padded, bh, body]);
}
// Splits a GLB back into its parsed JSON and its binary chunk.
function unpack(bytes) {
  const size = bytes.readUInt32LE(12);
  return {
    json: JSON.parse(bytes.subarray(20, 20 + size)),
    bin: bytes.subarray(size + 28),
  };
}
test("resizes only large images while preserving geometry and alpha metadata", async () => {
  const large = await sharp({
    create: {
      width: 2048,
      height: 512,
      channels: 4,
      background: { r: 12, g: 30, b: 50, alpha: 0.3 },
    },
  })
    .png()
    .toBuffer();
  const small = await sharp({
    create: {
      width: 12,
      height: 8,
      channels: 4,
      background: { r: 2, g: 4, b: 8, alpha: 0.7 },
    },
  })
    .png()
    .toBuffer();
  const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4)]);
  const geo = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const bin = Buffer.concat([pad(large), geo, pad(small)]);
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: large.length },
      { buffer: 0, byteOffset: pad(large).length, byteLength: geo.length },
      {
        buffer: 0,
        byteOffset: pad(large).length + geo.length,
        byteLength: small.length,
      },
    ],
    images: [
      { bufferView: 0, mimeType: "image/png" },
      { bufferView: 2, mimeType: "image/png" },
    ],
    extensionsUsed: ["KHR_materials_ior"],
    materials: [
      {
        extensions: { KHR_materials_ior: { ior: 1.55 } },
        alphaMode: "BLEND",
        pbrMetallicRoughness: { baseColorFactor: [0.1, 0.2, 0.3, 0.5] },
      },
    ],
  };
  const result = unpack(await textureVariant(glb(json, bin), 1024));
  assert.deepEqual(result.json.materials, json.materials);
  assert.deepEqual(result.json.extensionsUsed, json.extensionsUsed);
  const v = result.json.bufferViews;
  assert.deepEqual(
    result.bin.subarray(v[1].byteOffset, v[1].byteOffset + v[1].byteLength),
    geo,
  );
  assert.deepEqual(
    result.bin.subarray(v[2].byteOffset, v[2].byteOffset + v[2].byteLength),
    small,
  );
  const image = sharp(
    result.bin.subarray(v[0].byteOffset, v[0].byteOffset + v[0].byteLength),
  );
  const metadata = await image.metadata();
  assert.equal(metadata.width, 1024);
  assert.equal(metadata.height, 256);
  assert.equal(metadata.hasAlpha, true);
  assert.ok(v.every((view) => view.byteOffset % 4 === 0));
});
test("rejects unsupported sizes and non-GLB inputs", async () => {
  await assert.rejects(textureVariant(Buffer.alloc(20), 512), /1024 or 2048/);
  await assert.rejects(textureVariant(Buffer.alloc(20), 1024), /GLB 2/);
});

test("rejects unknown extension layouts and unsupported embedded formats", async () => {
  const base = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: 4 }],
    bufferViews: [],
  };
  await assert.rejects(
    textureVariant(
      glb({ ...base, extensionsUsed: ["EXT_unknown"] }, Buffer.alloc(4)),
      1024,
    ),
    /Unsupported extension/,
  );
  await assert.rejects(
    textureVariant(
      glb({ ...base, extensions: { EXT_unknown: {} } }, Buffer.alloc(4)),
      1024,
    ),
    /Unsupported extension/,
  );
  await assert.rejects(
    textureVariant(
      glb(
        { ...base, images: [{ bufferView: 0, mimeType: "image/ktx2" }] },
        Buffer.alloc(4),
      ),
      1024,
    ),
    /embedded PNG/,
  );
  const png = await sharp({
    create: { width: 1, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: png.length }],
    bufferViews: [{ buffer: 0, byteLength: png.length }],
    images: [{ bufferView: 0, mimeType: "image/jpeg" }],
  };
  await assert.rejects(textureVariant(glb(json, png), 1024), /does not match/);
});

test("rejects overlapping image and geometry buffer views", async () => {
  const png = await sharp({
    create: { width: 1, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: png.length }],
    bufferViews: [
      { buffer: 0, byteLength: png.length },
      { buffer: 0, byteOffset: 4, byteLength: 4 },
    ],
    images: [{ bufferView: 0, mimeType: "image/png" }],
  };
  await assert.rejects(
    textureVariant(glb(json, png), 1024),
    /overlaps an image/,
  );
});

test("rejects meshopt compressed data overlapping an image", async () => {
  const png = await sharp({
    create: { width: 1, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const json = {
    asset: { version: "2.0" },
    extensionsUsed: ["EXT_meshopt_compression"],
    buffers: [{ byteLength: png.length }, { byteLength: 4 }],
    bufferViews: [
      { buffer: 0, byteLength: png.length },
      {
        buffer: 1,
        byteLength: 4,
        extensions: {
          EXT_meshopt_compression: { buffer: 0, byteOffset: 4, byteLength: 4 },
        },
      },
    ],
    images: [{ bufferView: 0, mimeType: "image/png" }],
  };
  await assert.rejects(
    textureVariant(glb(json, png), 1024),
    /Compressed data overlaps/,
  );
});

test("remaps compressed meshopt data following a resized shared WebP", async () => {
  const image = await sharp({
    create: {
      width: 1025,
      height: 20,
      channels: 4,
      background: { r: 20, g: 80, b: 120, alpha: 0.4 },
    },
  })
    .webp({ lossless: true })
    .toBuffer();
  const padding = Buffer.alloc((4 - (image.length % 4)) % 4);
  const geometry = Buffer.from([9, 8, 7, 6, 5, 4, 3, 2]);
  const bin = Buffer.concat([image, padding, geometry]);
  const json = {
    asset: { version: "2.0" },
    extensionsUsed: ["EXT_meshopt_compression", "EXT_texture_webp"],
    buffers: [{ byteLength: bin.length }, { byteLength: 8 }],
    bufferViews: [
      { buffer: 0, byteLength: image.length },
      {
        buffer: 1,
        byteLength: 8,
        extensions: {
          EXT_meshopt_compression: {
            buffer: 0,
            byteOffset: image.length + padding.length,
            byteLength: 8,
          },
        },
      },
    ],
    images: [
      { bufferView: 0, mimeType: "image/webp" },
      { bufferView: 0, mimeType: "image/webp" },
    ],
  };
  const out = unpack(await textureVariant(glb(json, bin), 1024));
  const v = out.json.bufferViews[0],
    offset =
      out.json.bufferViews[1].extensions.EXT_meshopt_compression.byteOffset;
  assert.deepEqual(out.bin.subarray(offset, offset + 8), geometry);
  const metadata = await sharp(
    out.bin.subarray(v.byteOffset, v.byteOffset + v.byteLength),
  ).metadata();
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 1024);
  assert.equal(metadata.hasAlpha, true);
});
test("rejects known extensions in unsupported locations", async () => {
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: 4 }],
    bufferViews: [],
    extensions: { EXT_meshopt_compression: {} },
  };
  await assert.rejects(
    textureVariant(glb(json, Buffer.alloc(4)), 1024),
    /extension location/,
  );
});

test("retains JPEG encoding when resizing", async () => {
  const image = await sharp({
    create: {
      width: 1025,
      height: 12,
      channels: 3,
      background: { r: 24, g: 90, b: 145 },
    },
  })
    .jpeg()
    .toBuffer();
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: image.length }],
    bufferViews: [{ buffer: 0, byteLength: image.length }],
    images: [{ bufferView: 0, mimeType: "image/jpeg" }],
  };
  const out = unpack(await textureVariant(glb(json, image), 1024));
  const view = out.json.bufferViews[0];
  const metadata = await sharp(
    out.bin.subarray(view.byteOffset, view.byteOffset + view.byteLength),
  ).metadata();
  assert.equal(metadata.format, "jpeg");
  assert.equal(metadata.width, 1024);
});

test("rejects PNGs with gamma metadata instead of silently changing it", async () => {
  const png = await sharp({
    create: { width: 1, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const gamma = Buffer.from("0000000467414d410000b18f0bfc6105", "hex");
  const encoded = Buffer.concat([png.subarray(0, 33), gamma, png.subarray(33)]);
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: encoded.length }],
    bufferViews: [{ buffer: 0, byteLength: encoded.length }],
    images: [{ bufferView: 0, mimeType: "image/png" }],
  };
  await assert.rejects(
    textureVariant(glb(json, encoded), 1024),
    /gamma metadata/,
  );
  // the batch script opts in: loaders ignore these tags anyway
  await textureVariant(glb(json, encoded), 1024, true);
});

test("pads a resized image from its absolute offset when the view starts unaligned", async () => {
  const large = await sharp({
    create: { width: 2048, height: 512, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const geometry = Buffer.alloc(8, 7);
  // image view at offset 1 (unaligned), then a 4-aligned geometry view
  const imageEnd = 1 + large.length;
  const geometryAt = Math.ceil(imageEnd / 4) * 4;
  const bin = Buffer.concat([
    Buffer.alloc(1),
    large,
    Buffer.alloc(geometryAt - imageEnd),
    geometry,
  ]);
  const json = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 1, byteLength: large.length },
      { buffer: 0, byteOffset: geometryAt, byteLength: 8 },
    ],
    images: [{ bufferView: 0, mimeType: "image/png" }],
  };
  const out = unpack(await textureVariant(glb(json, bin), 1024));
  const [image, geo] = out.json.bufferViews;
  assert.equal(geo.byteOffset % 4, 0);
  assert.equal(
    out.bin.subarray(geo.byteOffset, geo.byteOffset + 8).toString("hex"),
    geometry.toString("hex"),
  );
  assert.ok(image.byteOffset + image.byteLength <= geo.byteOffset);
});
