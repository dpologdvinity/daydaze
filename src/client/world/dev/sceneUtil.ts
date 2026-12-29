// Scene walks the dev panel needs: wireframe on every material, object and
// light counts, and the world box of a picked object. Development only.
import * as THREE from "three";
import { isMesh, isInstancedMesh } from "../guards.ts";

/** Set wireframe on every material in the scene (new meshes included). */
export function applyWireframe(scene: THREE.Scene, on: boolean): void {
  scene.traverse((o) => {
    if (!isMesh(o)) return;
    const mats: THREE.Material[] = Array.isArray(o.material)
      ? o.material
      : [o.material];
    for (const m of mats) {
      if ("wireframe" in m && typeof m.wireframe === "boolean") {
        m.wireframe = on;
      }
    }
  });
}

/** Every object in the scene graph, for a feel of how big a room is. */
export function countObjects(scene: THREE.Scene): number {
  let n = 0;
  scene.traverse(() => n++);
  return n;
}

/** A direct light: the kind the low tier's 4-light budget counts. */
export function isDirectLight(
  o: THREE.Object3D,
): o is
  | THREE.DirectionalLight
  | THREE.PointLight
  | THREE.SpotLight
  | THREE.RectAreaLight {
  return (
    o instanceof THREE.DirectionalLight ||
    o instanceof THREE.PointLight ||
    o instanceof THREE.SpotLight ||
    o instanceof THREE.RectAreaLight
  );
}

/**
 * Real (direct) lights in the scene; the low tier allows at most 4. Ambient
 * and hemisphere fills are cheap and don't count, but a direct light at
 * intensity 0 still costs shader work, so it does.
 */
export function countLights(scene: THREE.Scene): number {
  let n = 0;
  scene.traverse((o) => {
    if (isDirectLight(o)) n++;
  });
  return n;
}

/**
 * The world-space box of an object. An instance of an instanced mesh gets the
 * box of that one instance, not the whole batch (a city block would cover the
 * city).
 */
export function objectBox(
  o: THREE.Object3D,
  instanceId: number | null,
  out: THREE.Box3,
): THREE.Box3 {
  if (isInstancedMesh(o) && instanceId !== null) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const local = o.geometry.boundingBox;
    if (local) {
      const m = new THREE.Matrix4();
      o.getMatrixAt(instanceId, m);
      return out.copy(local).applyMatrix4(m.premultiply(o.matrixWorld));
    }
  }
  return out.setFromObject(o);
}

/** "Scene > Group > name" for an object, by name or type. */
export function objectPath(o: THREE.Object3D): string {
  const path: string[] = [];
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    path.unshift(p.name || p.type);
  }
  return path.join(" > ");
}

/** Objects under `root` (not `root` itself) whose name or type contains `query`, case-insensitive: the first `limit` hits plus the total match count. */
export function searchScene(
  root: THREE.Object3D,
  query: string,
  limit: number,
): { hits: THREE.Object3D[]; total: number } {
  const q = query.toLowerCase();
  const hits: THREE.Object3D[] = [];
  let total = 0;
  root.traverse((o) => {
    if (o === root) return;
    if (!`${o.name} ${o.type}`.toLowerCase().includes(q)) return;
    total++;
    if (hits.length < limit) hits.push(o);
  });
  return { hits, total };
}

/** One heavy mesh in the triangle report; `share` is its fraction (0 to 1) of all visible triangles. */
export type TriangleOffender = {
  object: THREE.Mesh;
  name: string;
  type: string;
  path: string;
  instances: number;
  triangles: number;
  share: number;
};

/** Triangles drawn from a geometry, honoring its index and draw range. */
function geometryTriangles(geometry: THREE.BufferGeometry): number {
  const totalCount = geometry.index
    ? geometry.index.count
    : (geometry.getAttribute("position")?.count ?? 0);
  if (totalCount <= 0) return 0;
  const start = Math.max(0, Math.min(totalCount, geometry.drawRange.start));
  const rawCount = geometry.drawRange.count;
  const count = Number.isFinite(rawCount)
    ? Math.max(0, Math.min(totalCount - start, rawCount))
    : totalCount - start;
  return Math.floor(count / 3);
}

/** Visible itself and in every ancestor. */
function isEffectivelyVisible(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (!p.visible) return false;
  }
  return true;
}

/**
 * Top visible meshes by total triangles, accounting for `InstancedMesh.count`
 * and indexed vs non-indexed geometries.
 */
export function topTriangleOffenders(
  scene: THREE.Scene,
  limit = 10,
): TriangleOffender[] {
  if (limit <= 0) return [];
  const entries: Omit<TriangleOffender, "share">[] = [];
  let totalTriangles = 0;
  scene.traverse((o) => {
    if (!isMesh(o) || !isEffectivelyVisible(o)) return;
    const instances = isInstancedMesh(o) ? o.count : 1;
    if (instances <= 0) return;
    const triangles = geometryTriangles(o.geometry) * instances;
    if (triangles <= 0) return;
    totalTriangles += triangles;
    entries.push({
      object: o,
      name: o.name || o.type,
      type: o.type,
      path: objectPath(o),
      instances,
      triangles,
    });
  });
  if (totalTriangles === 0) return [];
  entries.sort((a, b) => b.triangles - a.triangles);
  return entries.slice(0, limit).map((e) => ({
    ...e,
    share: e.triangles / totalTriangles,
  }));
}
