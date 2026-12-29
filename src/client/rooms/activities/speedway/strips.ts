// The track's strips, part of `activities/speedway`: box lists for `Boxes`
// (each a base center, heading and size in meters) and ribbon geometry offset
// along the track's points. Used by `Track.tsx` for the road, curbs, lines
// and barriers. Coordinates are meters on the ground plane as [x, z], with
// +z south.
import * as THREE from "three";
import type { Vec2 } from "../../../../game/core/walk.ts";

/** One instanced box: its base center, heading, and size in meters. */
export type Box = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  length: number;
  height: number;
  depth: number;
  color?: THREE.Color;
};

/**
 * The point `d` meters to the side of centerline point `i` along its normal,
 * where the tangent is taken between the neighbors (so it is smooth at
 * corners). Positive `d` is to the right of the direction of travel as seen
 * from above with north up (heading east, +d is +z, south); negative is left.
 * The same side as `normalAt` in `src/game/speedway/track.ts`. `pts` is a
 * closed loop (indices wrap).
 */
export function offsetAt(pts: readonly Vec2[], i: number, d: number): Vec2 {
  const n = pts.length;
  const a = pts[(i - 1 + n) % n];
  const b = pts[(i + 1) % n];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const tx = (b[0] - a[0]) / len;
  const tz = (b[1] - a[1]) / len;
  return [pts[i][0] - tz * d, pts[i][1] + tx * d];
}

/**
 * Quads along one side of a closed centerline, from `r0` to `r1` meters out
 * (`side` 1 is the positive-`d` side of `offsetAt`, -1 the other). One quad per
 * centerline segment, corners in order: inner start, inner end, outer end,
 * outer start.
 */
export function strips(
  pts: readonly Vec2[],
  side: 1 | -1,
  r0: number,
  r1: number,
): Vec2[][] {
  return pts.map((_, i) => {
    const j = (i + 1) % pts.length;
    return [
      offsetAt(pts, i, side * r0),
      offsetAt(pts, j, side * r0),
      offsetAt(pts, j, side * r1),
      offsetAt(pts, i, side * r1),
    ];
  });
}

/**
 * One box per quad, centered on the quad, lying along its first edge
 * (`length`) with the distance across (`depth`) from the first to the last
 * corner; `y` is the box's base and `colorOf` optionally tints each.
 */
export function quadBoxes(
  quads: readonly (readonly Vec2[])[],
  y: number,
  height: number,
  colorOf?: (i: number) => THREE.Color,
): Box[] {
  return quads.map((q, i) => {
    const [v0, v1, , v3] = q;
    const dx = v1[0] - v0[0];
    const dz = v1[1] - v0[1];
    return {
      x: (v0[0] + v1[0] + q[2][0] + v3[0]) / 4,
      y,
      z: (v0[1] + v1[1] + q[2][1] + v3[1]) / 4,
      yaw: Math.atan2(-dz, dx),
      length: Math.hypot(dx, dz),
      height,
      depth: Math.hypot(v3[0] - v0[0], v3[1] - v0[1]),
      ...(colorOf && { color: colorOf(i) }),
    };
  });
}

/** Meters of ground per texture repeat on the ribbons (planar UVs). */
const UV_METRES = 12;

/**
 * One layer of flat quads at a height, each quad tinted by `colorOf`. `y` is
 * a constant or a function of each vertex and its quad index (so a layer can
 * follow the banking).
 */
export type Ribbon = {
  quads: readonly (readonly Vec2[])[];
  y: number | ((p: Vec2, quadIndex: number) => number);
  colorOf?: (i: number) => THREE.Color;
};

/**
 * Flat quads from several layers in one geometry, with a vertex color per
 * quad, so a whole road or set of curbs is one draw call. Two triangles a
 * quad, against twelve for a box. The triangles have one winding, so draw it
 * with a double-sided material (as `Track.tsx` does). Layers are not
 * z-separated automatically: give a layer a slightly higher `y` to paint over
 * the one below.
 */
export function ribbonGeometry(
  layers: readonly Ribbon[],
): THREE.BufferGeometry {
  const count = layers.reduce((n, l) => n + l.quads.length, 0);
  const positions = new Float32Array(count * 18);
  const colors = new Float32Array(count * 18);
  const uvs = new Float32Array(count * 12);
  let k = 0;
  let t = 0;
  for (const { quads, y, colorOf } of layers) {
    quads.forEach((q, i) => {
      const c = colorOf?.(i) ?? WHITE;
      const [a, b, cc, d] = q;
      for (const p of [a, b, cc, a, cc, d]) {
        positions[k++] = p[0];
        positions[k++] = typeof y === "function" ? y(p, i) : y;
        positions[k++] = p[1];
        colors[k - 3] = c.r;
        colors[k - 2] = c.g;
        colors[k - 1] = c.b;
        // planar UVs in meters, so a repeating texture tiles evenly on the road
        uvs[t++] = p[0] / UV_METRES;
        uvs[t++] = p[1] / UV_METRES;
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.computeVertexNormals();
  return geometry;
}

/** The tint for a layer with no `colorOf`. */
const WHITE = new THREE.Color("#ffffff");
