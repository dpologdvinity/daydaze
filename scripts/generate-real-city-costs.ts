// Generates src/game/city/buildings/realCityCosts.generated.ts from the live
// realFacade.ts chunk builder so pure budget logic in src/game/ can price
// real-city facade chunks without importing three.js.
// Run after changing city buildings or realFacade.ts:
//   node --experimental-strip-types scripts/generate-real-city-costs.ts
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILDINGS, type Building } from "../src/game/city/layout.ts";
import {
  type Attachments,
  CHUNK,
  chunkGeometry,
  chunkKey,
} from "../src/client/city/buildings/realFacade.ts";

// Repo root (this file's grandparent folder) and the generated file's path.
const root = resolve(fileURLToPath(import.meta.url), "../..");
const dest = resolve(
  root,
  "src/game/city/buildings/realCityCosts.generated.ts",
);

// Group buildings by the facade chunk they render in.
const byChunk = new Map<string, Building[]>();
for (const b of BUILDINGS) {
  const key = chunkKey(b);
  const list = byChunk.get(key) ?? [];
  list.push(b);
  byChunk.set(key, list);
}

// Per chunk: triangle count, draw calls (non-empty material groups) and the
// XZ radius from the chunk center that encloses all its vertices.
const rows = [...byChunk.entries()]
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([key, list]) => {
    const out: Attachments = { ac: [], escape: [] };
    const geometry = chunkGeometry(list, out);
    const index = geometry.getIndex();
    const tris = Math.round((index ? index.count : 0) / 3);
    const calls = geometry.groups.filter((g) => g.count > 0).length;
    const [ix = 0, iz = 0] = key.split(",").map(Number);
    const cx = (ix + 0.5) * CHUNK;
    const cz = (iz + 0.5) * CHUNK;
    const pos = geometry.getAttribute("position");
    let maxR2 = 0;
    for (let i = 0; i < pos.count; i++) {
      const dx = pos.getX(i) - cx;
      const dz = pos.getZ(i) - cz;
      const r2 = dx * dx + dz * dz;
      if (r2 > maxR2) maxR2 = r2;
    }
    const radius = Math.ceil(Math.sqrt(maxR2) * 10) / 10;
    geometry.dispose();
    return {
      key,
      cx,
      cz,
      radius,
      tris,
      calls,
    };
  });

// The generated module's text; the header there tells readers not to hand-edit it.
const lines = [
  "// Exact geometry costs of each 64 m real-city chunk from realFacade.ts",
  "// (chunkGeometry with Attachments). Regenerate with:",
  "// node --experimental-strip-types scripts/generate-real-city-costs.ts",
  "// Do not edit by hand.",
  "",
  "/** What one 64 m chunk of real-city facade costs to draw. */",
  "export type RealCityChunkCost = {",
  '  /** The chunk\'s grid index "i,j" (x then z, counted from the world origin; the chunk spans i*64 to (i+1)*64 in x). */',
  "  readonly key: string;",
  "  /** The chunk's center in city meters (x east, z south). */",
  "  readonly cx: number;",
  "  readonly cz: number;",
  "  /** Conservative XZ bounding radius (m) from (cx, cz), rounded up to 0.1 m. */",
  "  readonly radius: number;",
  "  /** Triangles in the chunk's merged geometry. */",
  "  readonly tris: number;",
  "  /** Draw calls the chunk costs: one per non-empty material group of its merged geometry. */",
  "  readonly calls: number;",
  "};",
  "",
  "/** One row per chunk that has facades, sorted by key as text. */",
  "export const REAL_CITY_CHUNKS: readonly RealCityChunkCost[] = [",
  ...rows.map(
    (r) =>
      `  { key: ${JSON.stringify(r.key)}, cx: ${r.cx}, cz: ${r.cz}, radius: ${r.radius}, tris: ${r.tris}, calls: ${r.calls} },`,
  ),
  "];",
  "",
];

writeFileSync(dest, lines.join("\n"));
console.log(`wrote ${rows.length} real-city chunks to ${dest}`);
