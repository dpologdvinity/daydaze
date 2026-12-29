// Dev one-off (Node, sharp). Part of the doll asset pipeline, after the Blender build.
// Repaint the existing fitted bomber for the exclusive courier reward.
// Run from the repository root; the four GLBs keep their original rigs,
// weights, morphs and texture coordinates. The Blender recipe uses the same
// painted atlas when rebuilding the garments from source.
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const atlasDir = "art/doll/blender/src/meshy";
const models = "public/models/doll";
// Two contrasting sleeve bars and a geometric road badge on the back panel.
// The translucent paint leaves the original cloth folds and stitches visible.
const paint = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g fill="#bfc5c4" opacity="0.86">
    <path d="M58 190 L89 184 L110 316 L78 322 Z M104 181 L117 178 L138 310 L125 313 Z"/>
    <path d="M966 190 L935 184 L914 316 L946 322 Z M920 181 L907 178 L886 310 L899 313 Z"/>
  </g>
  <g opacity="0.92">
    <path fill="#25292e" d="M439 560 H581 L608 595 V672 L510 725 L412 672 V595 Z"/>
    <path fill="#bec6c3" d="M510 590 L569 635 H546 L510 608 L474 635 H451 Z M510 625 L569 670 H546 L510 643 L474 670 H451 Z"/>
    <path fill="#bec6c3" d="M502 681 H518 V692 H502 Z"/>
    <path fill="#353a3e" d="M92 594 H176 L187 610 L176 628 H92 Z M848 594 H764 L753 610 L764 628 H848 Z"/>
    <path fill="#bfc5c4" d="M106 603 H162 V619 H106 Z M778 603 H836 V619 H778 Z"/>
  </g>
</svg>`);
const atlas = await sharp(`${atlasDir}/bomber.jpg`)
  .composite([{ input: paint }])
  .jpeg({ quality: 95 })
  .toBuffer();
await writeFile(`${atlasDir}/courier-jacket.jpg`, atlas);

// Replace only the embedded base-color image. Appending a new aligned view
// preserves every meshopt offset and inverse bind matrix in the source GLB.
const pad = (bytes, fill = 0) =>
  Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, fill)]);
for (const suffix of ["", "-lo", "-m", "-m-lo"]) {
  const input = await readFile(`${models}/outer-bomber${suffix}.glb`);
  const jsonLength = input.readUInt32LE(12);
  const json = JSON.parse(input.toString("utf8", 20, 20 + jsonLength));
  const bin = input.subarray(28 + jsonLength);
  const texture = await sharp(atlas)
    .resize(suffix.endsWith("-lo") ? 512 : 1024)
    .webp({ quality: 88 })
    .toBuffer();
  const image = json.images[0];
  const view = json.bufferViews[image.bufferView];
  image.name = "courier-jacket";
  view.byteOffset = bin.length;
  view.byteLength = texture.length;
  const bytes = pad(Buffer.concat([bin, texture]));
  json.buffers[0].byteLength = bytes.length;
  const description = pad(Buffer.from(JSON.stringify(json)), 0x20);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + description.length + bytes.length, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(description.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bytes.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  await writeFile(
    `${models}/outer-courier-jacket${suffix}.glb`,
    Buffer.concat([header, jsonHeader, description, binHeader, bytes]),
  );
}
