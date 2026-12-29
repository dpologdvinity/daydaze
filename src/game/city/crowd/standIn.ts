// The low tier's far stand-in. Real facades (client RealBuildings.tsx) stop at
// FACADE_RADIUS on the low tier, so past it every building draws as its plan
// massing: the footprint extruded to the building's height, one wall quad per
// edge and a roof, merged per 320 m sector so Three.js frustum-culls whole
// sides of the skyline. This module is the pure geometry and cost; the client
// colors and draws it.
import type { Building } from "../buildings/buildingTypes.ts";

/** How far from the player real facade chunks are built and drawn, by tier.
 * On the low tier three chunks out: past that the fog has most of a facade's
 * detail anyway and software renderers cannot afford the far facades. */
export const FACADE_RADIUS = { low: 192, high: 520 } as const;

/** Real-facade chunk size (m) and how many chunks span one stand-in sector
 * (320 m), so every chunk maps cleanly to one frustum-culled mesh. */
export const STAND_IN_CHUNKS_PER_SECTOR = 5;
/** Side (m) of a real-facade chunk (the 64 m streaming cell). */
const CHUNK_METERS = 64;

/** One bay's width and one floor's height in meters: a wall's texture
 * coordinates run in these, so a tiled window pattern reads as floors. */
export const STAND_IN = {
  bay: 3.4,
  floor: 3.3,
  /** Four walls and a roof on a quad footprint (the only kind there is). */
  trianglesPerBox: 10,
} as const;

/** Sector key for a 64 m chunk key `"cx,cz"`. */
export function standInSectorFromChunk(chunkKey: string): string {
  const [cx = 0, cz = 0] = chunkKey.split(",").map(Number);
  return `${Math.floor(cx / STAND_IN_CHUNKS_PER_SECTOR)},${Math.floor(cz / STAND_IN_CHUNKS_PER_SECTOR)}`;
}

/** Number of non-empty 320 m sectors (and thus draw calls) for `buildings`. */
export function standInSectorCount(buildings: readonly Building[]): number {
  const sectors = new Set<string>();
  for (const b of buildings) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of b.footprint) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const cx = Math.floor((minX + maxX) / 2 / CHUNK_METERS);
    const cz = Math.floor((minZ + maxZ) / 2 / CHUNK_METERS);
    sectors.add(
      `${Math.floor(cx / STAND_IN_CHUNKS_PER_SECTOR)},${Math.floor(cz / STAND_IN_CHUNKS_PER_SECTOR)}`,
    );
  }
  return sectors.size;
}

/** One building's massing as flat vertex arrays, ready for a BufferGeometry. */
export type StandInBox = {
  positions: number[];
  normals: number[];
  uvs: number[];
  indices: number[];
};

/** The shoelace area in square meters: positive when the footprint runs
 * clockwise on the city plan (x to the right, z down the page, so south is
 * down), which is the winding standInBox's walls assume. */
function signedArea(ring: readonly (readonly [number, number])[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i] ?? [0, 0];
    const [x1, z1] = ring[(i + 1) % ring.length] ?? [0, 0];
    a += x0 * z1 - x1 * z0;
  }
  return a / 2;
}

/**
 * One building's massing. Walls hold a vertex per corner per wall (so each
 * keeps its own normal) with uv.x in bays along the wall and uv.y in floors
 * up it; the roof's uvs sit at the origin, a plain-wall pixel of the tile.
 * Triangles wind so the normals point out whichever way the footprint runs.
 * shortcut: the roof is a fan, right for the convex footprints the plan has.
 */
export function standInBox(b: Building): StandInBox {
  const ring =
    signedArea(b.footprint) < 0 ? [...b.footprint].reverse() : b.footprint;
  const out: StandInBox = { positions: [], normals: [], uvs: [], indices: [] };
  const h = b.height;
  for (let i = 0; i < ring.length; i++) {
    const [x0, z0] = ring[i] ?? [0, 0];
    const [x1, z1] = ring[(i + 1) % ring.length] ?? [0, 0];
    const len = Math.hypot(x1 - x0, z1 - z0);
    // outward is to the right of a walk around the ring in this winding
    const nx = len > 0 ? (z1 - z0) / len : 0;
    const nz = len > 0 ? -(x1 - x0) / len : 0;
    const base = out.positions.length / 3;
    out.positions.push(x0, 0, z0, x1, 0, z1, x1, h, z1, x0, h, z0);
    for (let k = 0; k < 4; k++) out.normals.push(nx, 0, nz);
    const u = len / STAND_IN.bay;
    const v = h / STAND_IN.floor;
    out.uvs.push(0, 0, u, 0, u, v, 0, v);
    // which way round faces outward is checked by standIn.test.ts
    out.indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  }
  const roof = out.positions.length / 3;
  for (const [x, z] of ring) {
    out.positions.push(x, h, z);
    out.normals.push(0, 1, 0);
    out.uvs.push(0, 0);
  }
  for (let i = 1; i < ring.length - 1; i++)
    out.indices.push(roof, roof + i + 1, roof + i);
  return out;
}

/** Triangles the stand-in costs for these buildings, all drawn. */
export function standInTriangles(buildings: readonly Building[]): number {
  let n = 0;
  for (const b of buildings)
    n += b.footprint.length * 2 + (b.footprint.length - 2);
  return n;
}
