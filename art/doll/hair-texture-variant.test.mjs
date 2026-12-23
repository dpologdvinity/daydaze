// Verify texture variants preserve non-image bytes and material metadata.
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { textureVariant } from "./hair-texture-variant.mjs";

function glb(json, bin) {
  const data = Buffer.from(JSON.stringify(json));
  const padded = Buffer.concat([data, Buffer.alloc((4 - data.length % 4) % 4, 32)]);
  const body = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
  const h = Buffer.alloc(20), bh = Buffer.alloc(8);
  h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + padded.length + body.length, 8);
  h.writeUInt32LE(padded.length, 12); h.writeUInt32LE(0x4e4f534a, 16);
  bh.writeUInt32LE(body.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([h, padded, bh, body]);
}
function unpack(bytes) {
  const size = bytes.readUInt32LE(12);
  return { json: JSON.parse(bytes.subarray(20, 20 + size)), bin: bytes.subarray(size + 28) };
}
test("resizes only large images while preserving geometry and alpha metadata", async () => {
  const large = await sharp({ create: { width: 2048, height: 512, channels: 4, background: { r: 12, g: 30, b: 50, alpha: 0.3 } } }).png().toBuffer();
  const small = await sharp({ create: { width: 12, height: 8, channels: 4, background: { r: 2, g: 4, b: 8, alpha: 0.7 } } }).png().toBuffer();
  const pad = (b) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4)]);
  const geo = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const bin = Buffer.concat([pad(large), geo, pad(small)]);
  const json = { asset: { version: "2.0" }, buffers: [{ byteLength: bin.length }], bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: large.length },
    { buffer: 0, byteOffset: pad(large).length, byteLength: geo.length },
    { buffer: 0, byteOffset: pad(large).length + geo.length, byteLength: small.length },
  ], images: [{ bufferView: 0, mimeType: "image/png" }, { bufferView: 2, mimeType: "image/png" }], materials: [{ alphaMode: "BLEND", pbrMetallicRoughness: { baseColorFactor: [0.1, 0.2, 0.3, 0.5] } }] };
  const result = unpack(await textureVariant(glb(json, bin), 1024));
  assert.deepEqual(result.json.materials, json.materials);
  const v = result.json.bufferViews;
  assert.deepEqual(result.bin.subarray(v[1].byteOffset, v[1].byteOffset + v[1].byteLength), geo);
  assert.deepEqual(result.bin.subarray(v[2].byteOffset, v[2].byteOffset + v[2].byteLength), small);
  const image = sharp(result.bin.subarray(v[0].byteOffset, v[0].byteOffset + v[0].byteLength));
  const metadata = await image.metadata();
  assert.equal(metadata.width, 1024); assert.equal(metadata.height, 256); assert.equal(metadata.hasAlpha, true);
  assert.ok(v.every((view) => view.byteOffset % 4 === 0));
});
test("rejects unsupported sizes and non-GLB inputs", async () => {
  await assert.rejects(textureVariant(Buffer.alloc(20), 512), /1024 or 2048/);
  await assert.rejects(textureVariant(Buffer.alloc(20), 1024), /GLB 2/);
});
