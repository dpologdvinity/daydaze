// Prepares a downloaded shrub, hedge or planter GLB for the city: Y-up, base on
// the origin (footprint centered), scaled to a height in meters, matte
// double-sided alpha-cut leaf materials, only the vertex data the game uses,
// and two twins cut from it: <out>.glb (near) and <out>-lo.glb (far and the
// low tier), each reduced to a triangle budget.
//
// Usage: node prepare_shrub.mjs <in.glb> <out-base> <height_m> <keep-regex|-> <hi_tris> <lo_tris> [sink_frac]
//   keep-regex: only nodes whose name matches stay (a download that stacks its
//               levels of detail on top of each other keeps one); "-" keeps all.
//   sink_frac:  fraction of the height buried below the origin (hides a root
//               flare or a pot's rim, 0 by default).
// Opaque meshes are simplified with meshoptimizer. Alpha-cut card meshes are
// thinned instead (every k-th triangle kept and grown about its centroid, the
// way art/nature/thin_leaves.mjs does for the trees) because simplifying cards
// eats their edges. Then run gltf-transform optimize (art/nature/real_trees.md
// has the flags) to compress. Needs @gltf-transform/{core,functions},
// meshoptimizer. The input is untrusted data and is only read.
import { NodeIO } from "@gltf-transform/core";
import { flatten, join, prune, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";

const [inp, outBase, heightArg, keepArg, hiArg, loArg, sinkArg = "0"] = process.argv.slice(2);
const targetH = Number(heightArg);
const budgets = { "": Number(hiArg), "-lo": Number(loArg) };
const keep = keepArg === "-" ? null : new RegExp(keepArg);

/** Triangles in a document. */
const trisOf = (doc) =>
  doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
    .reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0);
const isCard = (mat) => mat.getAlphaMode() !== "OPAQUE";

/** Thins a card primitive to about `target` triangles, growing what is kept. */
function thinCards(p, target) {
  const idx = p.getIndices().getArray();
  const tris = idx.length / 3;
  if (tris <= target) return;
  const k = Math.max(1, Math.round(tris / target));
  const grow = Math.sqrt(k) * 0.85;
  const names = ["POSITION", "NORMAL", "TEXCOORD_0"];
  const src = names.map((n) => p.getAttribute(n));
  const dst = names.map(() => []);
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

/** A fresh, normalized document read from the input. */
async function load(io) {
  const doc = await io.read(inp);
  const root = doc.getRoot();
  if (keep)
    for (const node of root.listNodes()) {
      if (node.getMesh() && !keep.test(node.getName())) node.setMesh(null);
    }
  await doc.transform(flatten());
  for (const mesh of root.listMeshes()) if (mesh.listParents().every((p) => p.propertyType !== "Node")) mesh.dispose();
  // world transforms baked into the vertices: flatten() leaves them on nodes
  for (const node of root.listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const pos = p.getAttribute("POSITION");
      const nor = p.getAttribute("NORMAL");
      for (let i = 0; i < pos.getCount(); i++) {
        const [x, y, z] = pos.getElement(i, [0, 0, 0]);
        pos.setElement(i, [
          m[0] * x + m[4] * y + m[8] * z + m[12],
          m[1] * x + m[5] * y + m[9] * z + m[13],
          m[2] * x + m[6] * y + m[10] * z + m[14],
        ]);
        if (nor) {
          const [a, b, c] = nor.getElement(i, [0, 0, 0]);
          const nx = m[0] * a + m[4] * b + m[8] * c;
          const ny = m[1] * a + m[5] * b + m[9] * c;
          const nz = m[2] * a + m[6] * b + m[10] * c;
          const l = Math.hypot(nx, ny, nz) || 1;
          nor.setElement(i, [nx / l, ny / l, nz / l]);
        }
      }
    }
    node.setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  }
  return doc;
}

const io = new NodeIO();
for (const [suffix, target] of Object.entries(budgets)) {
  const doc = await load(io);
  const root = doc.getRoot();
  await doc.transform(prune());
  // matte materials, alpha-cut cards, only the data the game uses
  for (const mesh of root.listMeshes())
    for (const p of mesh.listPrimitives())
      for (const sem of p.listSemantics())
        if (!["POSITION", "NORMAL", "TEXCOORD_0"].includes(sem)) p.setAttribute(sem, null);
  for (const mat of root.listMaterials()) {
    const card = isCard(mat);
    mat.setMetallicFactor(0).setRoughnessFactor(0.92);
    mat.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
    mat.setEmissiveFactor([0, 0, 0]);
    if (card) mat.setAlphaMode("MASK").setAlphaCutoff(0.5).setDoubleSided(true);
    else mat.setDoubleSided(false);
  }
  // bounds, then ground, center and scale into one wrapper node
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const all = root.listMeshes().flatMap((m) => m.listPrimitives());
  for (const p of all) {
    const pos = p.getAttribute("POSITION");
    for (let i = 0; i < pos.getCount(); i++) {
      const e = pos.getElement(i, [0, 0, 0]);
      for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], e[k]); mx[k] = Math.max(mx[k], e[k]); }
    }
  }
  const s = targetH / (mx[1] - mn[1]);
  const wrap = doc.createNode("Shrub").setScale([s, s, s])
    .setTranslation([-s * (mn[0] + mx[0]) / 2, -s * (mn[1] + Number(sinkArg) * (mx[1] - mn[1])), -s * (mn[2] + mx[2]) / 2]);
  const scene = root.listScenes()[0];
  for (const c of scene.listChildren()) { scene.removeChild(c); wrap.addChild(c); }
  scene.addChild(wrap);
  // split the triangle budget over the primitives by their share of the whole
  const total = trisOf(doc);
  const cards = all.filter((p) => isCard(p.getMaterial()));
  const solid = all.filter((p) => !isCard(p.getMaterial()));
  const cardTris = cards.reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
  const cardShare = Math.min(0.7, cardTris / total);
  for (const p of cards) thinCards(p, (target * cardShare * (p.getIndices().getCount() / 3)) / cardTris);
  if (solid.length) {
    const solidTris = solid.reduce((n, p) => n + p.getIndices().getCount() / 3, 0);
    const want = target * (1 - (cards.length ? cardShare : 0));
    await MeshoptSimplifier.ready;
    // edge collapse first, per solid primitive (the cards are thinned apart)
    await doc.transform(weld());
    for (const p of solid) {
      const tris = p.getIndices().getCount() / 3;
      const goal = Math.round(want * (tris / solidTris));
      if (tris <= goal) continue;
      const [idx] = MeshoptSimplifier.simplify(
        new Uint32Array(p.getIndices().getArray()), p.getAttribute("POSITION").getArray(), 3, goal * 3, 0.5, [],
      );
      p.getIndices().setArray(idx);
    }
    // a leafy surface made of open leaf shapes stalls the edge collapse well
    // above the budget; voxel clustering ("sloppy") then finishes the job
    for (const p of solid) {
      const tris = p.getIndices().getCount() / 3;
      const share = tris / solid.reduce((n, q) => n + q.getIndices().getCount() / 3, 0);
      const goal = Math.round(want * share);
      if (tris <= goal * 1.15) continue;
      const pos = p.getAttribute("POSITION").getArray();
      const [idx] = MeshoptSimplifier.simplifySloppy(new Uint32Array(p.getIndices().getArray()), pos, 3, null, goal * 3, 0.5);
      p.getIndices().setArray(idx);
    }
    await doc.transform(weld());
  }
  await doc.transform(join({ keepMeshes: false, keepNamed: false }), prune());
  const out = `${outBase}${suffix}.glb`;
  await io.write(out, doc);
  console.log(`${out}: ${Math.round(trisOf(doc))} tris, scale ${s.toFixed(4)}, source box ${mn.map((v) => v.toFixed(2))} .. ${mx.map((v) => v.toFixed(2))}`);
}
