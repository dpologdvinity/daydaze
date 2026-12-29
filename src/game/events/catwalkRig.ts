// Where the Catwalk's instanced set dressing goes: the lighting rig's truss and
// stage lights, the vanity mirrors' bulbs, the shirts on the garment rails and
// the chandeliers. Pure placement data, in room meters, so the client scene
// (`catwalk/Dressing.tsx`) only draws it and the layout is tested here.
import { RAILS, VANITIES } from "./catwalk.ts";

/** One instance: its position, and its turn about y (and optionally about z). */
export type Spot = { x: number; y: number; z: number; ry: number; rz?: number };

/** Height of the lighting rig's underside, in a 7 m hall. */
export const TRUSS_Y = 5.6;
/** One truss segment is 1.25 m long and 0.29 m square. */
export const SEG = 1.25;
/** Truss cross-section (a square), meters. */
export const TRUSS_SIZE = 0.29;
/** The rig's two rails run down the runway at this distance either side of it. */
export const RAIL_X = 2.5;

/** Two rails down the runway's sides and four cross trusses between them. */
export const TRUSS_SPOTS: readonly Spot[] = (() => {
  const y = TRUSS_Y - TRUSS_SIZE;
  const out: Spot[] = [];
  for (const side of [-1, 1])
    for (let i = 0; i < 10; i++)
      out.push({
        x: side * RAIL_X,
        y,
        z: -9.5 + SEG / 2 + i * SEG,
        ry: Math.PI / 2,
      });
  for (const z of [-9.5, -5.75, -2, 1.75])
    for (let i = 0; i < 4; i++) out.push({ x: -1.875 + i * SEG, y, z, ry: 0 });
  return out;
})();

/** Stage lights hang off both rails, each turned in toward the runway. */
export const LIGHT_SPOTS: readonly Spot[] = [-1, 1].flatMap((side) =>
  [-9, -7.4, -5.8, -4.2, -2.6, -1, 0.6, 2.2].map((z): Spot => ({
    x: side * RAIL_X,
    y: TRUSS_Y - TRUSS_SIZE - 0.5,
    z,
    ry: side < 0 ? Math.PI / 2 : -Math.PI / 2,
  })),
);

/** Hollywood bulbs around each vanity's oval mirror, in the vanity's own
 * frame (its front is +z): center, radii and how many. */
export const BULBS = 14;
/** The oval mirror's height above the floor, its offset toward the wall (z),
 * and its half-width and half-height, meters. */
export const MIRROR = { y: 1.19, z: -0.03, rx: 0.3, ry: 0.35 } as const;
export const BULB_SPOTS: readonly Spot[] = VANITIES.flatMap((p) =>
  Array.from({ length: BULBS }, (_, k): Spot => {
    const a = (k / BULBS) * Math.PI * 2;
    // rotate the vanity-local offset by its yaw (about y) into the room
    const lx = Math.cos(a) * MIRROR.rx;
    const lz = MIRROR.z;
    return {
      x: p.x + lx * Math.cos(p.yaw) + lz * Math.sin(p.yaw),
      y: MIRROR.y + Math.sin(a) * MIRROR.ry,
      z: p.z - lx * Math.sin(p.yaw) + lz * Math.cos(p.yaw),
      ry: 0,
    };
  }),
);

/** Pastel shirts hung along each garment rail's bar, each turned a little off
 * the bar so its front shows. */
export const SHIRT_COLORS = [
  "#ffb3d9",
  "#c9b3ff",
  "#b3ecff",
  "#fff2b3",
  "#ffd0b3",
] as const;
/** One hanger per shirt: five along each rail, alternately turned. */
export const HANGER_SPOTS: readonly (Spot & { color: string })[] =
  RAILS.flatMap((p, r) =>
    [-0.52, -0.26, 0, 0.26, 0.52].map((dz, i) => ({
      x: p.x,
      y: 0.85,
      z: p.z + dz,
      ry: Math.PI / 2 + (i % 2 ? 0.4 : -0.4),
      color: SHIRT_COLORS[(r + i) % SHIRT_COLORS.length] ?? "#ffffff",
    })),
  );

/** Chandeliers hung from the ceiling over the lobby and the seating (their
 * bottoms are 1.6 m under a 6.6 m hanging point). */
export const CHANDELIER_SPOTS: readonly Spot[] = [
  [-4.5, 4],
  [4.5, 4],
  [-5.4, -3],
  [5.4, -3],
].map(([x = 0, z = 0]) => ({ x, y: 6.6 - 1.6, z, ry: 0 }));
