// Measures exact dequantized world-space bounds for every car and furniture
// cspell:ignore nosemgrep
// GLB under public/models/ (cars, street, park, garden, beach, yards).
// Handles EXT_meshopt_compression and KHR_mesh_quantization via Three.js
// GLTFLoader + MeshoptDecoder, baking node transforms into vertex positions.
// Usage: node scripts/measure-solid-bounds.mjs [--all]
// Prints sizes and Y ranges to stdout (furniture, cars, the procedural jeepney; with
// --all every other GLB in SCAN_DIRS). The numbers feed collision footprints and
// car profiles in src/game/; nothing is written to disk.

import fs from "node:fs";
import path from "node:path";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import {
  FURNITURE_KINDS,
  MODEL_DIR,
} from "../src/game/city/street/furniture.ts";
import { BODY_KEYS, BODY_LENGTH } from "../src/game/driving/bodies.ts";
import {
  JEEPNEY_DARK,
  JEEPNEY_SHELL,
  JEEPNEY_TRIM,
} from "../src/client/city/traffic/carGeometry.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const MODELS_ROOT = path.join(ROOT, "public", "models");
/** Model folders `--all` walks; wheel meshes (by name) are left out of car bounds. */
const SCAN_DIRS = ["cars", "street", "park", "garden", "beach", "yards"];
const WHEEL_MESH_NAMES = new Set(["tyre", "rim"]);
const SHOW_ALL = process.argv.includes("--all");

await MeshoptDecoder.ready;
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

/** Returns an ArrayBuffer copy of a GLB with textures/materials removed so Node skips image decoding. */
function stripTextures(buf) {
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
  delete json.images;
  delete json.textures;
  delete json.samplers;
  delete json.materials;
  if (Array.isArray(json.meshes)) {
    for (const mesh of json.meshes) {
      for (const prim of mesh.primitives ?? []) delete prim.material;
    }
  }
  const dropExt = (list) =>
    Array.isArray(list)
      ? list.filter(
          (e) =>
            e === "EXT_meshopt_compression" || e === "KHR_mesh_quantization",
        )
      : undefined;
  const used = dropExt(json.extensionsUsed);
  const req = dropExt(json.extensionsRequired);
  if (used?.length) json.extensionsUsed = used;
  else delete json.extensionsUsed;
  if (req?.length) json.extensionsRequired = req;
  else delete json.extensionsRequired;

  const rawJson = Buffer.from(JSON.stringify(json), "utf8");
  const pad = (4 - (rawJson.length % 4)) % 4;
  const paddedJson = pad
    ? Buffer.concat([rawJson, Buffer.alloc(pad, 0x20)])
    : rawJson;
  const rest = buf.subarray(20 + jsonLen);
  const totalLen = 12 + 8 + paddedJson.length + rest.length;
  const out = Buffer.allocUnsafe(totalLen);
  buf.copy(out, 0, 0, 12);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(paddedJson.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16); // "JSON"
  paddedJson.copy(out, 20);
  rest.copy(out, 20 + paddedJson.length);
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
}

// nosemgrep -- paths derive from repo-local constants under public/models/ (only --all CLI flag)
const MODELS_REAL_ROOT = fs.realpathSync(MODELS_ROOT);

/** Resolves a model path under `MODELS_ROOT`, rejecting traversal and symlink escapes. */
function resolveModelPath(...segments) {
  const resolved = path.resolve(MODELS_ROOT, ...segments);
  const rel = path.relative(MODELS_ROOT, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Refusing to read outside ${MODELS_ROOT}: ${resolved}`);
  }
  // nosemgrep -- resolved is checked beneath MODELS_ROOT above
  if (fs.existsSync(resolved)) {
    // nosemgrep -- resolved is checked beneath MODELS_ROOT above
    const real = fs.realpathSync(resolved);
    const realRel = path.relative(MODELS_REAL_ROOT, real);
    if (realRel.startsWith("..") || path.isAbsolute(realRel)) {
      throw new Error(
        `Refusing to follow symlink outside ${MODELS_REAL_ROOT}: ${real}`,
      );
    }
    return real;
  }
  return resolved;
}

/** Loads a GLB from disk and parses it with Meshopt decompression enabled. */
function loadGlb(filePath) {
  const safePath = resolveModelPath(filePath);
  // nosemgrep -- safePath is realpath-contained beneath MODELS_REAL_ROOT
  const buf = fs.readFileSync(safePath);
  const ab = stripTextures(buf);
  return new Promise((resolve, reject) => {
    loader.parse(ab, "", resolve, reject);
  });
}

/** Collects world-space vertex positions (x, y, z) from all meshes in a scene. */
function collectVertices(root, skipMeshNames = null) {
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (skipMeshNames && skipMeshNames.has(o.name)) return;
    const pos = o.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
      v.applyMatrix4(o.matrixWorld);
      out.push(v.x, v.y, v.z);
    }
  });
  return out;
}

/** Collects world-space vertices AND triangle-sampled points (every ~0.1 m) for sparse meshes. */
function collectGeometryVertices(geometries) {
  const out = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (const g of geometries) {
    const pos = g.getAttribute("position");
    if (!pos) continue;
    const idx = g.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.set(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
      b.set(pos.getX(i1), pos.getY(i1), pos.getZ(i1));
      c.set(pos.getX(i2), pos.getY(i2), pos.getZ(i2));
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      // Sample triangle interior at coarse barycentric steps so wide flat roofs fill slices
      const edgeMax = Math.max(
        a.distanceTo(b),
        b.distanceTo(c),
        c.distanceTo(a),
      );
      const steps = Math.min(20, Math.max(1, Math.ceil(edgeMax / 0.15)));
      if (steps > 1) {
        for (let u = 0; u <= steps; u++) {
          for (let v = 0; v <= steps - u; v++) {
            const fu = u / steps;
            const fv = v / steps;
            const fw = 1 - fu - fv;
            p.set(
              a.x * fu + b.x * fv + c.x * fw,
              a.y * fu + b.y * fv + c.y * fw,
              a.z * fu + b.z * fv + c.z * fw,
            );
            out.push(p.x, p.y, p.z);
          }
        }
      }
    }
  }
  return out;
}

/** Computes axis-aligned min, max, and size from a flat xyz array. */
function boundsOf(vertices) {
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    const x = vertices[i],
      y = vertices[i + 1],
      z = vertices[i + 2];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [maxX - minX, maxY - minY, maxZ - minZ],
  };
}

/** Collects world-space triangle samples (every ~0.15 m) from all meshes in a scene. */
function collectSampledVertices(root, skipMeshNames = null) {
  root.updateMatrixWorld(true);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (skipMeshNames && skipMeshNames.has(o.name)) return;
    const pos = o.geometry.getAttribute("position");
    if (!pos) return;
    const idx = o.geometry.index;
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
      a.set(pos.getX(i0), pos.getY(i0), pos.getZ(i0)).applyMatrix4(
        o.matrixWorld,
      );
      b.set(pos.getX(i1), pos.getY(i1), pos.getZ(i1)).applyMatrix4(
        o.matrixWorld,
      );
      c.set(pos.getX(i2), pos.getY(i2), pos.getZ(i2)).applyMatrix4(
        o.matrixWorld,
      );
      const edgeMax = Math.max(
        a.distanceTo(b),
        b.distanceTo(c),
        c.distanceTo(a),
      );
      const steps = Math.min(16, Math.max(1, Math.ceil(edgeMax / 0.15)));
      for (let u = 0; u <= steps; u++) {
        for (let v = 0; v <= steps - u; v++) {
          const fu = u / steps;
          const fv = v / steps;
          const fw = 1 - fu - fv;
          out.push(
            a.x * fu + b.x * fv + c.x * fw,
            a.y * fu + b.y * fv + c.y * fw,
            a.z * fu + b.z * fv + c.z * fw,
          );
        }
      }
    }
  });
  return out;
}

/** Computes axis-aligned bounds for vertices with y within [yMin, yMax]. */
function boundsInYBand(vertices, yMin, yMax) {
  let minX = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < vertices.length; i += 3) {
    const y = vertices[i + 1];
    if (y < yMin || y > yMax) continue;
    const x = vertices[i],
      z = vertices[i + 2];
    if (x < minX) minX = x;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (z > maxZ) maxZ = z;
  }
  if (!Number.isFinite(minX)) return null;
  return { sizeX: maxX - minX, sizeZ: maxZ - minZ };
}

/**
 * Computes roof/hood/trunk heights and longitudinal lengths from vertices
 * oriented with nose toward +axis and road at y = 0.
 */
function measureCarProfile(vertices, longAxis = "z", boxOnly = false) {
  const idx = longAxis === "x" ? 0 : 2;
  const b = boundsOf(vertices);
  const minL = b.min[idx];
  const maxL = b.max[idx];
  const len = maxL - minL;
  const maxRoofY = b.max[1];

  if (boxOnly) {
    return {
      hoodY: maxRoofY,
      roofY: maxRoofY,
      trunkY: maxRoofY,
      hoodLen: 0,
      cabinLen: len,
      boxOnly: true,
      bounds: b,
    };
  }

  // 20 slices along the car's longitudinal axis (tail -> nose), recording max Y
  const slices = 20;
  const sliceMaxY = new Float64Array(slices).fill(-Infinity);
  for (let i = 0; i < vertices.length; i += 3) {
    const l = vertices[i + idx];
    const y = vertices[i + 1];
    const t = Math.min(
      slices - 1,
      Math.max(0, Math.floor(((l - minL) / len) * slices)),
    );
    if (y > sliceMaxY[t]) sliceMaxY[t] = y;
  }

  // Find true cabin roof height as the 65th percentile of middle slices (avoids
  // single-slice spikes from taxi signs or cop light bars).
  const midVals = [];
  for (let s = 4; s < 16; s++) {
    if (Number.isFinite(sliceMaxY[s])) midVals.push(sliceMaxY[s]);
  }
  midVals.sort((x, y) => x - y);
  const roofY = midVals[Math.floor(midVals.length * 0.65)] ?? maxRoofY;
  // A slice counts as cabin when its height is within 0.25 m of the roof.
  const roofCut = roofY - 0.25;

  // Walk outward from the peak middle slice to find contiguous cabin span
  let cabinStart = 9;
  let cabinEnd = 9;
  while (cabinStart > 0 && sliceMaxY[cabinStart - 1] >= roofCut) cabinStart--;
  while (cabinEnd < slices - 1 && sliceMaxY[cabinEnd + 1] >= roofCut)
    cabinEnd++;

  const sliceLen = len / slices;
  const cabinMinL = minL + cabinStart * sliceLen;
  const cabinMaxL = minL + (cabinEnd + 1) * sliceLen;
  const hoodLen = Math.max(0, maxL - cabinMaxL);
  const trunkLen = Math.max(0, cabinMinL - minL);
  const cabinLen = cabinMaxL - cabinMinL;

  // Sample hood in front band and trunk in rear band (median slice maxY)
  const sliceMedian = (from, to) => {
    const vals = [];
    for (let s = from; s < to; s++) {
      if (Number.isFinite(sliceMaxY[s])) vals.push(sliceMaxY[s]);
    }
    if (vals.length === 0) return roofY;
    vals.sort((x, y) => x - y);
    return vals[Math.floor(vals.length * 0.5)];
  };

  const hoodY = Math.min(
    roofY,
    hoodLen > 0 ? sliceMedian(cabinEnd + 1, slices - 1) : roofY,
  );
  const trunkY = Math.min(
    roofY,
    trunkLen > 0 ? sliceMedian(0, cabinStart) : roofY,
  );

  return {
    hoodY,
    roofY,
    maxRoofY,
    trunkY,
    hoodLen,
    cabinLen,
    trunkLen,
    sliceProfile: Array.from(sliceMaxY, (v) => round(v, 2)),
    bounds: b,
  };
}

/** Rounds to `p` decimal places. */
const round = (n, p = 3) => Math.round(n * 10 ** p) / 10 ** p;
/** `[x, y, z]` with three decimals. */
const fmtVec = (arr) => `[${arr.map((n) => round(n).toFixed(3)).join(", ")}]`;

// ------------------------------------------------------------------ furniture

console.log("=== FURNITURE_KINDS ===");
// Furniture whose footprint is measured only inside a height band [low, high] m
// (the pole or trunk, not the canopy, sign face or light head).
const BASE_BAND_PROPS = new Map([
  ["lamp", [0, 1.8]],
  ["palm", [0, 1.8]],
  ["palm-2", [0, 1.8]],
  ["trafficlight", [0, 1.8]],
  ["utilitypole", [0, 1.8]],
  ["sign-stop", [0.35, 1.6]],
  ["sign-noparking", [0.35, 1.6]],
  ["umbrella-red", [0.35, 1.0]],
  ["umbrella-blue", [0.35, 1.0]],
  ["cone", [0, 1.8]],
]);
for (const kind of FURNITURE_KINDS) {
  const dir = MODEL_DIR[kind] ?? "street";
  const filePath = resolveModelPath(dir, `${kind}.glb`);
  // nosemgrep -- filePath is realpath-contained beneath MODELS_REAL_ROOT from FURNITURE_KINDS
  if (!fs.existsSync(filePath)) {
    console.log(`${kind}: MISSING (${dir}/${kind}.glb)`);
    continue;
  }
  const gltf = await loadGlb(filePath);
  const vertices = collectVertices(gltf.scene);
  const b = boundsOf(vertices);
  const band = BASE_BAND_PROPS.get(kind);
  let baseStr = "";
  if (band) {
    const sampled = collectSampledVertices(gltf.scene);
    const bb = boundsInYBand(sampled, band[0], band[1]);
    if (bb) {
      baseStr = ` base[${band[0]},${band[1]}]=[${round(bb.sizeX).toFixed(3)}, ${round(bb.sizeZ).toFixed(3)}]`;
    }
  }
  console.log(
    `${kind.padEnd(18)} dir=${dir.padEnd(6)} size=${fmtVec(b.size)} y=[${round(b.min[1]).toFixed(3)}, ${round(b.max[1]).toFixed(3)}]${baseStr}`,
  );
}

// ----------------------------------------------------------------------- cars

console.log("\n=== CARS ===");
// Boxy vehicles with no hood or trunk step: only their box size is meaningful.
const BOX_ONLY_CARS = new Set(["ambulance", "schoolbus"]);
for (const key of BODY_KEYS) {
  const filePath = resolveModelPath("cars", `${key}.glb`);
  const gltf = await loadGlb(filePath);
  const vertices = collectSampledVertices(gltf.scene, WHEEL_MESH_NAMES);
  const p = measureCarProfile(vertices, "z", BOX_ONLY_CARS.has(key));
  const b = p.bounds;
  const specLen = BODY_LENGTH[key];
  const extra = p.boxOnly
    ? "boxOnly=true"
    : `maxY=${round(p.maxRoofY).toFixed(3)} trunkLen=${round(p.trunkLen).toFixed(3)}`;
  console.log(
    `${key.padEnd(10)} specLen=${specLen} size=${fmtVec(b.size)} y=[${round(b.min[1]).toFixed(3)}, ${round(b.max[1]).toFixed(3)}] hoodY=${round(p.hoodY).toFixed(3)} roofY=${round(p.roofY).toFixed(3)} trunkY=${round(p.trunkY).toFixed(3)} hoodLen=${round(p.hoodLen).toFixed(3)} cabinLen=${round(p.cabinLen).toFixed(3)} ${extra}`,
  );
}

// Procedural jeepney (nose on +x in carGeometry.ts)
{
  const vertices = collectGeometryVertices([
    JEEPNEY_SHELL,
    JEEPNEY_TRIM,
    JEEPNEY_DARK,
  ]);
  const p = measureCarProfile(vertices, "x", false);
  const b = p.bounds;
  console.log(
    `${"jeepney".padEnd(10)} specLen=5.6 size=${fmtVec(b.size)} y=[${round(b.min[1]).toFixed(3)}, ${round(b.max[1]).toFixed(3)}] hoodY=${round(p.hoodY).toFixed(3)} roofY=${round(p.roofY).toFixed(3)} trunkY=${round(p.trunkY).toFixed(3)} hoodLen=${round(p.hoodLen).toFixed(3)} cabinLen=${round(p.cabinLen).toFixed(3)} maxY=${round(p.maxRoofY).toFixed(3)} trunkLen=${round(p.trunkLen).toFixed(3)}`,
  );
}

// ------------------------------------------------------------------ all GLBs

if (SHOW_ALL) {
  console.log("\n=== ALL OTHER GLBs ===");
  for (const dir of SCAN_DIRS) {
    const fullDir = resolveModelPath(dir);
    // nosemgrep -- fullDir is realpath-contained beneath MODELS_REAL_ROOT from SCAN_DIRS
    if (!fs.existsSync(fullDir)) continue;
    // nosemgrep -- fullDir is realpath-contained beneath MODELS_REAL_ROOT from SCAN_DIRS
    for (const file of fs.readdirSync(fullDir).sort()) {
      if (!file.endsWith(".glb") || file.endsWith("-lo.glb")) continue;
      const filePath = resolveModelPath(dir, file);
      const gltf = await loadGlb(filePath);
      const vertices = collectVertices(
        gltf.scene,
        dir === "cars" ? WHEEL_MESH_NAMES : null,
      );
      if (vertices.length === 0) continue;
      const b = boundsOf(vertices);
      console.log(
        `${dir}/${file.padEnd(24)} size=${fmtVec(b.size)} y=[${round(b.min[1]).toFixed(3)}, ${round(b.max[1]).toFixed(3)}]`,
      );
    }
  }
}
