// Verifies the generated real-city chunk cost table in src/game/ matches the
// live realFacade.ts chunkGeometry output (chunk count, keys, centers, triangle
// counts and non-empty material groups).
import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILDINGS, type Building } from "../../../game/city/layout.ts";
import { REAL_CITY_CHUNKS } from "../../../game/city/buildings/realCityCosts.generated.ts";
import {
  type Attachments,
  CHUNK,
  chunkGeometry,
  chunkKey,
} from "./realFacade.ts";

test("REAL_CITY_CHUNKS matches chunkGeometry for every built chunk", () => {
  const byChunk = new Map<string, Building[]>();
  for (const b of BUILDINGS) {
    const key = chunkKey(b);
    const list = byChunk.get(key) ?? [];
    list.push(b);
    byChunk.set(key, list);
  }
  const actual = [...byChunk.entries()]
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
  assert.deepEqual(REAL_CITY_CHUNKS, actual);
});
