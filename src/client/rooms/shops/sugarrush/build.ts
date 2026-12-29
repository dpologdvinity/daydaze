// Sugar Rush's static fit-out as one merged group. The real analog is a candy-
// themed pop lounge (the candy-store trade dressed as a club): bubblegum
// painted plaster over glossy baby-blue tile, candy-stripe pilasters, a black
// and white checker floor under the LED dance floor, a black ceiling with a
// lighting truss of par cans and moving heads, giant swirl lollipops hung over
// the floor, speaker stacks beside the DJ booth, an acrylic bar with bowls of
// candy and a back bar of apothecary jars lit from below, gumball machines by
// the door. Built once in `useMemo`; the dancers' podiums, the blow-up chairs,
// the butterflies and the sparkles stay the room's own components (see
// ../SugarRush.tsx, which builds this group). Layout (bar, DJ booth, chairs)
// comes from src/game/venues/dining/sugarRush.ts. Axes: +x east (the bar),
// +z south (the street door), -z north (the DJ wall).

import * as THREE from "three";
import {
  BAR,
  CHAIR_X,
  CHAIR_ZS,
  DJ,
} from "../../../../game/venues/dining/sugarRush.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  CYL,
  GLASS,
  Kit,
  SPHERE,
  contactShadows,
  seeded,
} from "../food/real/kit.ts";
import { poster, rug, stringLights } from "../../shared/details.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";
import { STICK } from "../../real/shop.ts";
import { ledStrip, movingHead, parCan, truss } from "../../real/bar.ts";

/** Side walls at x = +-6 and the back wall at z = -6, in meters (same as ../SugarRush.tsx). */
const WALL_X = 6;
const BACK_Z = -6;
/** Floor to ceiling in meters: a club room, 4.2 m. */
export const H = 4.2;
/** The two signature neon colors, shared with the room's lights and signs. */
export const PINK = "#ff6ac8";
export const BABY_BLUE = "#7fd8ff";
/** Unit 10-sided cylinder (scaled per use) for jars, bowls and lollipop discs. */
const CUP = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
/** Low-poly unit sphere for gumballs and candy. */
const BLOB = new THREE.SphereGeometry(0.5, 6, 4);

/**
 * Matte black paint for the ceiling plane the room adds at height `H`; paired
 * with a downward-facing plane, so it is culled when seen from above.
 */
export function ceilingMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: "#16101c", roughness: 0.95 });
}

/**
 * The floor map: a 2 by 2 black and white checker (each square 0.6 m, so a
 * 1.2 m repeat) with speckle and grout, repeated over the 12 by 12.4 m floor.
 * The caller owns and disposes the texture.
 */
export function checkerTexture(): THREE.CanvasTexture {
  const rnd = seeded(5);
  return canvasTex(
    256,
    256,
    (ctx) => {
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#e4e0e6" : "#1c1a22";
          ctx.fillRect(c * 128, r * 128, 128, 128);
        }
      for (let i = 0; i < 500; i++) {
        ctx.fillStyle = `rgba(120,110,130,${0.03 + rnd() * 0.06})`;
        ctx.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 6, 1);
      }
      ctx.strokeStyle = "rgba(40,36,48,0.6)";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, 256, 256);
      ctx.strokeRect(128, 128, 1, 1);
    },
    [(WALL_X * 2) / 1.2, 12.4 / 1.2],
  );
}

/** A material of `n` alternating vertical bands of `a` and `b`, for the candy-stripe pilasters. */
function candyStripe(
  a: string,
  b: string,
  n: number,
): THREE.MeshStandardMaterial {
  const map = canvasTex(64, 64, (ctx) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? b : a;
      ctx.fillRect((i * 64) / n, 0, 64 / n + 1, 64);
    }
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.35 });
}

/** A swirl lollipop face: a spiral of two colors on a glossy disc. */
function swirl(a: string, b: string): THREE.MeshStandardMaterial {
  const map = canvasTex(128, 128, (ctx) => {
    ctx.translate(64, 64);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? b : a;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 70, (i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2);
      ctx.fill();
    }
    // a twist: a translucent white spiral arm over the wedges
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 8;
    ctx.beginPath();
    for (let t = 0; t < 6.3 * 2; t += 0.1)
      ctx.lineTo(Math.cos(t) * (t * 5), Math.sin(t) * (t * 5));
    ctx.stroke();
  });
  return new THREE.MeshStandardMaterial({
    map,
    roughness: 0.15,
    metalness: 0.05,
  });
}

/** A gumball machine: a red base, a glass globe of colored balls, a coin slot. */
function gumball(kit: Kit, rnd: () => number, x: number, z: number) {
  kit.cyl("gloss", "#d8302f", [x, 0.22, z], 0.34, 0.44);
  kit.cyl("metal", "#cfd3d6", [x, 0.47, z], 0.3, 0.06);
  kit.mat(GLASS, SPHERE, [x, 0.75, z], [0.42, 0.42, 0.42]);
  const col = [PINK, BABY_BLUE, "#ffd84f", "#9b6cff", "#7fe08a", "#ff8a3d"];
  for (let i = 0; i < 14; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 0.12;
    kit.piece(
      "gloss",
      BLOB,
      col[i % col.length] ?? PINK,
      [x + Math.cos(a) * r, 0.64 + rnd() * 0.2, z + Math.sin(a) * r],
      [0.08, 0.08, 0.08],
    );
  }
  kit.cyl("metal", "#cfd3d6", [x, 0.98, z], 0.12, 0.05);
  kit.box("metal", "#8e9498", [x, 0.38, z + 0.17], [0.08, 0.1, 0.03]);
}

/**
 * Everything in the room except the parts that move, as one merged group (no
 * ceiling; see `ceilingMaterial`). The caller owns it and disposes it.
 */
export function buildSugar(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(6161);
  const plaster = surface("painted_plaster_wall", {
    scale: 0.5,
    color: "#f6b8da",
    roughness: 0.5,
  });
  const tile = surface("rounded_square_tiled_wall", {
    scale: 0.7,
    color: "#bfe8ff",
    roughness: 0.25,
  });
  const marble = surface("marble_01", {
    scale: 0.8,
    color: "#fff4fb",
    roughness: 0.2,
  });
  const stripePink = candyStripe("#ff9ac8", "#fff4fb", 8);
  const lead = [
    swirl("#ff6ac8", "#fff1fb"),
    swirl("#7fd8ff", "#fff1fb"),
    swirl("#ffd84f", "#ff8a3d"),
  ];

  // shell: painted plaster over a baby-blue tile wainscot with a chrome cap
  kit.mat(plaster, BOX, [0, H / 2, BACK_Z - 0.15], [WALL_X * 2 + 0.6, H, 0.3]);
  for (const s of [-1, 1])
    kit.mat(plaster, BOX, [s * (WALL_X + 0.15), H / 2, 0.1], [0.3, H, 12.6]);
  kit.mat(tile, BOX, [0, 0.6, BACK_Z + 0.02], [WALL_X * 2, 1.2, 0.04]);
  for (const s of [-1, 1])
    kit.mat(tile, BOX, [s * (WALL_X - 0.02), 0.6, 0.1], [0.04, 1.2, 12.4]);
  kit.box(
    "metal",
    "#e8ecf2",
    [0, 1.22, BACK_Z + 0.03],
    [WALL_X * 2, 0.04, 0.06],
  );
  for (const s of [-1, 1])
    kit.box(
      "metal",
      "#e8ecf2",
      [s * (WALL_X - 0.03), 1.22, 0.1],
      [0.06, 0.04, 12.4],
    );
  // candy-stripe pilasters in the corners and by the door
  for (const [x, z, w, d] of [
    [-5.75, BACK_Z + 0.2, 0.5, 0.4],
    [5.75, BACK_Z + 0.2, 0.5, 0.4],
    [-5.85, 5.9, 0.3, 0.5],
    [5.85, 5.9, 0.3, 0.5],
  ] as const)
    kit.mat(stripePink, BOX, [x, H / 2, z], [w, H, d]);

  // checker floor shadows: under the bar, the chairs and the DJ riser
  contactShadows(kit, [
    [
      (BAR.front + BAR.back) / 2,
      (BAR.z0 + BAR.z1) / 2,
      1.6,
      BAR.z1 - BAR.z0 + 0.6,
    ],
    [(DJ.x0 + DJ.x1) / 2, (DJ.z0 + DJ.z1) / 2, 3, 1.8],
  ]);

  // the lighting rig: two trusses of par cans and moving heads over the floor
  truss(kit, [0, 3.85, -1.6], 9, "x");
  truss(kit, [0, 3.85, 2.2], 9, "x");
  const hex = [PINK, BABY_BLUE, "#c9a2ff", "#fff1fb"];
  [-3.6, -1.2, 1.2, 3.6].forEach((x, i) => {
    parCan(kit, [x, 3.6, -1.6], [-x * 0.1, -1, 0.7], hex[i % 4] ?? PINK);
    movingHead(
      kit,
      [x + 0.6, 3.7, 2.2],
      [-x * 0.1, -1, -0.5],
      hex[(i + 2) % 4] ?? BABY_BLUE,
    );
  });
  // giant lollipops on cords over the floor: a swirl disc and a white stick
  [-3.6, -2.2, -0.8, 0.8, 2.2, 3.6].forEach((x, i) => {
    const y = 3.0 - (i % 2) * 0.3;
    kit.piece(
      "matte",
      STICK,
      "#2b2825",
      [x, (H + y) / 2 + 0.2, -0.2],
      [0.012, H - y - 0.4, 0.012],
    );
    kit.mat(
      lead[i % 3] ?? swirl("#ff6ac8", "#fff"),
      CUP,
      [x, y, -0.2],
      [0.75, 0.05, 0.75],
      [Math.PI / 2, 0, 0],
    );
    kit.piece(
      "matte",
      STICK,
      "#fff4fb",
      [x, y - 0.65, -0.2],
      [0.035, 0.9, 0.035],
    );
  });

  // speaker stacks beside the DJ booth: two cabinets high, woofers and horns
  for (const s of [-1, 1])
    for (const [y, h] of [
      [0.45, 0.9],
      [1.35, 0.7],
    ] as const) {
      kit.box("matte", "#17151a", [s * 2.0, y, BACK_Z + 0.4], [0.7, h, 0.55]);
      kit.piece(
        "matte",
        CYL,
        "#26242b",
        [s * 2.0, y, BACK_Z + 0.69],
        [0.4, 0.02, 0.4],
        [Math.PI / 2, 0, 0],
      );
      kit.piece(
        "matte",
        CYL,
        "#26242b",
        [s * 2.0, y + (h > 0.8 ? 0.22 : 0), BACK_Z + 0.695],
        [0.12, 0.02, 0.12],
        [Math.PI / 2, 0, 0],
      );
    }

  // the bar: a dark body, a baby-blue acrylic front lit from below, a marble top
  const bl = BAR.z1 - BAR.z0;
  const bz = (BAR.z0 + BAR.z1) / 2;
  kit.box(
    "matte",
    "#2a2c46",
    [(BAR.front + BAR.back) / 2, 0.52, bz],
    [BAR.back - BAR.front, 1.04, bl],
  );
  kit.mat(GLASS, BOX, [BAR.front - 0.015, 0.52, bz], [0.03, 1.0, bl]);
  ledStrip(
    kit,
    [BAR.front - 0.03, 0.06, bz],
    [0.03, 0.03, bl],
    hdr(BABY_BLUE, 2.2),
  );
  kit.mat(
    marble,
    BOX,
    [(BAR.front + BAR.back) / 2 - 0.05, 1.07, bz],
    [BAR.back - BAR.front + 0.1, 0.06, bl + 0.1],
  );
  kit.cyl("metal", "#e8ecf2", [BAR.front - 0.4, 0.2, bz], 0.04, bl, [
    Math.PI / 2,
    0,
    0,
  ]);
  // bowls of candy on the bar
  for (let i = 0; i < 4; i++) {
    const z = BAR.z0 + 0.6 + i * 1.2;
    kit.piece(
      "gloss",
      CUP,
      "#fff4fb",
      [BAR.front + 0.25, 1.13, z],
      [0.24, 0.07, 0.24],
    );
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.28;
      kit.piece(
        "gloss",
        BLOB,
        hex[k % 4] ?? PINK,
        [
          BAR.front + 0.25 + Math.cos(a) * 0.05,
          1.18 + (k % 3) * 0.02,
          z + Math.sin(a) * 0.05,
        ],
        [0.05, 0.05, 0.05],
      );
    }
  }

  // the back bar: glass shelves of apothecary jars, an LED line under each
  const wallX = WALL_X - 0.16;
  for (const [y, color] of [
    [1.95, PINK],
    [2.5, BABY_BLUE],
  ] as const) {
    kit.mat(GLASS, BOX, [wallX, y, bz], [0.26, 0.03, bl - 0.2]);
    ledStrip(
      kit,
      [wallX - 0.1, y - 0.03, bz],
      [0.02, 0.02, bl - 0.3],
      hdr(color, 2),
    );
    for (let k = 0; k < 14; k++) {
      const z = BAR.z0 + 0.25 + (k * (bl - 0.5)) / 13;
      const candy =
        [
          PINK,
          BABY_BLUE,
          "#ffd84f",
          "#9b6cff",
          "#7fe08a",
          "#ff8a3d",
          "#fff1fb",
        ][(k + (y > 2 ? 3 : 0)) % 7] ?? PINK;
      kit.mat(GLASS, CUP, [wallX, y + 0.17, z], [0.2, 0.3, 0.2]);
      kit.piece(
        "gloss",
        CUP,
        candy,
        [wallX, y + 0.14, z],
        [0.175, 0.22, 0.175],
      );
      kit.piece(
        "metal",
        CUP,
        "#e8ecf2",
        [wallX, y + 0.34, z],
        [0.12, 0.04, 0.12],
      );
    }
  }

  // gumball machines by the door
  for (const [x, z] of [
    [-5.0, 5.4],
    [5.0, 5.4],
    [5.0, 4.6],
  ] as const)
    gumball(kit, rnd, x, z);

  // flyers over the blow-up chairs, a fluffy rug under them, bulbs overhead
  [
    [-2.6, 1.7, 6],
    [-1.6, 2.0, 7],
    [-0.6, 1.65, 4],
    [0.4, 1.95, 5],
    [1.4, 1.7, 0],
    [2.4, 2.0, 6],
  ].forEach(([z, y, d]) =>
    poster(
      kit.batch,
      { x: -WALL_X + 0.03, y: y ?? 1.8, z: z ?? 0, ry: Math.PI / 2 },
      d ?? 0,
      0.55,
      0.72,
    ),
  );
  rug(
    kit.batch,
    { x: CHAIR_X + 0.2, z: ((CHAIR_ZS[0] ?? 0) + (CHAIR_ZS[2] ?? 0)) / 2 },
    1.4,
    5.4,
    "#ffb8e8",
  );
  stringLights(kit.batch, [-5.8, 4, -5.8], [5.8, 4, 5.8], 24, PINK, 0.5);
  stringLights(kit.batch, [5.8, 4, -5.8], [-5.8, 4, 5.8], 24, BABY_BLUE, 0.5);
  return kit.build();
}
