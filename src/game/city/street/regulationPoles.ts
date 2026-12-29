// Where the regulation-sign poles stand: one every 26 m down both curbs of
// every road. Pure, so the client draws them (RegulationSigns) and the spot
// shots (spots.ts) keep clear of them.
import { ROAD_EDGES, ROAD_NODES } from "../layout.ts";
import { hash } from "../hash.ts";

/** One pole: its foot (world meters), its yaw (walker convention: 0 faces
 * +z) and which plate it carries. */
export type Spot = { x: number; z: number; yaw: number; sign: number };

/** A pole every 26 m down both curbs of every road, clear of the corners
 * (the first 21 m and last 16 m of each road are left bare), its plate
 * square to the road so a driver reads it. `sign` is the plate's index into
 * the client's six-plate atlas, picked by weight (30%, 20%, 12%, 10%, 20%,
 * 8% for 0 to 5). */
export function regulationPoles(): Spot[] {
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const out: Spot[] = [];
  ROAD_EDGES.forEach((e, k) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) return;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const off = e.width / 2 + 0.55;
    for (let s = 21, i = 0; s < len - 16; s += 26, i++) {
      for (const side of [1, -1]) {
        const r = hash(k * 13 + i, side * 7);
        const sign =
          r < 0.3
            ? 0
            : r < 0.5
              ? 1
              : r < 0.62
                ? 2
                : r < 0.72
                  ? 3
                  : r < 0.92
                    ? 4
                    : 5;
        out.push({
          x: a[0] + ux * s - uz * off * side,
          z: a[1] + uz * s + ux * off * side,
          // the plate spans across the road, so its face looks along it
          yaw: Math.atan2(ux, uz),
          sign,
        });
      }
    }
  });
  return out;
}
