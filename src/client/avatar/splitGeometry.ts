// Splits one mesh's triangles into separate pieces, for the Character Lab: loose
// pieces (hair cards, bows, straps: the geometry's disconnected islands) or body
// regions (the bone each vertex follows: sleeves, torso, legs). Pure geometry
// work, no scene: `appearanceEdits.ts` turns each piece into a mesh of its own.
import * as THREE from "three";
import type { SplitMode } from "./appearanceSettings.ts";

/** One result piece: a display `label` for the lab's list and its own `geometry`. */
export type SplitPiece = { label: string; geometry: THREE.BufferGeometry };

/** The most pieces a split makes; any smaller loose pieces join the last one. */
export const MAX_PIECES = 32;

/** Triangles in `g`, indexed or not (a geometry with no position attribute has 0). */
const triangleCount = (g: THREE.BufferGeometry) =>
  Math.floor((g.index?.count ?? g.getAttribute("position")?.count ?? 0) / 3);

/** The vertex a triangle corner (`triangle * 3 + k`) reads, through the index when there is one. */
const vertexAt = (g: THREE.BufferGeometry, corner: number) =>
  g.index ? g.index.getX(corner) : corner;

/** Positions are rounded to 1/WELD (0.1 mm for meter-scale models) before being
 * compared, so vertices sharing a spot count as one point and a UV or normal
 * seam does not cut a piece in two. */
const WELD = 1e4;

/** Each triangle's loose piece (disconnected island), numbered from 0 by size, largest first. */
export function islandsOf(g: THREE.BufferGeometry): number[] {
  const position = g.getAttribute("position");
  const count = triangleCount(g);
  if (!position) return [];
  // position key -> weld id; weldOf maps each vertex to its id
  const welded = new Map<string, number>();
  const weldOf = new Int32Array(position.count);
  for (let v = 0; v < position.count; v++) {
    const key = `${Math.round(position.getX(v) * WELD)},${Math.round(position.getY(v) * WELD)},${Math.round(position.getZ(v) * WELD)}`;
    let id = welded.get(key);
    if (id === undefined) {
      id = welded.size;
      welded.set(key, id);
    }
    weldOf[v] = id;
  }
  // union-find over weld ids: triangles join the points they touch
  const parent = Array.from({ length: welded.size }, (_, i) => i);
  const find = (a: number): number => {
    let root = a;
    while (parent[root] !== root) root = parent[root] ?? root;
    for (let n = a; parent[n] !== root;) {
      const next = parent[n] ?? root;
      parent[n] = root;
      n = next;
    }
    return root;
  };
  const corner = (t: number, k: number) => weldOf[vertexAt(g, t * 3 + k)] ?? 0;
  for (let t = 0; t < count; t++) {
    const a = find(corner(t, 0));
    parent[find(corner(t, 1))] = a;
    parent[find(corner(t, 2))] = a;
  }
  const size = new Map<number, number>();
  const rootOf: number[] = [];
  for (let t = 0; t < count; t++) {
    const root = find(corner(t, 0));
    rootOf.push(root);
    size.set(root, (size.get(root) ?? 0) + 1);
  }
  const order = [...size].sort((a, b) => b[1] - a[1]).map(([root]) => root);
  const number = new Map(order.map((root, i) => [root, i]));
  return rootOf.map((root) => number.get(root) ?? 0);
}

/** The body regions a bone can belong to, in the order pieces are listed. */
export const REGIONS = [
  "Head & neck",
  "Torso",
  "Hips",
  "Left arm",
  "Right arm",
  "Left leg",
  "Right leg",
  "Other",
] as const;
export type Region = (typeof REGIONS)[number];

/** The region a Mixamo bone name belongs to ("mixamorigLeftForeArm" is the left
 * arm; the `mixamorig` prefix, with or without a colon, is optional). Fingers,
 * toes and the shoulder follow their limb; anything unrecognized is "Other". */
export function regionOfBone(name: string): Region {
  const n = name.replace(/^mixamorig:?/i, "").toLowerCase();
  if (/^(head|neck)/.test(n)) return "Head & neck";
  if (/^left(shoulder|arm|forearm|hand)/.test(n)) return "Left arm";
  if (/^right(shoulder|arm|forearm|hand)/.test(n)) return "Right arm";
  if (/^left(up)?(leg|foot|toe)/.test(n)) return "Left leg";
  if (/^right(up)?(leg|foot|toe)/.test(n)) return "Right leg";
  if (n.startsWith("hips")) return "Hips";
  if (n.startsWith("spine")) return "Torso";
  return "Other";
}

/**
 * Each triangle's body region (an index into REGIONS): each corner takes the
 * region of its heaviest bone, and the triangle takes the region two corners
 * agree on (else its first corner's). `boneNames` maps a skin index to its bone.
 * Null when the geometry has no skin weights.
 */
export function regionsOf(
  g: THREE.BufferGeometry,
  boneNames: readonly string[],
): number[] | null {
  const skinIndex = g.getAttribute("skinIndex");
  const skinWeight = g.getAttribute("skinWeight");
  if (!skinIndex || !skinWeight) return null;
  // the region of the bone with the largest of the vertex's four weights
  const regionOfVertex = (v: number): number => {
    let best = 0;
    let bestWeight = -1;
    for (let k = 0; k < 4; k++) {
      const weight =
        k === 0
          ? skinWeight.getX(v)
          : k === 1
            ? skinWeight.getY(v)
            : k === 2
              ? skinWeight.getZ(v)
              : skinWeight.getW(v);
      if (weight > bestWeight) {
        bestWeight = weight;
        best =
          k === 0
            ? skinIndex.getX(v)
            : k === 1
              ? skinIndex.getY(v)
              : k === 2
                ? skinIndex.getZ(v)
                : skinIndex.getW(v);
      }
    }
    return REGIONS.indexOf(regionOfBone(boneNames[best] ?? ""));
  };
  const out: number[] = [];
  for (let t = 0; t < triangleCount(g); t++) {
    const votes = [0, 1, 2].map((k) => regionOfVertex(vertexAt(g, t * 3 + k)));
    const [a = 0, b = 0, c = 0] = votes;
    out.push(b === c ? b : a);
  }
  return out;
}

/** A new geometry of just the triangles in `group` (those whose entry in
 * `triangleGroup` equals it), with every attribute remapped to the vertices
 * kept; position, normal and color morph targets come along. Attributes become
 * float arrays. */
export function extractGroup(
  source: THREE.BufferGeometry,
  triangleGroup: readonly number[],
  group: number,
): THREE.BufferGeometry {
  const remap = new Map<number, number>();
  const kept: number[] = [];
  const indices: number[] = [];
  triangleGroup.forEach((id, t) => {
    if (id !== group) return;
    for (let k = 0; k < 3; k++) {
      const v = vertexAt(source, t * 3 + k);
      let n = remap.get(v);
      if (n === undefined) {
        n = kept.length;
        remap.set(v, n);
        kept.push(v);
      }
      indices.push(n);
    }
  });
  const pick = (
    attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  ) => {
    const size = attribute.itemSize;
    // floats hold any source type (a normalized integer reads back as its value)
    const array = new Float32Array(kept.length * size);
    kept.forEach((v, n) => {
      array[n * size] = attribute.getX(v);
      if (size > 1) array[n * size + 1] = attribute.getY(v);
      if (size > 2) array[n * size + 2] = attribute.getZ(v);
      if (size > 3) array[n * size + 3] = attribute.getW(v);
    });
    return new THREE.BufferAttribute(array, size);
  };
  const out = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes))
    out.setAttribute(name, pick(attribute));
  for (const name of ["position", "normal", "color"] as const)
    if (source.morphAttributes[name])
      out.morphAttributes[name] = source.morphAttributes[name].map(pick);
  out.morphTargetsRelative = source.morphTargetsRelative;
  out.userData = { ...source.userData };
  out.setIndex(indices);
  return out;
}

/** Each triangle's piece number, and the pieces' labels. */
type Grouping = { ids: number[]; labels: string[] };

/** Loose pieces, largest first; the smallest past MAX_PIECES join the last one. */
function islandGrouping(geometry: THREE.BufferGeometry): Grouping {
  const islands = islandsOf(geometry);
  const count = islands.reduce((most, id) => Math.max(most, id + 1), 0);
  const last = Math.min(count, MAX_PIECES) - 1;
  return {
    ids: islands.map((id) => Math.min(id, last)),
    labels: Array.from({ length: last + 1 }, (_, i) =>
      count > MAX_PIECES && i === last ? "remaining pieces" : `piece ${i + 1}`,
    ),
  };
}

/** One piece per body region the geometry has triangles in, or null without skin weights. */
function regionGrouping(
  geometry: THREE.BufferGeometry,
  boneNames: readonly string[],
): Grouping | null {
  const regions = regionsOf(geometry, boneNames);
  if (!regions) return null;
  const present = REGIONS.map((_, i) => i).filter((i) => regions.includes(i));
  return {
    ids: regions.map((r) => present.indexOf(r)),
    labels: present.map((i) => (REGIONS[i] ?? "Other").toLowerCase()),
  };
}

/**
 * The pieces of `geometry` for `mode`, or null when it cannot be split that way:
 * several materials (draw groups), no skin weights for regions, or fewer than
 * two pieces. `boneNames` is the skeleton's bone names, for regions.
 */
export function splitGeometry(
  geometry: THREE.BufferGeometry,
  mode: SplitMode,
  boneNames: readonly string[],
): SplitPiece[] | null {
  if (geometry.groups.length > 1) return null;
  const grouping =
    mode === "islands"
      ? islandGrouping(geometry)
      : regionGrouping(geometry, boneNames);
  if (!grouping || grouping.labels.length < 2) return null;
  return grouping.labels.map((label, group) => ({
    label,
    geometry: extractGroup(geometry, grouping.ids, group),
  }));
}
