// Generates src/game/city/realCityCosts.generated.ts from the live
// realFacade.ts chunk builder so pure budget logic in src/game/ can price
// real-city facade chunks without importing three.js.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILDINGS, type Building } from "../src/game/city/layout.ts";
import {
  type Attachments,
  CHUNK,
  chunkGeometry,
  chunkKey,
} from "../src/client/city/realFacade.ts";

const root = resolve(fileURLToPath(import.meta.url), "../..");
const dest = resolve(root, "src/game/city/realCityCosts.generated.ts");

const byChunk = new Map<string, Building[]>();
for (const b of BUILDINGS) {
  const key = chunkKey(b);
  const list = byChunk.get(key) ?? [];
  list.push(b);
  byChunk.set(key, list);
}

const rows = [...byChunk.entries()]
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  .map(([key, list]) => {
    const out: Attachments = { ac: [], escape: [] };
    const geometry = chunkGeometry(list, out);
    const index = geometry.getIndex();
    const tris = Math.round((index ? index.count : 0) / 3);
    const calls = geometry.groups.filter((g) => g.count > 0).length;
    geometry.dispose();
    const [ix = 0, iz = 0] = key.split(",").map(Number);
    return {
      key,
      cx: (ix + 0.5) * CHUNK,
      cz: (iz + 0.5) * CHUNK,
      tris,
      calls,
    };
  });

const lines = [
  "// Exact geometry costs of each 64 m real-city chunk from realFacade.ts",
  "// (chunkGeometry with Attachments). Regenerate with:",
  "// node --experimental-strip-types scripts/generate-real-city-costs.ts",
  "// Do not edit by hand.",
  "",
  "export type RealCityChunkCost = {",
  "  readonly key: string;",
  "  readonly cx: number;",
  "  readonly cz: number;",
  "  readonly tris: number;",
  "  readonly calls: number;",
  "};",
  "",
  "export const REAL_CITY_CHUNKS: readonly RealCityChunkCost[] = [",
  ...rows.map(
    (r) =>
      `  { key: ${JSON.stringify(r.key)}, cx: ${r.cx}, cz: ${r.cz}, tris: ${r.tris}, calls: ${r.calls} },`,
  ),
  "];",
  "",
];

writeFileSync(dest, lines.join("\n"));
console.log(`wrote ${rows.length} real-city chunks to ${dest}`);
