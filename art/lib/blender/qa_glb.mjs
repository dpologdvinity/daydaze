// Headless QA for an optimized GLB, using the same loader stack as the game
// (three GLTFLoader + MeshoptDecoder) in plain Node. Usage:
//   node art/lib/blender/qa_glb.mjs <file.glb> [--max-tris 8000] [--max-materials 4]
//        [--max-draws 8] [--max-tex 2048] [--max-vram-mb 48] [--no-ground] [--json]
// Reports triangles, draw calls, textures + VRAM estimate, world bounding box
// (meters), grounding/orientation, missing UVs, NaN/degenerate triangles,
// non-power-of-two textures and flat normal maps. Exit code 1 on any failure.
import { readFileSync } from "node:fs";
import process from "node:process";
import sharp from "sharp";
import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--") && !/^\d+$/.test(a));
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : dflt;
};
if (!file) {
  console.error("usage: qa_glb.mjs <file.glb> [--max-tris N] [--max-materials N] ...");
  process.exit(2);
}
const budget = {
  tris: opt("max-tris", 8000), // hero prop: <= 8k tris
  materials: opt("max-materials", 4),
  draws: opt("max-draws", 8),
  tex: opt("max-tex", 2048),
  vramMb: opt("max-vram-mb", 48),
};

globalThis.self ??= globalThis; // GLTFLoader reads self.URL
// Node has no DOM: decode textures with sharp instead of the browser, and keep
// per-channel stats so a flat normal map can be detected.
globalThis.createImageBitmap = async (blob) => {
  const img = sharp(Buffer.from(await blob.arrayBuffer()));
  const meta = await img.metadata();
  const stats = await img.stats();
  return { width: meta.width, height: meta.height, close() {}, stdev: stats.channels.map((c) => c.stdev) };
};

const bytes = readFileSync(file);
const gltf = await new GLTFLoader()
  .setMeshoptDecoder(MeshoptDecoder)
  .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
gltf.scene.updateMatrixWorld(true);

const fails = [];
const warns = [];
const materials = new Set();
const textures = new Map(); // texture -> role
let tris = 0;
let draws = 0;
let degenerate = 0;
let nanCount = 0;
let missingUv = 0;
const box = new THREE.Box3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  const geo = o.geometry;
  const pos = geo.attributes.position;
  const index = geo.index;
  const triCount = (index ? index.count : pos.count) / 3;
  tris += o.isInstancedMesh ? triCount * o.count : triCount;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  draws += geo.groups.length > 1 ? geo.groups.length : 1;
  for (const m of mats) {
    materials.add(m);
    for (const [slot, role] of [["map", "base"], ["normalMap", "normal"], ["aoMap", "orm"], ["metalnessMap", "orm"], ["emissiveMap", "emit"]]) {
      if (m[slot]) textures.set(m[slot], role);
    }
  }
  if (!geo.attributes.uv && mats.some((m) => m.map || m.normalMap)) missingUv++;
  const uv = geo.attributes.uv;
  if (uv) for (let i = 0; i < uv.count; i++) if (!Number.isFinite(uv.getX(i) + uv.getY(i))) { nanCount++; break; }
  for (let t = 0; t < triCount; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0);
    b.fromBufferAttribute(pos, i1);
    c.fromBufferAttribute(pos, i2);
    if (![a, b, c].every((v) => Number.isFinite(v.x + v.y + v.z))) { nanCount++; continue; }
    if (b.sub(a).cross(c.sub(a)).length() < 1e-10) degenerate++;
  }
  box.union(new THREE.Box3().setFromObject(o));
});

const size = box.getSize(new THREE.Vector3());
let vramBytes = 0;
const texReport = [];
for (const [tex, role] of textures) {
  const { width: w, height: h, stdev } = tex.image;
  vramBytes += w * h * 4 * (4 / 3); // RGBA8 + mip chain
  const npot = (n) => (n & (n - 1)) !== 0;
  texReport.push(`${role} ${w}x${h}`);
  if (npot(w) || npot(h)) fails.push(`non-power-of-two texture ${role} ${w}x${h}`);
  if (Math.max(w, h) > budget.tex) fails.push(`texture ${role} ${w}x${h} exceeds ${budget.tex}`);
  if (role === "normal" && stdev && Math.max(stdev[0], stdev[1]) < 3) fails.push(`flat normal map (R/G stdev ${stdev[0].toFixed(1)}/${stdev[1].toFixed(1)} of 255)`);
}
const vramMb = vramBytes / 1048576;
const grounded = Math.abs(box.min.y) < 0.02;
if (size.z > size.y * 2 && size.z > size.x) warns.push("longest axis is Z, taller than high: possibly exported Z-up");
if (!grounded && !args.includes("--no-ground")) warns.push(`bottom of bbox at y=${box.min.y.toFixed(3)} (not on the ground)`);
if (size.length() < 0.02 || size.length() > 50) fails.push(`bbox diagonal ${size.length().toFixed(3)} m is not a plausible prop size`);
if (tris > budget.tris) fails.push(`${tris} tris > ${budget.tris}`);
if (materials.size > budget.materials) fails.push(`${materials.size} materials > ${budget.materials}`);
if (draws > budget.draws) fails.push(`${draws} draw calls > ${budget.draws}`);
if (vramMb > budget.vramMb) fails.push(`VRAM ${vramMb.toFixed(1)} MB > ${budget.vramMb} (a 1024 px map is 5.6 MB, 2048 px is 22 MB: use 1024 for base+normal+ORM, 2048 only with at most 2 textures)`);
if (missingUv) fails.push(`${missingUv} textured mesh(es) without UVs`);
if (nanCount) fails.push(`${nanCount} NaN vertex/UV values`);
if (degenerate) fails.push(`${degenerate} degenerate triangles`);

const report = {
  file, kb: +(bytes.length / 1024).toFixed(1), tris, draws, materials: materials.size,
  textures: texReport, vramMb: +vramMb.toFixed(2),
  bboxMeters: [size.x, size.y, size.z].map((v) => +v.toFixed(3)), grounded,
  degenerate, nan: nanCount, missingUv, warnings: warns, failures: fails,
};
console.log(args.includes("--json") ? JSON.stringify(report) : JSON.stringify(report, null, 2));
console.log(fails.length ? `QA FAIL: ${fails.length} problem(s)` : "QA PASS");
process.exit(fails.length ? 1 : 0);
