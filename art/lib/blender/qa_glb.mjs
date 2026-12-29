// Headless QA for an optimized GLB, using the same loader stack as the game
// (three GLTFLoader + MeshoptDecoder) in plain Node. Usage:
//   node art/lib/blender/qa_glb.mjs <file.glb> [--max-tris 16000] [--max-materials 4]
//        [--max-draws 8] [--max-tex 2048] [--max-vram-mb 48] [--max-file-mb 64] [--max-bones N] [--long-axis Y|X|Z|any] [--no-ground] [--json]
//        [--scene] [--expect-nodes a,b,child:parent] [--expect-tree tree.json]
// --scene: limits for a whole room instead of one prop (250 draws, 600k tris, 40 materials, 96 MB VRAM, 1024 px maps) unless a --max-* flag
//   overrides them; --max-draws etc. still win. The report adds the node tree (names, parents, translation, rotation, scale), the
//   instancing numbers (instanced nodes, draws saved) and distinct (geometry, material) pairs. Failures name the texture or material.
// --expect-nodes: fail when a named node is missing; "child:parent" also fails when its parent differs (articulated props: gltf-transform
//   quantization can rewrite leaf-node transforms and a join can drop names). --expect-tree: JSON {name: {parent?, translation?, rotation?}}
//   compared to the file within 2 mm / 0.5 degrees.
// Reports triangles, draw calls, textures + VRAM estimate, world bounding box
// (meters), grounding/orientation, missing UVs, NaN/degenerate triangles,
// non-power-of-two textures and flat normal maps. Rigs: skins, joint count (--max-bones N fails above it), animation
// count, max joint influences per vertex, unweighted vertices, skin weights not summing to ~1, NaN weights. Exit code 1 on a QA failure, 2 on bad arguments or an unparseable file.
import { readFileSync, statSync } from "node:fs";
import process from "node:process";
import sharp from "sharp";
import * as THREE from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Exit codes: 0 pass, 1 QA FAIL (the asset is bad), 2 usage error or unparseable input.
const USAGE =
  "usage: qa_glb.mjs <file.glb> [--max-tris N] [--max-materials N] [--max-draws N] [--max-tex N] [--max-vram-mb N] [--max-file-mb N] [--max-bones N] [--long-axis Y|X|Z|any] [--no-ground] [--json] [--scene] [--expect-nodes a,b,child:parent] [--expect-tree tree.json]";
const NUMERIC = ["max-tris", "max-materials", "max-draws", "max-tex", "max-vram-mb", "max-file-mb", "max-bones"];
const FLAGS = ["no-ground", "json", "scene"];
const AXES = ["x", "y", "z", "any"];
/** Strip ESC, C0/C1 controls and newlines so a hostile file or node name cannot forge output or drive the terminal. */
// eslint-disable-next-line no-control-regex
const printable = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, "?");
/** Mirrors THREE.PropertyBinding.sanitizeNodeName: GLTFLoader renames nodes this way, so expected names must too. */
const sanitize = (s) => String(s).replace(/\s/g, "_").replace(/[[\].:/]/g, "");

const usage = (msg) => {
  console.error(`${printable(msg)}\n${USAGE}`);
  process.exit(2);
};

const args = process.argv.slice(2);
const values = new Map();
const positional = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (!a.startsWith("--")) positional.push(a);
  else if (FLAGS.includes(a.slice(2))) continue;
  else if (NUMERIC.includes(a.slice(2))) {
    const n = Number(args[i + 1]);
    if (args[i + 1] === undefined || !Number.isFinite(n) || n <= 0) usage(`${a} needs a positive number, got ${args[i + 1]}`);
    values.set(a.slice(2), n);
    i++;
  } else if (a === "--expect-nodes" || a === "--expect-tree") {
    if (args[i + 1] === undefined || args[i + 1].startsWith("--")) usage(`${a} needs a value`);
    values.set(a.slice(2), args[i + 1]);
    i++;
  } else if (a === "--long-axis") {
    const v = String(args[i + 1]).toLowerCase();
    if (!AXES.includes(v)) usage(`--long-axis needs Y, X, Z or any, got ${args[i + 1]}`);
    values.set("long-axis", v);
    i++;
  } else usage(`unknown option ${a}`);
}
if (positional.length !== 1) usage("expected exactly one GLB file");
const file = positional[0];
const opt = (name, dflt) => values.get(name) ?? dflt;
const sceneMode = args.includes("--scene");
const S = sceneMode ? { tris: 600000, materials: 40, draws: 250, tex: 1024, vram: 96 } : { tris: 16000, materials: 4, draws: 8, tex: 2048, vram: 48 };
const budget = {
  tris: opt("max-tris", S.tris), // hero prop: <= 16k tris; scene (a room): 600k
  materials: opt("max-materials", S.materials),
  draws: opt("max-draws", S.draws),
  tex: opt("max-tex", S.tex),
  vramMb: opt("max-vram-mb", S.vram),
  fileMb: opt("max-file-mb", 64),
  bones: opt("max-bones", Infinity),
};
// Decode-bomb guards, checked on the GLB's JSON before any decoding.
const MAX_ACCESSORS = 20000;
const MAX_MESHOPT_BYTES = 512 * 1048576;
const cannotParse = (why) => {
  console.error(`QA FAIL: cannot parse ${printable(file)}: ${printable(why)}`);
  process.exit(2);
};

/** Read the GLB header and JSON chunk and enforce the count caps. */
function preflight(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error("not a GLB (bad magic or too short)");
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a || 20 + jsonLen > buf.length) throw new Error("missing or truncated JSON chunk");
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  if ((json.accessors ?? []).length > MAX_ACCESSORS) throw new Error(`more than ${MAX_ACCESSORS} accessors`);
  let meshopt = 0;
  for (const v of json.bufferViews ?? []) {
    const m = v.extensions?.EXT_meshopt_compression;
    if (m) meshopt += Number(m.count) * Number(m.byteStride);
  }
  if (!(meshopt <= MAX_MESHOPT_BYTES)) throw new Error(`meshopt output would exceed ${MAX_MESHOPT_BYTES >> 20} MB`);
}

globalThis.self ??= globalThis; // GLTFLoader reads self.URL
// Node has no DOM: decode textures with sharp instead of the browser, and keep
// per-channel stats so a flat normal map can be detected.
globalThis.createImageBitmap = async (blob) => {
  const img = sharp(Buffer.from(await blob.arrayBuffer()));
  const meta = await img.metadata();
  const stats = await img.stats();
  return { width: meta.width, height: meta.height, close() {}, stdev: stats.channels.map((c) => c.stdev) };
};

let bytes;
let gltf;
try {
  if (statSync(file).size > budget.fileMb * 1048576) throw new Error(`file larger than ${budget.fileMb} MB (--max-file-mb)`);
  bytes = readFileSync(file);
  preflight(bytes);
  gltf = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), "");
} catch (err) {
  cannotParse(err instanceof Error ? err.message : String(err));
}

let rawRig = { unweightedVertices: 0, badWeightSums: 0, nanWeights: 0, maxInfluences: 0 };
try {
  rawRig = await rawWeightStats();
  analyze();
} catch (err) {
  console.error(`QA FAIL: internal error: ${printable(err instanceof Error ? err.message : err)}`);
  process.exit(2);
}

/**
 * Visit every row of one VEC4 accessor straight from the file bytes, calling fn(x, y, z, w) (normalized ints scaled to 0..1),
 * without building any per-vertex array (a 512 MB meshopt file can hold tens of millions of rows).
 * GLTFLoader renormalizes skin weights in place on load, which would hide a file whose weights do not sum to 1, so the
 * loader's accessors cannot be used. Handles the GLB BIN chunk, plain and EXT_meshopt_compression buffer views, FLOAT and
 * normalized UNSIGNED_BYTE/SHORT. Returns false for anything else (sparse accessors, external buffers, out-of-range data).
 */
async function forEachVec4(json, bin, idx, fn) {
  const acc = json.accessors?.[idx];
  const view = acc && json.bufferViews?.[acc.bufferView];
  if (!acc || !view || acc.sparse || acc.type !== "VEC4") return false;
  const size = { 5126: 4, 5121: 1, 5123: 2 }[acc.componentType];
  if (!size) return false;
  let src;
  let stride = view.byteStride ?? size * 4;
  const mo = view.extensions?.EXT_meshopt_compression;
  if (mo) {
    await MeshoptDecoder.ready;
    src = new Uint8Array(mo.count * mo.byteStride);
    MeshoptDecoder.decodeGltfBuffer(src, mo.count, mo.byteStride, bin.subarray(mo.byteOffset ?? 0, (mo.byteOffset ?? 0) + mo.byteLength), mo.mode, mo.filter ?? "NONE");
    stride = mo.byteStride;
  } else {
    if (view.buffer !== 0) return false;
    src = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
  }
  const base = acc.byteOffset ?? 0;
  if (!Number.isInteger(acc.count) || acc.count < 0 || base + (acc.count - 1) * stride + 4 * size > src.byteLength) return false; // would read past the view
  const dv = new DataView(src.buffer, src.byteOffset, src.byteLength);
  const get = acc.componentType === 5126 ? (o) => dv.getFloat32(o, true) : acc.componentType === 5121 ? (o) => dv.getUint8(o) / 255 : (o) => dv.getUint16(o, true) / 65535;
  for (let i = 0, o = base; i < acc.count; i++, o += stride) fn(get(o), get(o + size), get(o + 2 * size), get(o + 3 * size));
  return true;
}

/** Skin weights as stored in the file: NaN, unweighted vertices, sums away from 1 and the most influences per vertex (streamed, O(1) memory). */
async function rawWeightStats() {
  const out = { unweightedVertices: 0, badWeightSums: 0, nanWeights: 0, maxInfluences: 0 };
  const jsonLen = bytes.readUInt32LE(12);
  const binHead = 20 + jsonLen;
  const bin = binHead + 8 <= bytes.length ? bytes.subarray(binHead + 8, binHead + 8 + bytes.readUInt32LE(binHead)) : new Uint8Array(0);
  const seen = new Set();
  const visit = (a, b, c, d) => {
    if (!(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && Number.isFinite(d))) { out.nanWeights++; return; }
    const sum = a + b + c + d;
    const inf = (a > 1e-4) + (b > 1e-4) + (c > 1e-4) + (d > 1e-4);
    if (inf > out.maxInfluences) out.maxInfluences = inf;
    if (sum < 1e-4) out.unweightedVertices++;
    else if (Math.abs(sum - 1) > 0.03) out.badWeightSums++; // 8-bit quantization alone stays well under 0.03
  };
  for (const mesh of gltf.parser.json.meshes ?? []) {
    for (const prim of mesh.primitives ?? []) {
      for (const [name, idx] of Object.entries(prim.attributes ?? {})) {
        if (!name.startsWith("WEIGHTS_") || seen.has(idx)) continue;
        seen.add(idx);
        await forEachVec4(gltf.parser.json, bin, idx, visit);
      }
    }
  }
  return out;
}

/** --expect-nodes as [name, parent|undefined] pairs: a JSON array (["a", "b:c"] or [["b","c"]]), a JSON object {child: parent|null}, or "a,b,child:parent". */
function parseExpectNodes(raw) {
  const t = raw.trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    let v;
    try { v = JSON.parse(t); } catch (err) { usage(`--expect-nodes: bad JSON: ${err.message}`); }
    if (Array.isArray(v)) {
      return v.map((e) => {
        if (typeof e === "string") return [e, undefined];
        if (Array.isArray(e) && e.length >= 1 && e.length <= 2 && typeof e[0] === "string") return [e[0], e[1] ?? undefined];
        return usage("--expect-nodes: array entries must be a name or [name, parent]");
      });
    }
    if (v === null || typeof v !== "object") usage("--expect-nodes: JSON must be an array or object");
    return Object.entries(v).map(([k, p]) => [k, p ?? undefined]);
  }
  return t.split(",").filter(Boolean).map((spec) => { const [name, parent] = spec.split(":"); return [name, parent]; });
}

/** --expect-nodes / --expect-tree: parts and parents must survive export and quantization (see the header). */
function checkNodes(nodes, fails) {
  const byName = new Map(nodes.map((n) => [n.name, n]));
  for (const [rawName, rawParent] of parseExpectNodes(values.get("expect-nodes") ?? "")) {
    const name = sanitize(rawName);
    const n = byName.get(name);
    if (!n) fails.push(`expected node ${printable(name)} is missing (a join or flatten dropped the part?)`);
    else if (rawParent !== undefined && n.parent !== sanitize(rawParent)) fails.push(`node ${printable(name)} has parent ${n.parent ?? "(scene root)"}, expected ${printable(sanitize(rawParent))}`);
  }
  const treeFile = values.get("expect-tree");
  if (!treeFile) return;
  let tree;
  try { tree = JSON.parse(readFileSync(treeFile, "utf8")); } catch (err) { usage(`--expect-tree: cannot read ${treeFile}: ${err.message}`); }
  if (tree === null || typeof tree !== "object" || Array.isArray(tree)) usage("--expect-tree: JSON must be an object of {name: {parent?, translation?, rotation?}}");
  const vec = (v, len) => Array.isArray(v) && v.length === len && v.every(Number.isFinite);
  for (const [rawName, want] of Object.entries(tree)) {
    if (want === null || typeof want !== "object" || Array.isArray(want)) usage(`--expect-tree: entry ${printable(rawName)} must be an object`);
    if (want.translation !== undefined && !vec(want.translation, 3)) usage(`--expect-tree: ${printable(rawName)}.translation must be an array of 3 numbers`);
    if (want.rotation !== undefined && !vec(want.rotation, 4)) usage(`--expect-tree: ${printable(rawName)}.rotation must be an array of 4 numbers`);
    if (want.parent !== undefined && want.parent !== null && typeof want.parent !== "string") usage(`--expect-tree: ${printable(rawName)}.parent must be a string`);
    const name = sanitize(rawName);
    const n = byName.get(name);
    if (!n) { fails.push(`expected node ${printable(name)} is missing`); continue; }
    if (want.parent !== undefined && n.parent !== (want.parent === null ? null : sanitize(want.parent))) fails.push(`node ${printable(name)} has parent ${n.parent ?? "(scene root)"}, expected ${printable(want.parent === null ? "(scene root)" : sanitize(want.parent))}`);
    if (want.translation && want.translation.some((v, i) => Math.abs(v - n.translation[i]) > 0.002)) fails.push(`node ${printable(name)} translation [${n.translation}] differs from expected [${want.translation}] (quantization rewrote it?)`);
    if (want.rotation) {
      const dot = Math.abs(want.rotation.reduce((acc, v, i) => acc + v * n.rotation[i], 0)); // |q.q'| = cos(angle/2)
      if (dot < Math.cos((0.5 * Math.PI) / 360)) fails.push(`node ${printable(name)} rotation [${n.rotation}] differs from expected [${want.rotation}]`);
    }
  }
}

/** Walk the loaded scene once, collect every metric, apply the budget checks, print the report and exit 0 (pass) or 1 (fail). */
function analyze() {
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
const rig = { skinnedMeshes: 0, joints: 0, animations: gltf.animations.length, maxInfluences: 0, unweightedVertices: 0, badWeightSums: 0, nanWeights: 0, badJointIndices: 0 };
const skeletons = new Set();
const box = new THREE.Box3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();

const round = (v) => +v.toFixed(5);
const nodes = []; // reported (capped at 2000)
const allNodes = []; // every node, so --expect-nodes never misses a real node past the cap
const matNames = new Map(); // texture -> names of the materials using it (failure messages name them)
let instancedNodes = 0;
let drawsSaved = 0;
const pairs = new Set();
gltf.scene.traverse((o) => {
  if (o !== gltf.scene) {
    const entry = {
      name: printable(o.name), parent: o.parent === gltf.scene || !o.parent ? null : printable(o.parent.name),
      translation: o.position.toArray().map(round), rotation: o.quaternion.toArray().map(round), scale: o.scale.toArray().map(round),
    };
    allNodes.push(entry);
    if (nodes.length < 2000) nodes.push(entry);
  }
  if (!o.isMesh) return;
  if (o.isInstancedMesh) { instancedNodes++; drawsSaved += o.count - 1; }
  const geo = o.geometry;
  const pos = geo.attributes.position;
  const index = geo.index;
  const triCount = (index ? index.count : pos.count) / 3;
  tris += o.isInstancedMesh ? triCount * o.count : triCount;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  draws += geo.groups.length > 1 ? geo.groups.length : 1;
  for (const m of mats) {
    materials.add(m);
    pairs.add(`${geo.uuid}/${m.uuid}`);
    for (const [slot, role] of [["map", "base"], ["normalMap", "normal"], ["aoMap", "orm"], ["metalnessMap", "orm"], ["emissiveMap", "emit"]]) {
      if (m[slot]) {
        textures.set(m[slot], role);
        matNames.set(m[slot], [...new Set([...(matNames.get(m[slot]) ?? []), printable(m.name || "(unnamed)")])]);
      }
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
  const badBefore = rig.badJointIndices;
  if (o.isSkinnedMesh) checkSkin(o, geo);
  if (rig.badJointIndices > badBefore) {
    // Box3.setFromObject throws on a joint index with no bone: use the bind-pose geometry box so the real failure is reported.
    geo.computeBoundingBox();
    box.union(geo.boundingBox.clone().applyMatrix4(o.matrixWorld));
  } else box.union(new THREE.Box3().setFromObject(o));
});
rig.joints = Math.max(0, ...[...skeletons].map((sk) => sk.bones.length));
Object.assign(rig, rawRig);

/** Joint indices must point into the skeleton (checked on the loaded geometry; weights are checked raw, see rawWeightStats). */
function checkSkin(o, geo) {
  rig.skinnedMeshes++;
  skeletons.add(o.skeleton);
  const w = geo.attributes.skinWeight;
  const j = geo.attributes.skinIndex;
  if (!w || !j) return;
  const nJoints = o.skeleton.bones.length;
  for (let i = 0; i < j.count; i++) {
    const idx = [j.getX(i), j.getY(i), j.getZ(i), j.getW(i)];
    if (idx.some((k, n) => w.getComponent(i, n) > 1e-4 && (k < 0 || k >= nJoints))) rig.badJointIndices++;
  }
}

const size = box.getSize(new THREE.Vector3());
let vramBytes = 0;
const texReport = [];
const texBytes = [];
for (const [tex, role] of textures) {
  const { width: w, height: h, stdev } = tex.image;
  vramBytes += w * h * 4 * (4 / 3); // RGBA8 + mip chain
  const npot = (n) => (n & (n - 1)) !== 0;
  texReport.push(`${role} ${w}x${h}`);
  const who = `${printable(tex.name || "(unnamed)")} used by ${(matNames.get(tex) ?? []).slice(0, 4).join(", ")}`;
  if (npot(w) || npot(h)) fails.push(`non-power-of-two texture ${role} ${w}x${h} [${who}]`);
  if (Math.max(w, h) > budget.tex) fails.push(`texture ${role} ${w}x${h} exceeds ${budget.tex} [${who}]`);
  if (role === "normal" && stdev && Math.max(stdev[0], stdev[1]) < 3) fails.push(`flat normal map (R/G stdev ${stdev[0].toFixed(1)}/${stdev[1].toFixed(1)} of 255) [${who}]`);
  texBytes.push([w * h * 4 * (4 / 3), `${role} ${w}x${h} ${who}`]);
}
const vramMb = vramBytes / 1048576;
const grounded = Math.abs(box.min.y) < 0.02;
// Cars and planes are legitimately long on Z or X: warn only when the caller named the axis the model should be longest on.
const wantAxis = opt("long-axis", "any");
const longest = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z";
if (wantAxis !== "any" && longest !== wantAxis) warns.push(`longest axis is ${longest.toUpperCase()}, expected ${wantAxis.toUpperCase()} (possibly exported with the wrong up axis)`);
if (!grounded && !args.includes("--no-ground")) warns.push(`bottom of bbox at y=${box.min.y.toFixed(3)} (not on the ground)`);
if (size.length() < 0.02 || size.length() > 50) fails.push(`bbox diagonal ${size.length().toFixed(3)} m is not a plausible prop size`);
if (tris > budget.tris) fails.push(`${tris} tris > ${budget.tris}`);
if (materials.size > budget.materials) fails.push(`${materials.size} materials > ${budget.materials} (${[...materials].map((m) => printable(m.name || "(unnamed)")).slice(0, 12).join(", ")}${materials.size > 12 ? ", ..." : ""})`);
if (draws > budget.draws) fails.push(`${draws} draw calls > ${budget.draws}`);
if (vramMb > budget.vramMb) {
  const top = texBytes.sort((x, y) => y[0] - x[0]).slice(0, 3).map(([bytes, label]) => `${label} ${(bytes / 1048576).toFixed(1)} MB`).join("; ");
  fails.push(`VRAM ${vramMb.toFixed(1)} MB > ${budget.vramMb} (a 1024 px map is 5.6 MB, 2048 px is 22 MB: use 1024 for base+normal+ORM, 2048 only with at most 2 textures). Biggest: ${top}`);
}
checkNodes(allNodes, fails);
if (allNodes.length > nodes.length) warns.push(`node cap hit: report lists ${nodes.length} of ${allNodes.length} nodes (expectations were checked against all)`);
if (missingUv) fails.push(`${missingUv} textured mesh(es) without UVs`);
if (nanCount) fails.push(`${nanCount} NaN vertex/UV values`);
if (degenerate) fails.push(`${degenerate} degenerate triangles`);
if (rig.joints > budget.bones) fails.push(`${rig.joints} joints > ${budget.bones} (--max-bones)`);
if (rig.unweightedVertices) fails.push(`${rig.unweightedVertices} skinned vertices have no weights (they collapse to the origin)`);
if (rig.badWeightSums) fails.push(`${rig.badWeightSums} skinned vertices whose weights do not sum to 1`);
if (rig.nanWeights) fails.push(`${rig.nanWeights} NaN skin weights`);
if (rig.badJointIndices) fails.push(`${rig.badJointIndices} skin joint indices out of range`);

const report = {
  file: printable(file), kb: +(bytes.length / 1024).toFixed(1), tris, draws, materials: materials.size,
  textures: texReport, vramMb: +vramMb.toFixed(2),
  bboxMeters: [size.x, size.y, size.z].map((v) => +v.toFixed(3)), grounded,
  degenerate, nan: nanCount, missingUv, rig, warnings: warns, failures: fails,
  scene: sceneMode, distinctDrawPairs: pairs.size, instancedNodes, drawsSavedByInstancing: drawsSaved, nodes,
};
console.log(args.includes("--json") ? JSON.stringify(report) : JSON.stringify(report, null, 2));
console.log(fails.length ? `QA FAIL: ${fails.length} problem(s)` : "QA PASS");
process.exit(fails.length ? 1 : 0);
}
