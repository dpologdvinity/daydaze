// How Main Avenue wears under the El: the road is flat asphalt, and the
// trestle's shade is where a real avenue ages fastest. This lays out the
// marks, deterministically (hash.ts), as quads on the road: tire tracks down
// the lanes (denser at the lane centers), oil stains (the trains drip too),
// asphalt patches, storm drains in the curbs on the column line, and a few
// manhole covers. The client draws them from one atlas in one instanced mesh
// (AvenueWear.tsx); cross streets are left clear so the crosswalks stay
// crisp. The sun stripes through the deck's ties are a separate, lighter
// layer (SHADE_*), drawn as a texture band, not a mark.
import { hash } from "../hash.ts";
import { ROAD_EDGES, ROAD_NODES } from "../layout.ts";
import { EL_DECK_Y, EL_X0, EL_X1, trestleColumns } from "../traffic/el.ts";
import { roadBoxes } from "../street/streetPieces.ts";

/** The mark kinds: tire tracks, oil stains, asphalt patches, storm drains
 * and manhole covers. */
export type WearKind = "track" | "oil" | "patch" | "drain" | "cover";

/** A mark on the road: centered at (x, z), `sx` along the avenue by `sz` across, in meters. */
export type Wear = {
  kind: WearKind;
  x: number;
  z: number;
  sx: number;
  sz: number;
  /** Turn about y, so `sx` runs along a road that is not east-west. */
  yaw?: number;
};

/** Marks sit a hair over the road (its top is at 0.04) and the lane dashes. */
export const WEAR_Y = 0.047;
/** Each mark is one quad. */
export const WEAR_TRIANGLES = 2;

/** The avenue's road, z from -7 to 7 under the trestle. */
const HALF = 7;
/** Lane centers (the double yellow is at z = 0). */
const LANES: readonly number[] = [-3.5, 3.5];
/** Cars' tires sit this far either side of a lane's center. */
const TRACK_OFFSET = 0.78;
/** Keep clear of a cross street's mouth by this much. */
const CLEAR = 9;

/** The cross streets' x spans over the avenue. */
const crossings = (): [number, number][] =>
  roadBoxes()
    .filter((r) => r.z0 < 0 && r.z1 > 0 && r.x1 - r.x0 < 30)
    .map((r): [number, number] => [r.x0, r.x1]);

/** Whether `x` is within CLEAR (plus `reach`) of a cross street's span. */
const blocked = (x: number, spans: readonly [number, number][], reach = 0) =>
  spans.some(([a, b]) => x > a - CLEAR - reach && x < b + CLEAR + reach);

/**
 * Every other road's wear, laid out the same way along each edge of the road
 * graph: tire tracks in the lanes, oil where cars park, patches, a gutter
 * smear along each curb, a drain and a cover now and then. The avenue under
 * the El keeps avenueWear.
 */
export function roadWear(): Wear[] {
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const out: Wear[] = [];
  ROAD_EDGES.forEach((e, k) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) return;
    // the avenue's own wear covers the El span
    if (
      a[1] === 0 &&
      b[1] === 0 &&
      Math.abs(a[0]) <= 192 &&
      Math.abs(b[0]) <= 192
    )
      return;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const half = e.width / 2;
    // lane center: the road's half width less a 2.4 m parking strip, halved
    const lane = (half - 2.4) / 2;
    const yaw = Math.atan2(-uz, ux);
    const mark = (
      kind: WearKind,
      s: number,
      t: number,
      sx: number,
      sz: number,
    ) =>
      out.push({
        kind,
        x: a[0] + ux * s - uz * t,
        z: a[1] + uz * s + ux * t,
        sx,
        sz,
        yaw,
      });
    for (const side of [-1, 1]) {
      // tire tracks either side of each lane's center
      for (const tire of [-1, 1])
        for (let s = 12; s < len - 12;) {
          const l = 6 + 7 * hash(k, s, side, tire);
          const gap = 1 + 5 * hash(k, s, side, tire + 2);
          if (s + l < len - 12 && hash(k, s, side, tire + 4) < 0.6)
            mark("track", s + l / 2, side * lane + tire * TRACK_OFFSET, l, 0.5);
          s += l + gap;
        }
      // the gutter: a long smear along the curb
      mark("track", len / 2, side * (half - 0.3), len - 24, 0.55);
      // drains at the curb, every 32 m
      for (let s = 16; s < len - 12; s += 32)
        mark("drain", s, side * (half - 0.45), 1.1, 0.5);
    }
    // oil where cars park, patches in the lanes, a cover now and then
    for (let s = 12; s < len - 12; s += 7) {
      const r = hash(k, s, 11);
      if (r < 0.45)
        mark(
          "oil",
          s + 3 * hash(k, s, 12),
          (hash(k, s, 13) < 0.5 ? -1 : 1) * (half - 1.2) +
            (hash(k, s, 14) - 0.5),
          0.8 + 1.4 * hash(k, s, 15),
          0.7 + 1.0 * hash(k, s, 16),
        );
    }
    for (let s = 20; s < len - 16; s += 21)
      if (hash(k, s, 22) < 0.6)
        mark(
          "patch",
          s + 8 * hash(k, s, 21),
          (hash(k, s, 23) < 0.5 ? -1 : 1) * lane + (hash(k, s, 24) - 0.5) * 1.5,
          2.4 + 3 * hash(k, s, 25),
          1.4 + 1.2 * hash(k, s, 26),
        );
    for (let s = 30; s < len - 16; s += 40)
      if (hash(k, s, 31) < 0.7)
        mark("cover", s, (hash(k, s, 32) - 0.5) * 2 * lane, 0.9, 0.9);
  });
  return out;
}

/** Every mark along the avenue, west to east. */
export function avenueWear(): Wear[] {
  const out: Wear[] = [];
  const spans = crossings();
  const columns = trestleColumns(spans.map(([a, b]) => (a + b) / 2));
  // tire tracks: two dark streaks a lane, in runs of 6 to 13 m with gaps
  for (const lane of LANES)
    for (const side of [-1, 1]) {
      for (let x = EL_X0; x < EL_X1;) {
        const len = 6 + 7 * hash(x, lane, side, 1);
        const gap = 1 + 5 * hash(x, lane, side, 2);
        const at = x + len / 2;
        if (!blocked(at, spans, len / 2))
          out.push({
            kind: "track",
            x: at,
            z:
              lane + side * TRACK_OFFSET + (hash(x, lane, side, 3) - 0.5) * 0.3,
            sx: len,
            sz: 0.5 + 0.2 * hash(x, lane, side, 4),
          });
        x += len + gap;
      }
    }
  // oil: a blob every so often, most under the deck where the trains drip
  for (let x = EL_X0 + 4; x < EL_X1; x += 7) {
    const r = hash(x, 11);
    const z = (hash(x, 12) - 0.5) * 2 * (r < 0.6 ? 3 : HALF - 1);
    if (r < 0.55 && !blocked(x, spans))
      out.push({
        kind: "oil",
        x,
        z,
        sx: 0.8 + 1.6 * hash(x, 13),
        sz: 0.7 + 1.2 * hash(x, 14),
      });
  }
  // patches: cut-and-fill rectangles in the lanes
  for (let x = EL_X0 + 10; x < EL_X1; x += 21) {
    const at = x + 8 * hash(x, 21);
    if (hash(x, 22) < 0.6 && !blocked(at, spans, 2))
      out.push({
        kind: "patch",
        x: at,
        z: LANES[hash(x, 23) < 0.5 ? 0 : 1] + (hash(x, 24) - 0.5) * 2,
        sx: 2.4 + 3 * hash(x, 25),
        sz: 1.4 + 1.2 * hash(x, 26),
      });
  }
  // a storm drain in each curb on the column line, a cover every fourth pair
  columns.forEach((x, i) => {
    for (const side of [-1, 1])
      out.push({
        kind: "drain",
        x: x + 1.4,
        z: side * (HALF - 0.45),
        sx: 1.1,
        sz: 0.5,
      });
    if (i % 4 === 1)
      out.push({
        kind: "cover",
        x: x + 6,
        z: -2.6 + 5.2 * hash(x, 31),
        sx: 0.9,
        sz: 0.9,
      });
  });
  return out.sort((a, b) => a.x - b.x);
}

/** The deck's shade: a band down the avenue as wide as the deck and girders.
 * It runs 10 m past the El's ends (x0 to x1, m); `width` is the band's width
 * across the road and `tie` the spacing of the sun stripes (m). */
export const SHADE = {
  x0: EL_X0 - 10,
  x1: EL_X1 + 10,
  width: 6.4,
  tie: 2.4,
} as const;

/** How far across the road the deck's shadow falls for a sun direction (toward the sun), meters, kept on the road. */
export function shadeOffset(sun: readonly [number, number, number]): number {
  const [, dy, dz] = sun;
  if (dy <= 0.05) return 0;
  // (+ 0 turns a -0 into 0)
  return Math.max(-4, Math.min(4, (-dz / dy) * EL_DECK_Y)) + 0;
}
