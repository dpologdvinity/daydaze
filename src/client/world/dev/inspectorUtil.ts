// Pure helpers for the dev panel's scene tree type filters and inspector
// readouts (geometry stats, texture info, material user count, and transform
// edit ledger). Development only.
import * as THREE from "three";
import { isInstancedMesh, isMesh, isPoints } from "../guards.ts";

/** The scene tree's type filter chips. */
export type TypeFilter =
  "all" | "mesh" | "instanced" | "light" | "camera" | "group";

/** The chips in display order. */
export const TYPE_FILTERS: readonly { id: TypeFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "mesh", label: "Mesh" },
  { id: "instanced", label: "Instanced" },
  { id: "light", label: "Light" },
  { id: "camera", label: "Camera" },
  { id: "group", label: "Group" },
];

/** True when `o` matches the active scene-tree type filter chip. */
export function objectMatchesTypeFilter(
  o: THREE.Object3D,
  filter: TypeFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "instanced":
      return isInstancedMesh(o);
    case "mesh":
      return isMesh(o) && !isInstancedMesh(o);
    case "light":
      return o instanceof THREE.Light;
    case "camera":
      return o instanceof THREE.Camera;
    case "group":
      return o instanceof THREE.Group;
  }
}

/** What the inspector shows about a geometry; `triangles` is per instance (0 for lines and points). */
export type GeometryStats = {
  vertices: number;
  triangles: number;
  instances: number;
  indexed: boolean;
};

/** Type guard for a Line (the base of LineSegments and LineLoop too). */
function isLine(o: THREE.Object3D): o is THREE.Line {
  return o instanceof THREE.Line;
}

/** Geometry vertex/triangle/instance counts for a mesh, line or points node. */
export function geometryStats(o: THREE.Object3D): GeometryStats | null {
  let geometry: THREE.BufferGeometry | null = null;
  let hasTriangles = false;
  if (isMesh(o)) {
    geometry = o.geometry;
    hasTriangles = true;
  } else if (isPoints(o) || isLine(o)) {
    geometry = o.geometry;
  }
  if (!geometry) return null;
  const pos = geometry.getAttribute("position");
  const vertices = pos ? pos.count : 0;
  const index = geometry.getIndex();
  const indexed = index !== null;
  const triangles = hasTriangles
    ? Math.floor((index ? index.count : vertices) / 3)
    : 0;
  const instances = isInstancedMesh(o) ? o.count : 1;
  return { vertices, triangles, instances, indexed };
}

/** Material properties that may hold a texture, in the order shown. */
const TEXTURE_SLOTS: readonly string[] = [
  "map",
  "normalMap",
  "roughnessMap",
  "metalnessMap",
  "aoMap",
  "emissiveMap",
  "alphaMap",
  "bumpMap",
  "displacementMap",
  "envMap",
  "lightMap",
  "clearcoatMap",
  "clearcoatNormalMap",
  "clearcoatRoughnessMap",
  "sheenColorMap",
  "sheenRoughnessMap",
  "specularMap",
  "transmissionMap",
  "thicknessMap",
];

/** A readable name for a three.js wrap constant. */
function wrapName(mode: number): string {
  if (mode === THREE.RepeatWrapping) return "repeat";
  if (mode === THREE.ClampToEdgeWrapping) return "clamp";
  if (mode === THREE.MirroredRepeatWrapping) return "mirror";
  return String(mode);
}

/** A texture image's pixel size; 0 x 0 when it is not an image-like object. */
function imageSize(img: unknown): { width: number; height: number } {
  if (typeof img !== "object" || img === null) return { width: 0, height: 0 };
  const w: unknown = Reflect.get(img, "width");
  const h: unknown = Reflect.get(img, "height");
  return {
    width: typeof w === "number" && Number.isFinite(w) ? w : 0,
    height: typeof h === "number" && Number.isFinite(h) ? h : 0,
  };
}

/** One assigned texture slot on a material. */
export type MaterialTextureInfo = {
  slot: string;
  name: string;
  width: number;
  height: number;
  wrap: string;
};

/** Texture slots currently assigned on a material, with size and wrap mode. */
export function materialTextures(mat: THREE.Material): MaterialTextureInfo[] {
  const out: MaterialTextureInfo[] = [];
  for (const slot of TEXTURE_SLOTS) {
    const val: unknown = Reflect.get(mat, slot);
    if (!(val instanceof THREE.Texture)) continue;
    const { width, height } = imageSize(val.image);
    const ws = wrapName(val.wrapS);
    const wt = wrapName(val.wrapT);
    out.push({
      slot,
      name: val.name || slot,
      width,
      height,
      wrap: ws === wt ? ws : `${ws}/${wt}`,
    });
  }
  return out;
}

/** Number of objects in `scene` referencing `mat` (each counted once). */
export function countMaterialUsers(
  scene: THREE.Scene,
  mat: THREE.Material,
): number {
  let count = 0;
  scene.traverse((o) => {
    if (!isMesh(o) && !isPoints(o) && !isLine(o)) return;
    const m: unknown = o.material;
    if (Array.isArray(m)) {
      if (m.some((item) => item === mat)) count++;
    } else if (m === mat) {
      count++;
    }
  });
  return count;
}

/** One edited object: its uuid, scene path and the JSX to paste back into the source. */
export type EditEntry = {
  uuid: string;
  path: string;
  jsx: string;
};

/** Keeps the latest edit per object, newest value winning. */
export type DiffLedger = {
  record(entry: EditEntry): void;
  entries(): readonly EditEntry[];
  size(): number;
  clear(): void;
  format(): string;
};

/** Creates a ledger that tracks the latest edited transform per object UUID. */
export function createDiffLedger(): DiffLedger {
  const edits = new Map<string, EditEntry>();
  return {
    record(entry) {
      edits.set(entry.uuid, entry);
    },
    entries() {
      return [...edits.values()];
    },
    size() {
      return edits.size;
    },
    clear() {
      edits.clear();
    },
    format() {
      if (edits.size === 0) return "";
      return [...edits.values()]
        .map((e) => `// ${e.path}\n${e.jsx}`)
        .join("\n\n");
    },
  };
}

/** Shared ledger recording transforms edited in the dev inspector or gizmo. */
export const diffLedger = createDiffLedger();
