// Cuts one tileable section out of the long hedge download (Ingenuitee, node
// Object_2; the beige slab it stands on is dropped) for the street's hedge
// furniture: keeps the triangles whose x lies inside a window, centers it,
// grounds it, and scales it to a length, height and depth in meters.
// Usage: node crop_hedge.mjs <in.glb> <out.glb> <window_start_x> <window_len_src> <length_m> <height_m> <depth_m>
// Needs @gltf-transform/core. The input is untrusted data and is only read.
import { NodeIO } from "@gltf-transform/core";

const [inp, out, startArg, lenArg, lengthArg, heightArg, depthArg] = process.argv.slice(2);
const [x0, srcLen, length, height, depth] = [startArg, lenArg, lengthArg, heightArg, depthArg].map(Number);
const doc = await new NodeIO().read(inp);
const root = doc.getRoot();
for (const node of root.listNodes()) if (node.getMesh() && node.getName() !== "Object_2") node.setMesh(null);
for (const mesh of root.listMeshes()) if (mesh.listParents().every((p) => p.propertyType !== "Node")) mesh.dispose();
const node = root.listNodes().find((n) => n.getMesh());
const prim = node.getMesh().listPrimitives()[0];
const m = node.getWorldMatrix();
const names = ["POSITION", "NORMAL", "TEXCOORD_0"];
const src = names.map((n) => prim.getAttribute(n));
const idx = prim.getIndices().getArray();
/** World-space position of vertex i. */
const world = (i) => {
  const [x, y, z] = src[0].getElement(i, [0, 0, 0]);
  return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
};
const keep = new Map();
const tris = [];
for (let t = 0; t < idx.length; t += 3) {
  const ids = [idx[t], idx[t + 1], idx[t + 2]];
  if (!ids.every((i) => { const x = world(i)[0]; return x >= x0 && x <= x0 + srcLen; })) continue;
  for (const i of ids) if (!keep.has(i)) keep.set(i, keep.size);
  tris.push(...ids.map((i) => keep.get(i)));
}
const verts = [...keep.keys()].map(world);
const mn = [0, 1, 2].map((k) => Math.min(...verts.map((v) => v[k])));
const mx = [0, 1, 2].map((k) => Math.max(...verts.map((v) => v[k])));
const sx = length / (mx[0] - mn[0]), sy = height / (mx[1] - mn[1]), sz = depth / (mx[2] - mn[2]);
const pos = [], nor = [], uv = [];
for (const [i] of keep) {
  const w = world(i);
  pos.push((w[0] - (mn[0] + mx[0]) / 2) * sx, (w[1] - mn[1]) * sy, (w[2] - (mn[2] + mx[2]) / 2) * sz);
  // normals of the (rotation-free) world transform, squashed like the hedge
  const [a, b, c] = src[1].getElement(i, [0, 0, 0]);
  const nx = (m[0] * a + m[4] * b + m[8] * c) / sx, ny = (m[1] * a + m[5] * b + m[9] * c) / sy, nz = (m[2] * a + m[6] * b + m[10] * c) / sz;
  const l = Math.hypot(nx, ny, nz) || 1;
  nor.push(nx / l, ny / l, nz / l);
  uv.push(...src[2].getElement(i, [0, 0]));
}
// fresh accessors: the download's are interleaved and would keep their old layout
const acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(root.listBuffers()[0]);
prim.setAttribute("POSITION", acc("VEC3", new Float32Array(pos)));
prim.setAttribute("NORMAL", acc("VEC3", new Float32Array(nor)));
prim.setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(uv)));
prim.setIndices(acc("SCALAR", new Uint32Array(tris)));
node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
const mat = prim.getMaterial();
mat.setMetallicFactor(0).setRoughnessFactor(0.95).setMetallicRoughnessTexture(null).setDoubleSided(true);
console.log(`${out}: ${tris.length / 3} tris, ${length}x${height}x${depth} m, source x ${mn[0].toFixed(2)}..${mx[0].toFixed(2)}`);
await new NodeIO().write(out, doc);
