// Normalizes a downloaded tree GLB for CityTrees.tsx: Y-up, trunk base at the
// origin, a chosen height in meters, leaf materials alpha-cut (MASK 0.5) and
// double-sided and matte, leaf normals pointing out of the crown (so a card
// never goes dark on its back), and only the vertex data the game uses.
// Usage: node normalize_tree.mjs <in.glb> <out.glb> <height_m> <ground_frac>
//   ground_frac: fraction of the model's height above its lowest point that is
//   taken as ground level (buries root flares and spreading roots).
// Needs @gltf-transform/core. Input is untrusted data: this only reads it.
import { NodeIO } from "@gltf-transform/core";

const [inp, out, heightArg, groundArg] = process.argv.slice(2);
const targetH = Number(heightArg);
const groundFrac = Number(groundArg);
const doc = await new NodeIO().read(inp);
const root = doc.getRoot();
const scene = root.listScenes()[0];

/** World-space vertices of a primitive, as [x, y, z] triples. */
function worldVerts(node, prim) {
  const m = node.getWorldMatrix();
  const pos = prim.getAttribute("POSITION");
  const v = [];
  for (let i = 0; i < pos.getCount(); i++) {
    const [x, y, z] = pos.getElement(i, [0, 0, 0]);
    v.push([
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    ]);
  }
  return v;
}

const isLeaf = (mat) => mat.getAlphaMode() !== "OPAQUE";
let minY = Infinity, maxY = -Infinity;
const bark = [];
const leaves = [];
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  for (const prim of mesh.listPrimitives()) {
    const verts = worldVerts(node, prim);
    for (const [, y] of verts) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    (isLeaf(prim.getMaterial()) ? leaves : bark).push({ node, prim, verts });
  }
}
const H = maxY - minY;
const groundY = minY + groundFrac * H;
// trunk center: mean x/z of the bark vertices in the lowest slice above ground
const base = bark.flatMap((b) => b.verts).filter(([, y]) => y >= groundY && y < groundY + 0.04 * H);
const cx = base.reduce((s, v) => s + v[0], 0) / base.length;
const cz = base.reduce((s, v) => s + v[2], 0) / base.length;
const s = targetH / (maxY - groundY);

// crown center, for outward leaf normals (world space, before scaling)
const lv = leaves.flatMap((l) => l.verts);
const crown = [0, 1, 2].map((k) => lv.reduce((a, v) => a + v[k], 0) / lv.length);
crown[1] = groundY + 0.35 * (maxY - groundY) + 0.25 * (maxY - groundY); // a bit above the leaf mass's low edge

// leaf normals: from the crown center out, leaned upward so tops catch the sun
for (const { node, prim, verts } of leaves) {
  const m = node.getWorldMatrix();
  const n = prim.getAttribute("NORMAL");
  // world -> local rotation is the inverse of the (rotation*uniform scale) part; use transpose/scale^2
  const sc2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2];
  for (let i = 0; i < verts.length; i++) {
    let d = [verts[i][0] - crown[0], verts[i][1] - crown[1], verts[i][2] - crown[2]];
    const l = Math.hypot(...d) || 1;
    d = d.map((c) => c / l);
    d[1] += 0.25;
    const l2 = Math.hypot(...d);
    d = d.map((c) => c / l2);
    // local = R^T d  (columns of m are the scaled axes)
    const lx = (m[0] * d[0] + m[1] * d[1] + m[2] * d[2]) / sc2;
    const ly = (m[4] * d[0] + m[5] * d[1] + m[6] * d[2]) / sc2;
    const lz = (m[8] * d[0] + m[9] * d[1] + m[10] * d[2]) / sc2;
    const ll = Math.hypot(lx, ly, lz) || 1;
    n.setElement(i, [lx / ll, ly / ll, lz / ll]);
  }
}

// vertex data the game uses; matte materials; leaf materials alpha-cut
for (const mesh of root.listMeshes())
  for (const prim of mesh.listPrimitives())
    for (const sem of prim.listSemantics())
      if (!["POSITION", "NORMAL", "TEXCOORD_0"].includes(sem)) prim.setAttribute(sem, null);
for (const mat of root.listMaterials()) {
  const leaf = isLeaf(mat);
  mat.setMetallicFactor(0).setRoughnessFactor(0.95);
  mat.setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
  mat.setEmissiveFactor([0, 0, 0]);
  if (leaf) {
    mat.setNormalTexture(null);
    mat.setAlphaMode("MASK").setAlphaCutoff(0.5).setDoubleSided(true);
    if (!mat.getName().startsWith("Leaves")) mat.setName(`Leaves_${mat.getName()}`);
  } else mat.setDoubleSided(false);
}
for (const ext of root.listExtensionsUsed()) ext.dispose();

// wrap the scene: p' = s * p + t puts the trunk base at the origin
const wrap = doc.createNode("Tree").setScale([s, s, s]).setTranslation([-s * cx, -s * groundY, -s * cz]);
for (const child of scene.listChildren()) { scene.removeChild(child); wrap.addChild(child); }
scene.addChild(wrap);
await new NodeIO().write(out, doc);
console.log(`${out}: height ${(H * s).toFixed(1)} m raw, above ground ${targetH} m, scale ${s.toFixed(4)}, crown ${crown.map((c) => c.toFixed(1))}`);
