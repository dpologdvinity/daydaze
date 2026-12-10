// Far-detail twin helper: keeps about <target> triangles of a GLB's alpha-cut
// (leaf) primitives and enlarges each kept triangle about its centroid, with its
// UVs unchanged, so fewer, bigger leaf cards still fill the crown.
// Usage: node thin_leaves.mjs <in.glb> <out.glb> <target_leaf_triangles>
// Needs @gltf-transform/core.
import { NodeIO } from "@gltf-transform/core";

const [inp, out, targetArg] = process.argv.slice(2);
const target = Number(targetArg);
const io = new NodeIO();
const doc = await io.read(inp);
for (const mesh of doc.getRoot().listMeshes())
  for (const p of mesh.listPrimitives()) {
    if (p.getMaterial().getAlphaMode() !== "MASK") continue;
    const idx = p.getIndices().getArray();
    const tris = idx.length / 3;
    const k = Math.max(1, Math.round(tris / target));
    const grow = Math.sqrt(k) * 0.85; // slightly under full to leave some sky through the crown
    const names = ["POSITION", "NORMAL", "TEXCOORD_0"];
    const src = names.map((n) => p.getAttribute(n));
    const dst = src.map((a) => []);
    let kept = 0;
    for (let t = 0; t < tris; t += k) {
      const ids = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]];
      const pos = ids.map((i) => src[0].getElement(i, [0, 0, 0]));
      const c = [0, 1, 2].map((a) => (pos[0][a] + pos[1][a] + pos[2][a]) / 3);
      ids.forEach((i, v) => {
        names.forEach((n, a) => {
          const e = src[a].getElement(i, n === "TEXCOORD_0" ? [0, 0] : [0, 0, 0]);
          dst[a].push(...(n === "POSITION" ? e.map((x, d) => c[d] + (x - c[d]) * grow) : e));
        });
      });
      kept++;
    }
    names.forEach((n, a) => src[a].setArray(new Float32Array(dst[a])));
    p.getIndices().setArray(new Uint32Array(Array.from({ length: kept * 3 }, (_, i) => i)));
  }
await io.write(out, doc);
