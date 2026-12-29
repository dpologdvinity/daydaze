// Flip City Gymnastics' fit-out beyond the apparatus: an 8 m ceiling of gray
// deck with steel trusses, round silver ducts and rows of 4500 K LED high
// bays, a navy stripe round the white block walls, the foam pit by the
// south-east corner (a rim and a heap of colored cubes), the still-rings
// frame at the north-west, chalk dust under the bars and the beam, and a stack
// of equipment crates against the east wall (the crates are a model). Built once
// in `useMemo`; the apparatus, spring floor, stands and judges are Gym.tsx's.

import * as THREE from "three";
import {
  BARS,
  BEAM,
  FLOOR_BOUNDS,
  FOAM_PIT,
  RINGS,
} from "../../../../game/venues/outdoors/gym.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { CYL, DOWN, Kit, UP, seeded } from "../../shops/food/real/kit.ts";

/** Floor to ceiling. */
export const H = 8;
/** Half the hall width in meters: the side walls stand at x = +/-15, beyond the +/-10 floor bounds. */
const HALL_X = 15;
/** North end of the ceiling and wall stripe: 2.6 m behind the floor's north edge (-z is north). */
const Z0 = FLOOR_BOUNDS.z0 - 2.6;
/** South end: 0.4 m past the floor's south edge (+z is south). */
const Z1 = FLOOR_BOUNDS.z1 + 0.4;
/** 4500 K LED high bays. */
const LED = hdr("#fff6ea", 2.6);
/** The wall stripe color. */
const NAVY = "#2a3f8a";
/** One gymnastics ring: a 12 cm radius, 1.2 cm tube torus, shared by both rings. */
const RING = new THREE.TorusGeometry(0.12, 0.012, 6, 20);

/** The chalk material, created on first use and shared by every smudge (never disposed; one per page). */
let chalk: THREE.MeshBasicMaterial | undefined;
/** A soft white smudge: chalk dust on the mat where hands go. */
function chalkMaterial() {
  chalk ??= new THREE.MeshBasicMaterial({
    map: canvasTex(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, "rgba(250,250,250,0.55)");
      g.addColorStop(1, "rgba(250,250,250,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return chalk;
}

/** Everything the hall adds, as one merged group in room coordinates (meters; +x east, +z south). */
export function buildGym(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(8811);
  const zc = (Z0 + Z1) / 2;

  // the ceiling deck: flat, facing down, so the elevated camera sees in
  kit.piece(
    "matte",
    DOWN,
    "#cdd0d6",
    [0, H - 0.003, zc],
    [HALL_X * 2, 1, Z1 - Z0],
  );
  // steel trusses across the hall, and purlins down it
  for (let x = -12; x <= 12; x += 4)
    kit.box("matte", "#7d828c", [x, H - 0.3, zc], [0.18, 0.5, Z1 - Z0]);
  for (let z = Z0 + 2; z < Z1; z += 4.5)
    kit.box("matte", "#8a8f98", [0, H - 0.15, z], [HALL_X * 2, 0.14, 0.12]);
  // two round silver ducts the length of the hall on hangers
  for (const z of [-3.5, 4.5]) {
    kit.piece(
      "metal",
      CYL,
      "#b8bcc4",
      [0, H - 1.1, z],
      [0.85, HALL_X * 2, 0.85],
      [0, 0, Math.PI / 2],
    );
    for (let x = -12; x <= 12; x += 6)
      kit.box("matte", "#555a62", [x, H - 0.6, z], [0.05, 1.0, 0.05]);
  }
  // LED high bays: a dark can with a bright lens, three rows
  for (const z of [-5.5, 0.5, 6])
    for (let x = -11; x <= 11; x += 5.5) {
      kit.cyl("matte", "#2a2d34", [x, H - 1.5, z], 0.5, 0.18);
      kit.box("matte", "#2a2d34", [x, H - 0.9, z], [0.03, 1.2, 0.03]);
      kit.piece("glow", DOWN, LED, [x, H - 1.6, z], [0.44, 1, 0.44]);
    }

  // a navy stripe round the walls, 1.2 m up
  kit.box("matte", NAVY, [0, 0.6, Z0 + 0.01], [HALL_X * 2, 1.2, 0.02]);
  for (const x of [-HALL_X + 0.01, HALL_X - 0.01])
    kit.box("matte", NAVY, [x, 0.6, zc], [0.02, 1.2, Z1 - Z0]);

  // the foam pit: a dark rim round a heap of cubes in four colors
  const fx = (FOAM_PIT.x0 + FOAM_PIT.x1) / 2;
  const fz = (FOAM_PIT.z0 + FOAM_PIT.z1) / 2;
  const fw = FOAM_PIT.x1 - FOAM_PIT.x0;
  const fd = FOAM_PIT.z1 - FOAM_PIT.z0;
  kit.box("matte", "#22262e", [fx, 0.3, fz], [fw, 0.6, fd]);
  for (let i = 0; i < 90; i++)
    kit.box(
      "matte",
      ["#2e7dff", "#ff4fb3", "#f4f4f8", "#ffb02e"][i % 4] ?? "#f4f4f8",
      [
        FOAM_PIT.x0 + 0.15 + rnd() * (fw - 0.3),
        0.55 + rnd() * 0.12,
        FOAM_PIT.z0 + 0.15 + rnd() * (fd - 0.3),
      ],
      [0.3, 0.3, 0.3],
      [rnd() * 0.5, rnd() * 3, rnd() * 0.5],
    );

  // still rings: two posts, a cross beam and two rings on straps
  const rx = (RINGS.x0 + RINGS.x1) / 2;
  const rz = (RINGS.z0 + RINGS.z1) / 2;
  for (const x of [RINGS.x0 + 0.1, RINGS.x1 - 0.1])
    kit.piece("metal", CYL, "#e8e8f0", [x, 2.75, rz], [0.09, 5.5, 0.09]);
  kit.box("metal", "#e8e8f0", [rx, 5.5, rz], [RINGS.x1 - RINGS.x0, 0.08, 0.08]);
  for (const dx of [-0.35, 0.35]) {
    kit.box("matte", "#f4e8d8", [rx + dx, 4.0, rz], [0.04, 3, 0.01]);
    kit.piece(
      "matte",
      RING,
      "#f4e8d8",
      [rx + dx, 2.45, rz],
      [1, 1, 1],
      [Math.PI / 2, 0, 0],
    );
  }
  kit.box("matte", "#2e5ec8", [rx, 0.04, rz], [2.4, 0.08, 1.6]);

  // chalk dust where the hands go: under the bars, along the beam, at the pit
  for (const [x, z, s] of [
    [BARS.x, BARS.z - 0.5, 1.4],
    [BARS.x, BARS.z + 0.5, 1.4],
    [BEAM.x, BEAM.z0 + 0.4, 1.0],
    [BEAM.x, BEAM.z1 - 0.4, 1.0],
    [fx - 1.3, fz, 1.2],
  ] as const)
    kit.mat(chalkMaterial(), UP, [x, 0.095, z], [s, 1, s]);

  return kit.build();
}
