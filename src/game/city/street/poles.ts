// Wooden utility poles along the side streets (not the avenues, which NYC
// buries), with their lines sagging between them: the poles stand in the
// sidewalk a step back from the curb, one every POLE_STEP meters on one side
// of each street, clear of the corners; each span's four wires hang from the
// top crossarm's pins in a shallow catenary. Pure data: MeshyStreet
// instances the pole model (art/city/trim_kit.py) and Wires.tsx draws the
// spans.
import { ROAD_EDGES, ROAD_NODES } from "../layout.ts";

/** A pole's foot and its yaw: the model's x axis (the crossarm) turned
 * across the street, toward the road, so the wires run along it. */
export type Pole = { x: number; z: number; yaw: number };
/** One wire between two poles' pins, world meters; `sag` is its drop at mid-span. */
export type Span = {
  from: [number, number, number];
  to: [number, number, number];
  sag: number;
};

/** Streets this wide (meters) or narrower get poles; wider roads are avenues. */
export const POLE_STREET_WIDTH = 10;
/** Meters between poles along a street. */
export const POLE_STEP = 36;
/** The top crossarm's pins, meters above the foot (the model's arm is at 9.8). */
export const WIRE_HEIGHT = 9.94;
/** The pins along the crossarm, meters from the pole. */
const PINS = [-1.0, -0.5, 0.5, 1.0] as const;
/** A pole stands this far beyond the curb, in the sidewalk. */
const CURB_SETBACK = 0.7;
/** Corners are kept clear: no pole within this much of a node. */
const CORNER = 18;
/** Meters each wire drops at mid-span. */
const SAG = 0.55;

/** Walks every narrow street's right-hand sidewalk placing poles, and strings
 * four wires between each neighboring pair. */
function build(): { poles: Pole[]; spans: Span[] } {
  const poles: Pole[] = [];
  const spans: Span[] = [];
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  for (const e of ROAD_EDGES) {
    if (e.width > POLE_STREET_WIDTH) continue;
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) continue;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    // the right-hand sidewalk, walking from `from` to `to`; the road lies
    // back across the curb along (uz, -ux)
    const off = e.width / 2 + CURB_SETBACK;
    const yaw = Math.atan2(ux, uz);
    let last: Pole | null = null;
    for (let s = CORNER; s <= len - CORNER; s += POLE_STEP) {
      const pole = {
        x: a[0] + ux * s - uz * off,
        z: a[1] + uz * s + ux * off,
        yaw,
      };
      poles.push(pole);
      if (last)
        for (const pin of PINS)
          spans.push({
            from: [last.x + uz * pin, WIRE_HEIGHT, last.z - ux * pin],
            to: [pole.x + uz * pin, WIRE_HEIGHT, pole.z - ux * pin],
            sag: SAG,
          });
      last = pole;
    }
  }
  return { poles, spans };
}

const built = build();
/** Every utility pole in the city. */
export const POLES: readonly Pole[] = built.poles;
/** Every wire between neighboring poles (four per pair of poles). */
export const WIRE_SPANS: readonly Span[] = built.spans;
