// Where hair accessories sit on each hairstyle: reads every hair model (and
// the bald scalp of each body) at rest and writes the hair's outer surface
// along rays from the middle of the head to public/models/doll/
// hair-anchors.json (`{ center: {"": p, "-m": p}, sets: {<hair file>: …} }`,
// read by src/client/avatar/human/hairPieces.ts):
// - arc: eleven points over the head from her right ear to her left, a
//   little behind the hairline (headbands and tiaras follow it);
// - back: the back of the head, just above its middle (claw clips,
//   bows);
// - side: above each ear, a little forward (barrettes, clips);
// - pony: where a ponytail or bun leaves the head (the ring where the hair's
//   weight passes from the head bone to the pony bone), its axis and radius,
//   for styles that have one (scrunchies).
// Points are in the doll's model space (glTF, Y up, facing +Z), rounded to
// 0.1 mm. Run after rebuilding hair:
//
//   node --experimental-strip-types scripts/appearance/hairAnchors.ts
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
  type Object3D,
} from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { isSkinnedMesh } from "../../src/client/world/guards.ts";

/** Doll model folder (input) and the JSON written next to the models. */
const DOLL = new URL("../../public/models/doll/", import.meta.url);
const OUT = new URL(
  "../../public/models/doll/hair-anchors.json",
  import.meta.url,
);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());

// Three's FileLoader emits a progress event when it reads an embedded
// data URI. Node exposes Event but does not expose ProgressEvent.
if (typeof globalThis.ProgressEvent === "undefined") {
  Object.defineProperty(globalThis, "ProgressEvent", {
    value: class extends Event {
      readonly lengthComputable: boolean;
      readonly loaded: number;
      readonly total: number;

      constructor(type: string, init: ProgressEventInit = {}) {
        super(type, init);
        this.lengthComputable = init.lengthComputable ?? false;
        this.loaded = init.loaded ?? 0;
        this.total = init.total ?? 0;
      }
    },
  });
}

/** A GLB without its images, textures and materials: the geometry is all
 * this needs, and Node has no image decoder for the WebP maps. */
function geometryOnly(glb: Uint8Array): ArrayBuffer {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const jsonLength = view.getUint32(12, true);
  const json: unknown = JSON.parse(
    new TextDecoder().decode(glb.subarray(20, 20 + jsonLength)),
  );
  if (typeof json !== "object" || json === null) throw new Error("bad GLB");
  const doc = new Map(Object.entries(json));
  // Large source hair may keep a compressed buffer in a neighboring binary
  // to stay below the deployment limit. Embed it in this temporary,
  // geometry-only parse so the Node loader needs no HTTP server.
  const buffers: unknown = doc.get("buffers");
  if (Array.isArray(buffers))
    doc.set(
      "buffers",
      buffers.map((buffer: unknown) => {
        if (
          typeof buffer !== "object" ||
          buffer === null ||
          !("uri" in buffer) ||
          typeof buffer.uri !== "string" ||
          !/^[a-z0-9-]+-geometry\.bin$/.test(buffer.uri)
        )
          return buffer;
        const payload = readFileSync(new URL(buffer.uri, DOLL));
        return {
          ...buffer,
          uri: `data:application/octet-stream;base64,${payload.toString("base64")}`,
        };
      }),
    );
  for (const key of ["images", "textures", "samplers"]) doc.delete(key);
  const materials: unknown = doc.get("materials");
  if (Array.isArray(materials))
    doc.set(
      "materials",
      materials.map(() => ({})),
    );
  for (const key of ["extensionsUsed", "extensionsRequired"]) {
    const list: unknown = doc.get(key);
    if (Array.isArray(list))
      doc.set(
        key,
        list.filter((e) => !String(e).startsWith("EXT_texture")),
      );
  }
  const text = new TextEncoder().encode(
    JSON.stringify(Object.fromEntries(doc)),
  );
  const padded = Math.ceil(text.length / 4) * 4;
  const rest = glb.subarray(20 + jsonLength);
  const out = new Uint8Array(20 + padded + rest.length);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 0x46546c67, true);
  ov.setUint32(4, 2, true);
  ov.setUint32(8, out.length, true);
  ov.setUint32(12, padded, true);
  ov.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + padded);
  out.set(text, 20);
  out.set(rest, 20 + padded);
  return out.buffer;
}

/** Model-space points of a file's skinned meshes at rest, and the pony
 * bone's weight on each. */
async function restPoints(
  file: string,
  skinOnly = false,
): Promise<{
  pts: Vector3[];
  pony: number[];
  headPts: Vector3[];
  surfaces: Mesh[];
}> {
  const bytes = Uint8Array.from(readFileSync(new URL(file, DOLL)));
  const { scene } = await loader.parseAsync(geometryOnly(bytes), "");
  scene.updateMatrixWorld(true);
  const pts: Vector3[] = [];
  const pony: number[] = [];
  const headPts: Vector3[] = [];
  const surfaces: Mesh[] = [];
  scene.traverse((o: Object3D) => {
    if (!isSkinnedMesh(o)) return;
    const mesh = o;
    // the body file's eyes, lashes and teeth are not scalp
    if (skinOnly && !/body/i.test(mesh.name)) return;
    const ponyAt = mesh.skeleton.bones.findIndex((b) => b.name === "pony");
    const headAt = mesh.skeleton.bones.findIndex(
      (b) => b.name === "mixamorigHead",
    );
    const index = mesh.geometry.getAttribute("skinIndex");
    const weight = mesh.geometry.getAttribute("skinWeight");
    const count = mesh.geometry.getAttribute("position").count;
    const rest = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const p = new Vector3();
      mesh.getVertexPosition(i, p);
      mesh.localToWorld(p);
      let w = 0;
      let head = 0;
      for (let c = 0; c < 4; c++) {
        const bone = index.getComponent(i, c);
        if (bone === ponyAt) w += weight.getComponent(i, c);
        if (bone === headAt) head += weight.getComponent(i, c);
      }
      p.toArray(rest, i * 3);
      pts.push(p);
      pony.push(w);
      if (head > 0.9) headPts.push(p);
    }
    // the same triangles at rest, in model space, to cast rays at
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(rest, 3));
    if (mesh.geometry.index) g.setIndex(mesh.geometry.index.clone());
    surfaces.push(new Mesh(g, new MeshBasicMaterial({ side: DoubleSide })));
  });
  return { pts, pony, headPts, surfaces };
}

/** A point as `[x, y, z]` rounded to 0.1 mm. */
const r = (v: Vector3) =>
  [v.x, v.y, v.z].map((x) => Math.round(x * 10000) / 10000);

/** Shared raycaster; rays reach at most 0.4 m from the head center. */
const caster = new Raycaster();

/** Where a ray from `center` along `dir` last leaves the surfaces: the
 * outermost layer of hair (or skin) that way, or null if it meets none. */
function surface(surfaces: Mesh[], center: Vector3, dir: Vector3) {
  caster.set(center, dir);
  caster.far = 0.4;
  const hits = caster.intersectObjects(surfaces, false);
  return hits.at(-1)?.point ?? null;
}

/** One hairstyle's anchor set, as stored in hair-anchors.json (see the header). */
type Anchors = {
  arc: number[][];
  back: number[];
  side: [number[], number[]];
  pony?: { at: number[]; axis: number[]; radius: number };
};

/** Directions from the head's middle (model space: +X her left, +Y up,
 * +Z forward). */
function arcDirs(): Vector3[] {
  // a plane through the ears, leaning 18 degrees forward of straight up
  const lean = (18 * Math.PI) / 180;
  const up = new Vector3(0, Math.cos(lean), Math.sin(lean));
  return Array.from({ length: 11 }, (_, i) => {
    const a = ((i / 10) * 180 - 90) * (Math.PI / 180); // -90 her right
    return up
      .clone()
      .multiplyScalar(Math.cos(a))
      .add(new Vector3(Math.sin(a), 0, 0))
      .normalize();
  });
}

/** Computes a style's anchors: `hair` and `scalp` are the surfaces rays hit (hair
 * first, bare scalp as fallback, a fixed 9 cm reach if both miss); `pts` and `pony` give
 * every vertex and its pony-bone weight, for the ring where the pony leaves the head. */
function anchorsFor(
  pts: Vector3[],
  hair: Mesh[],
  scalp: Mesh[],
  center: Vector3,
  pony: number[],
): Anchors {
  const on = (dir: Vector3) =>
    surface(hair, center, dir) ??
    surface(scalp, center, dir) ??
    center.clone().addScaledVector(dir, 0.09);
  const arc = arcDirs().map((d) => r(on(d)));
  const back = r(on(new Vector3(0, 0.1, -1).normalize()));
  const side: [number[], number[]] = [
    r(on(new Vector3(-1, 0.45, 0.25).normalize())),
    r(on(new Vector3(1, 0.45, 0.25).normalize())),
  ];
  const out: Anchors = { arc, back, side };
  // the ring where the hair's weight passes to the pony bone
  const ring = pts.filter(
    (_, i) => (pony[i] ?? 0) > 0.3 && (pony[i] ?? 0) < 0.7,
  );
  const tail = pts.filter((_, i) => (pony[i] ?? 0) >= 0.9);
  if (ring.length > 20 && tail.length > 20) {
    const at = ring
      .reduce((a, p) => a.add(p), new Vector3())
      .divideScalar(ring.length);
    const end = tail
      .reduce((a, p) => a.add(p), new Vector3())
      .divideScalar(tail.length);
    const axis = end.clone().sub(at).normalize();
    const radius =
      ring.reduce((a, p) => {
        const rel = p.clone().sub(at);
        return a + rel.addScaledVector(axis, -rel.dot(axis)).length();
      }, 0) / ring.length;
    out.pony = {
      at: r(at),
      axis: r(axis),
      radius: Math.round(radius * 10000) / 10000,
    };
  }
  return out;
}

// Main: per body (feminine "" and masculine "-m"), measure the bald scalp, then every hair file.
const result: Record<string, Anchors> = {};
const centers: Record<string, number[]> = {};
for (const suffix of ["", "-m"]) {
  const body = await restPoints(`body${suffix}.glb`, true);
  // the middle of the skull: the head-weighted skin's box, a little back
  const box = new Box3().setFromPoints(body.headPts);
  const center = box.getCenter(new Vector3());
  center.y = box.max.y - (box.max.y - box.min.y) * 0.32;
  centers[suffix] = r(center);
  const scalp = body.surfaces;
  result[`bald${suffix}`] = anchorsFor([], scalp, scalp, center, []);
  // every hairstyle's near model (hair-pieces.glb is the accessories)
  const files = readdirSync(DOLL).filter(
    (f) =>
      f !== "hair-pieces.glb" &&
      (suffix
        ? /^hair-.*-m\.glb$/.test(f)
        : /^hair-.*\.glb$/.test(f) && !/-m\.glb$|-lo\.glb$/.test(f)),
  );
  for (const file of files.sort()) {
    const { pts, pony, surfaces } = await restPoints(file);

    result[file.replace(/\.glb$/, "").replace(/^hair-/, "")] = anchorsFor(
      pts,
      surfaces,
      scalp,
      center,
      pony,
    );
  }
}
writeFileSync(OUT, JSON.stringify({ center: centers, sets: result }) + "\n");
console.log(`wrote ${Object.keys(result).length} hair anchor sets`);
