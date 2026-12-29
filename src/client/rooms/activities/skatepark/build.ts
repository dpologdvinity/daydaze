// Concrete Wave's fit-out beyond the pipe, bowl and funbox: the lot's poured
// concrete out to the horizon, black tire marks and scuffs on the deck,
// a 1.2 m quarter pipe against the north wall with steel coping, a five-step
// stair set with a handrail, two low ledges with steel edges, chain-link
// fence down both sides, sodium floodlights at the corners, stickers on the
// graffiti wall, spray cans on a crate, the "skate at your own risk" board
// and bench legs. Built once in `useMemo`; the benches, boombox and crate are
// models placed by Skatepark.tsx. Room meters; +x east, +z south (the north
// wall, with the quarter pipe and graffiti, is at z0).

import * as THREE from "three";
import {
  BENCHES,
  FLOOR_BOUNDS,
  LEDGES,
  QUARTER,
  STAIRS,
} from "../../../../game/venues/outdoors/skatepark.ts";
import {
  CYL,
  FACE,
  HAND,
  Kit,
  PRINT,
  UP,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { wireGeometry, wireMaterial } from "../../real/outdoor.ts";

const { x0, x1, z0, z1 } = FLOOR_BOUNDS;
/** Poured concrete for the ramps, stairs and ledges. */
const CONCRETE = "#bab8b4";
/** Coping, rails and ledge edges. */
const STEEL = "#d8dce0";
/** The sodium floodlights' orange-yellow, pushed past 1 so it blooms. */
const SODIUM = hdr("#ffb45a", 2.8);
/** Sticker and spray-can colors, cycled. */
const COLORS = [
  "#ff4fb3",
  "#4fe3ff",
  "#ffd84f",
  "#7dff6b",
  "#b06bff",
  "#ff8a3d",
];

/** The tire-mark material, created on first use and shared (never disposed). */
let mark: THREE.MeshBasicMaterial | undefined;
/** A soft dark streak: a tire mark or a scuff. */
function markMaterial() {
  mark ??= new THREE.MeshBasicMaterial({
    map: canvasTex(128, 32, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 128, 0);
      g.addColorStop(0, "rgba(10,10,12,0)");
      g.addColorStop(0.2, "rgba(10,10,12,0.5)");
      g.addColorStop(0.8, "rgba(10,10,12,0.5)");
      g.addColorStop(1, "rgba(10,10,12,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 10, 128, 12);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  return mark;
}

/** The quarter pipe's concrete, as a profile (x along the ramp, y up)
 * extruded `width` along z, then turned so it climbs toward the north: a 1.2 m
 * radius curve from the floor up to a flat deck 0.8 m deep. The foot is at the
 * origin and the geometry runs `width` toward +x; the caller translates it. */
function quarterGeometry(width: number): THREE.BufferGeometry {
  const r = 1.2; // the curve's radius, which is also the lip height
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  for (let i = 1; i <= 14; i++) {
    const a = (Math.PI / 2) * (i / 14);
    shape.lineTo(Math.sin(a) * r, r - Math.cos(a) * r);
  }
  shape.lineTo(r + 0.8, r);
  shape.lineTo(r + 0.8, 0);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: false,
  });
  // profile x -> -z (climbing north), extrusion z -> +x
  g.rotateY(Math.PI / 2);
  return g;
}

/** The "skate at your own risk" sign. */
function risk() {
  return sign("skate-risk", 256, 192, (ctx, w, h) => {
    ctx.fillStyle = "#f6d83a";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#16161a";
    ctx.fillRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = "#f6d83a";
    ctx.textAlign = "center";
    ctx.font = `bold 34px ${PRINT}`;
    ctx.fillText("SKATE AT", w / 2, 56);
    ctx.fillText("YOUR OWN RISK", w / 2, 98);
    ctx.font = `24px ${HAND}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText("helmets recommended", w / 2, 140);
    ctx.fillText("no bikes, no scooters", w / 2, 170);
  });
}

/** Everything the park adds, as one merged group in room coordinates (meters). */
export function buildSkatepark(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(6161);
  const cz = (z0 + z1) / 2;

  // the lot: poured concrete round the park (160 m square, just under the
  // floor), out of sight under the fog
  kit.piece("matte", UP, "#a9a7a3", [0, -0.012, 0], [160, 1, 160]);

  // tire marks and scuffs on the deck, seeded so they never move
  for (let i = 0; i < 34; i++)
    kit.mat(
      markMaterial(),
      UP,
      [x0 + 1 + rnd() * (x1 - x0 - 2), 0.004, z0 + 1 + rnd() * (z1 - z0 - 2)],
      [1.2 + rnd() * 2.4, 1, 0.12 + rnd() * 0.12],
      [0, rnd() * Math.PI, 0],
    );

  // the quarter pipe: concrete and a steel coping tube along its lip
  const qw = QUARTER.x1 - QUARTER.x0;
  const quarter = quarterGeometry(qw);
  quarter.translate(QUARTER.x0, 0, QUARTER.z1);
  kit.piece("matte", quarter, CONCRETE, [0, 0, 0], [1, 1, 1]);
  kit.piece(
    "metal",
    CYL,
    STEEL,
    [QUARTER.x0 + qw / 2, 1.2, QUARTER.z1 - 1.2],
    [0.1, qw, 0.1],
    [0, 0, Math.PI / 2],
  );

  // the stair set: five steps up toward the east, a landing, a handrail
  const sw = STAIRS.z1 - STAIRS.z0;
  const sx = STAIRS.x1 - STAIRS.x0;
  const run = (sx - 1.2) / 5;
  for (let i = 0; i < 5; i++) {
    const left = STAIRS.x0 + i * run;
    kit.box(
      "matte",
      CONCRETE,
      [
        (left + STAIRS.x1) / 2,
        (0.17 * (i + 1)) / 2,
        (STAIRS.z0 + STAIRS.z1) / 2,
      ],
      [STAIRS.x1 - left, 0.17 * (i + 1), sw],
    );
  }
  const railZ = STAIRS.z1 + 0.12;
  const rise = 0.17 * 5;
  const len = Math.hypot(sx - 1.2, rise);
  kit.piece(
    "metal",
    CYL,
    STEEL,
    [STAIRS.x0 + (sx - 1.2) / 2, 0.95 + rise / 2, railZ],
    [0.05, len, 0.05],
    [0, 0, Math.atan2(rise, sx - 1.2) - Math.PI / 2],
  );
  for (const t of [0.05, 0.5, 0.95])
    kit.piece(
      "metal",
      CYL,
      "#8a8e94",
      [STAIRS.x0 + t * (sx - 1.2), (0.95 + rise * t) / 2, railZ],
      [0.04, 0.95 + rise * t, 0.04],
    );

  // low ledges with a steel angle on the grinding edge
  for (const l of LEDGES) {
    const w = l.x1 - l.x0;
    kit.box(
      "matte",
      CONCRETE,
      [(l.x0 + l.x1) / 2, 0.2, (l.z0 + l.z1) / 2],
      [w, 0.4, l.z1 - l.z0],
    );
    kit.box(
      "metal",
      STEEL,
      [(l.x0 + l.x1) / 2, 0.41, l.z1 - 0.02],
      [w, 0.03, 0.08],
    );
    kit.box(
      "metal",
      STEEL,
      [(l.x0 + l.x1) / 2, 0.36, l.z1 + 0.01],
      [w, 0.1, 0.02],
    );
  }

  // chain-link fence on both sides, 2.4 m on posts every 3 m
  const wire = wireMaterial();
  for (const x of [x0 - 0.05, x1 + 0.05]) {
    kit.mat(
      wire,
      wireGeometry(z1 - z0 + 1, 2.4),
      [x, 1.2, cz],
      [1, 1, 1],
      [0, Math.PI / 2, 0],
    );
    kit.box("matte", "#4a4f58", [x, 2.4, cz], [0.06, 0.06, z1 - z0 + 1]);
    for (let z = z0; z <= z1 + 0.01; z += 3)
      kit.piece("matte", CYL, "#4a4f58", [x, 1.2, z], [0.08, 2.4, 0.08]);
  }

  // sodium floods on 7 m poles at the four corners
  for (const [px, pz] of [
    [x0 + 0.3, z0 + 0.3],
    [x1 - 0.3, z0 + 0.3],
    [x0 + 0.3, z1 - 0.3],
    [x1 - 0.3, z1 - 0.3],
  ] as const) {
    kit.piece("metal", CYL, "#6a6f78", [px, 3.5, pz], [0.14, 7, 0.14]);
    kit.box(
      "matte",
      "#3a3d44",
      [px, 7.05, pz],
      [0.9, 0.18, 0.4],
      [0, Math.atan2(-px, -pz), 0],
    );
    kit.box(
      "glow",
      SODIUM,
      [px - Math.sign(px) * 0.12, 6.9, pz - Math.sign(pz) * 0.12],
      [0.7, 0.04, 0.3],
      [0.3, Math.atan2(-px, -pz), 0],
    );
  }

  // stickers on the graffiti wall
  for (let i = 0; i < 26; i++)
    kit.piece(
      "matte",
      FACE,
      COLORS[i % COLORS.length] ?? "#ff4fb3",
      [x0 + 1 + rnd() * (x1 - x0 - 2), 0.4 + rnd() * 1.6, z0 - 0.06],
      [0.12 + rnd() * 0.12, 0.1 + rnd() * 0.1, 1],
      [0, 0, (rnd() - 0.5) * 0.6],
    );

  // spray cans on a crate by the wall (the crate is a model)
  for (let i = 0; i < 6; i++) {
    const px = -12.5 + (i % 3) * 0.13;
    const pz = z0 + 0.5 + Math.floor(i / 3) * 0.14;
    kit.cyl(
      "gloss",
      COLORS[i % COLORS.length] ?? "#ff4fb3",
      [px, 0.43, pz],
      0.07,
      0.2,
    );
    kit.cyl("matte", "#222", [px, 0.56, pz], 0.05, 0.05);
  }

  // the risk board on two posts at the south edge, facing south (the street side)
  for (const x of [-4.2, -3.1])
    kit.box("matte", "#4a3a2a", [x, 0.6, z1 - 0.4], [0.07, 1.2, 0.07]);
  kit.mat(risk(), FACE, [-3.65, 1.3, z1 - 0.34], [1.1, 0.83, 1]);

  // steel legs under the bleacher-side benches
  for (const b of BENCHES) {
    const bx = (b.x0 + b.x1) / 2;
    for (const z of [b.z0 + 0.15, b.z1 - 0.15])
      kit.box("metal", "#2a2d33", [bx, 0.2, z], [0.4, 0.4, 0.06]);
  }
  return kit.build();
}
