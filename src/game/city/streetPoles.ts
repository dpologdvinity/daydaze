// Where the client stands pole-like street furniture that the dressing and
// layout data don't list: the green street-name corner poles (StreetSigns),
// and MeshyStreet's street lights, mast-arm signals and wooden utility poles.
// Pure, so the client draws from it and the spot shots (spots.ts) keep clear.
import { ROAD_EDGES, ROAD_NODES } from "./layout.ts";
import { POLES } from "./poles.ts";
import type { Vec2 } from "../walk.ts";

/** A prop's foot and yaw, the shape MeshyStreet instances. */
export type Spot = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  flat?: boolean;
};

/** Corners of every crossing: the four sidewalk corners, each with the yaw
 * that faces the street. */
export function crossings(): { x: number; z: number; corners: Spot[] }[] {
  const out: { x: number; z: number; corners: Spot[] }[] = [];
  for (const n of ROAD_NODES) {
    const [x, z] = n.position;
    const d = 8.6;
    out.push({
      x,
      z,
      corners: [
        { x: x + d, y: 0, z: z - d, yaw: Math.PI * 1.25 },
        { x: x - d, y: 0, z: z - d, yaw: Math.PI * 0.75 },
        { x: x - d, y: 0, z: z + d, yaw: Math.PI * 0.25 },
        { x: x + d, y: 0, z: z + d, yaw: Math.PI * 1.75 },
      ],
    });
  }
  return out;
}

/** The mast-arm signal's foot at a crossing's north-west corner. */
export function signalSpot(nw: Spot): Spot {
  return { ...nw, x: nw.x - 0.4, z: nw.z - 0.4, yaw: 0 };
}

/** Street lights every 28 m down both sides of each road, turned to the curb. */
export function lightSpots(): Spot[] {
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const out: Spot[] = [];
  for (const e of ROAD_EDGES) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 30) continue;
    const ux = dx / len;
    const uz = dz / len;
    // the curb line: half the asphalt plus a step onto the sidewalk
    const off = e.width / 2 + 0.7;
    for (let s = 14; s < len - 12; s += 28) {
      for (const side of [1, -1]) {
        const x = a[0] + ux * s - uz * off * side;
        const z = a[1] + uz * s + ux * off * side;
        // the arm reaches over the road: face the centerline
        out.push({
          x,
          y: 0,
          z,
          yaw: Math.atan2(uz * side, ux * side) + Math.PI,
        });
      }
    }
  }
  return out;
}

/** The north-east sidewalk corner of every crossing, where the green
 * street-name pole stands. */
export function signCorner(p: Vec2): Vec2 {
  return [p[0] + 8.2, p[1] - 8.2];
}

/** Every pole-like foot the above place, for spot clearance. */
export function streetPolePoints(): Vec2[] {
  const out: Vec2[] = [];
  for (const n of ROAD_NODES) out.push(signCorner(n.position));
  for (const c of crossings()) {
    const nw = c.corners[1];
    if (nw) out.push([signalSpot(nw).x, signalSpot(nw).z]);
  }
  for (const l of lightSpots()) out.push([l.x, l.z]);
  for (const p of POLES) out.push([p.x, p.z]);
  return out;
}
