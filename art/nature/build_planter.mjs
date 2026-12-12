// Builds a planter or window box for the street: the Poly Haven planter box
// (art/nature/.cache/shrubs/planter-orig.glb, CC0) scaled to a size, with
// prepared plant GLBs (art/nature/prepare_shrub.mjs output) set into it.
// Usage: node build_planter.mjs <box.glb> <out.glb> <sx,sy,sz> <file:x:y:z:scale[:yaw]> ...
//   The box keeps its own base on y=0; plant positions are in meters.
// Needs @gltf-transform/{core,extensions,functions}, meshoptimizer. Inputs are only read.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { mergeDocuments } from "@gltf-transform/functions";
import { MeshoptDecoder } from "meshoptimizer";

const [boxFile, outFile, scaleArg, ...placements] = process.argv.slice(2);
const [sx, sy, sz] = scaleArg.split(",").map(Number);
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder });
const doc = await io.read(boxFile);
const root = doc.getRoot();
// keep only the box (its material is the planter's wood), drop the old plants
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const m = node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) {
    if (p.getMaterial().getName() !== "planter_box_01") { mesh.removePrimitive(p); p.dispose(); continue; }
    const pos = p.getAttribute("POSITION");
    for (let i = 0; i < pos.getCount(); i++) {
      const [x, y, z] = pos.getElement(i, [0, 0, 0]);
      pos.setElement(i, [(m[0] * x + m[4] * y + m[8] * z + m[12]) * sx, (m[1] * x + m[5] * y + m[9] * z + m[13]) * sy, (m[2] * x + m[6] * y + m[10] * z + m[14]) * sz]);
    }
  }
  node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
}
// the same texture and detail the other street files use; plants are bare cards
for (const mat of root.listMaterials()) mat.setDoubleSided(false);
const scene = root.listScenes()[0];
for (const spec of placements) {
  const [file, x, y, z, s, yaw = "0"] = spec.split(":");
  const src = await io.read(file);
  const before = new Set(root.listScenes());
  mergeDocuments(doc, src);
  const added = root.listScenes().find((sc) => !before.has(sc));
  const wrap = doc.createNode("Plant").setTranslation([Number(x), Number(y), Number(z)])
    .setScale([Number(s), Number(s), Number(s)])
    .setRotation([0, Math.sin(Number(yaw) / 2), 0, Math.cos(Number(yaw) / 2)]);
  for (const c of added.listChildren()) { added.removeChild(c); wrap.addChild(c); }
  added.dispose();
  scene.addChild(wrap);
}
// the planter box came meshopt-compressed; write it plain, the optimize step compresses again
for (const ext of root.listExtensionsUsed()) if (ext.extensionName === "EXT_meshopt_compression") ext.dispose();
// a GLB holds one buffer: fold the merged documents' buffers into the first
const [b0, ...extra] = root.listBuffers();
for (const a of root.listAccessors()) a.setBuffer(b0);
extra.forEach((b) => b.dispose());
await io.write(outFile, doc);
console.log(`${outFile}: built from ${boxFile.split("/").pop()} with ${placements.length} plants`);
