// All the city's undergrowth for CityPark.tsx to draw near the player: the
// park's lawns and beds (park.ts), Suburbia's front lawns, the rings of grass
// round street trees (the tree pits on Park Avenue and the cross streets),
// the dune grass along the beach and the street's greenery (vegetation.ts).
// Pure and deterministic.
import { hash } from "./hash.ts";
import {
  GALLERY_Z,
  PROPS,
  SUBURB_LAWNS,
  WEST_EDGE,
  EAST_EDGE,
} from "./layout.ts";
import { DECK } from "./buildings/boardwalk.ts";
import { STREET_GROWTH } from "./street/vegetation.ts";
import { parkGrowth, type Growth, type GrowthKind } from "./park/park.ts";

/** One undergrowth instance at (x, z) with a hash-stable yaw and a scale of
 * `scale` times 0.8 to 1.3, so repeats never look cloned; `i` is the hash salt. */
const grow = (
  kind: GrowthKind,
  x: number,
  z: number,
  i: number,
  scale = 1,
): Growth => ({
  kind,
  x,
  z,
  yaw: hash(x, z, i) * Math.PI * 2,
  scale: scale * (0.8 + hash(x, z, i + 1) * 0.5),
});

/** Tufts over each front lawn, on a jittered 1.5 m grid. */
export function lawnGrowth(): Growth[] {
  const out: Growth[] = [];
  for (const lawn of SUBURB_LAWNS) {
    const xs = lawn.polygon.map(([x]) => x);
    const zs = lawn.polygon.map(([, z]) => z);
    const [x0, x1, z0, z1] = [
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...zs),
      Math.max(...zs),
    ];
    for (let gx = x0 + 0.7; gx < x1; gx += 1.5)
      for (let gz = z0 + 0.7; gz < z1; gz += 1.5) {
        const x = gx + (hash(gx, gz, 80) - 0.5) * 1.1;
        const z = gz + (hash(gx, gz, 81) - 0.5) * 1.1;
        if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        out.push(grow(hash(gx, gz, 82) < 0.3 ? "wispy" : "grass", x, z, 83));
      }
  }
  return out;
}

/** Shrubs for a front yard, in the order they are dealt along its borders. */
const YARD_SHRUBS = ["bush", "privet", "bush", "laurel", "juniper"] as const;

/**
 * Shrubs for each front lawn (high tier only): a low clipped border along the
 * sidewalk with a gap for the front path, and foundation planting against the
 * house with a gap at the door, so a yard reads as kept.
 */
export function yardShrubs(): Growth[] {
  const out: Growth[] = [];
  for (const lawn of SUBURB_LAWNS) {
    const xs = lawn.polygon.map(([x]) => x);
    const zs = lawn.polygon.map(([, z]) => z);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const mid = (x0 + x1) / 2;
    // the house stands on the side away from Gallery Row's avenue
    const north = z1 < GALLERY_Z;
    const sidewalk = north ? z1 - 0.9 : z0 + 0.9;
    const wall = north ? z0 + 1.1 : z1 - 1.1;
    for (const [z, step, gap, seed] of [
      [sidewalk, 1.7, 1.6, 120],
      [wall, 2.3, 1.8, 130],
    ] as const)
      for (let x = x0 + 1.2, i = 0; x < x1 - 0.8; x += step, i++) {
        if (Math.abs(x - mid) < gap || hash(x, z, seed) < 0.15) continue;
        const kind =
          YARD_SHRUBS[Math.floor(hash(x, z, seed + 1) * YARD_SHRUBS.length)] ??
          "bush";
        out.push({ ...grow(kind, x, z, seed + 2, 1.25), detail: true });
      }
  }
  return out;
}

/** A ring of grass and ferns round every street tree: the tree pit. */
export function treePitGrowth(): Growth[] {
  const out: Growth[] = [];
  for (const p of PROPS) {
    if (p.kind !== "tree") continue;
    const [px, pz] = p.position;
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2 + hash(px, pz, 90) * 2;
      const r = 1.0 + hash(px, pz, 91 + k) * 0.4;
      out.push(
        grow(
          k % 3 === 0 ? "fern" : "grass",
          px + Math.cos(a) * r,
          pz + Math.sin(a) * r,
          92,
          0.8,
        ),
      );
    }
  }
  return out;
}

/** Dune grass in a band along the beach, just seaward of the deck: clumps of
 * five knee-high tufts (drawn on the low tier too, out to a long way). */
export function duneGrowth(): Growth[] {
  const out: Growth[] = [];
  for (let x = WEST_EDGE + 4; x < EAST_EDGE - 4; x += 2.4) {
    // leave the pier's approach (x = 24, PIER.x) clear, and thin the rest
    if (Math.abs(x - 24) < 6 || hash(x, 100) < 0.3) continue;
    const z = DECK.z1 + 1.4 + hash(x, 101) * 4.2;
    for (let k = 0; k < 5; k++)
      out.push(
        grow(
          "dune",
          x + (hash(x, 104 + k) - 0.5) * 1.1,
          z + (hash(x, 107 + k) - 0.5) * 0.9,
          103 + k,
        ),
      );
  }
  return out;
}

/** Every undergrowth instance, concatenated once at load for CityPark.tsx. */
export const ALL_GROWTH: readonly Growth[] = [
  ...parkGrowth(),
  ...lawnGrowth(),
  ...yardShrubs(),
  ...treePitGrowth(),
  ...duneGrowth(),
  ...STREET_GROWTH,
];
