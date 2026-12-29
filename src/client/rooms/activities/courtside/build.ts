// The Courtside Club's fit-out beyond the court: a clay club's dark-green
// windscreen along the north baseline with a flip-card scoreboard and rules
// sign, wire fence on the other three sides on posts, two ball baskets and a
// drag brush, a water cooler and bench legs and backs on the east side, and
// the clubhouse beyond the east fence: white clapboard, a green roof and a
// deep porch with a rail (the rocking chairs are a model in Courtside.tsx).
// Built once in `useMemo`, merged into one Kit; coordinates are room meters
// (+x east, +z south).

import * as THREE from "three";
import {
  BENCH_X,
  COURT,
  FLOOR_BOUNDS,
} from "../../../../game/venues/outdoors/courtside.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  CYL,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  sign,
} from "../../shops/food/real/kit.ts";
import { canvasTex } from "../../shared/materials.ts";

const { x0, x1, z0, z1 } = FLOOR_BOUNDS;
/** Height of the windscreen and wire fence, meters. */
const FENCE_H = 3.6;
/** Club green: windscreen, roof, signs. */
const GREEN = "#1f4a34";
/** Tennis-ball lime. */
const LIME = "#c6ff4f";

/** A wire-mesh diamond, alpha-cut: chain link at any length. */
const WIRE_MAP = canvasTex(32, 32, (ctx) => {
  ctx.clearRect(0, 0, 32, 32);
  ctx.strokeStyle = "#7f8a86";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(16, 0);
  ctx.lineTo(32, 16);
  ctx.lineTo(16, 32);
  ctx.closePath();
  ctx.stroke();
});
WIRE_MAP.wrapS = WIRE_MAP.wrapT = THREE.RepeatWrapping;
const WIRE = new THREE.MeshStandardMaterial({
  map: WIRE_MAP,
  alphaTest: 0.35,
  side: THREE.DoubleSide,
  roughness: 0.6,
  metalness: 0.4,
});
/** Clubhouse clapboard siding. */
const CLAP = surface("white_planks_clean", { scale: 1, color: "#f2efe6" });
/** Porch deck boards. */
const DECK = surface("weathered_plank_siding", { scale: 1, color: "#b08a62" });

/** A flat run of wire fence `len` long and `FENCE_H` high: UVs are scaled so
 * each diamond is 0.1 m across and the texture never stretches (this relies
 * on the map repeating). */
function wire(len: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(len, FENCE_H);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, uv.getX(i) * (len / 0.1), uv.getY(i) * (FENCE_H / 0.1));
  return g;
}

/** The scoreboard: green board, white flip cards. */
function scoreboard() {
  return sign("courtside-score", 512, 256, (ctx, w, h) => {
    ctx.fillStyle = "#16301f";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#e8e4d8";
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = "#e8e4d8";
    ctx.font = `bold 40px ${PRINT}`;
    ctx.textAlign = "left";
    ctx.fillText("HOME", 30, 100);
    ctx.fillText("GUEST", 30, 200);
    const cards: readonly (readonly string[])[] = [
      ["6", "4", "3", "40"],
      ["4", "6", "2", "30"],
    ];
    cards.forEach((row, r) =>
      row.forEach((c, i) => {
        const x = 200 + i * 75;
        const y = 56 + r * 100;
        ctx.fillStyle = "#f6f3ea";
        ctx.fillRect(x, y, 62, 60);
        ctx.fillStyle = "#14141a";
        ctx.fillRect(x, y + 29, 62, 2);
        ctx.font = `bold 38px ${PRINT}`;
        ctx.textAlign = "center";
        ctx.fillText(c, x + 31, y + 44);
        ctx.textAlign = "left";
      }),
    );
  });
}

/** The members' rules sign. */
function rules() {
  return sign("courtside-rules", 256, 352, (ctx, w, h) => {
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = GREEN;
    ctx.fillRect(0, 0, w, 64);
    ctx.fillStyle = "#f6f3ea";
    ctx.textAlign = "center";
    ctx.font = `bold 30px ${PRINT}`;
    ctx.fillText("MEMBERS' RULES", w / 2, 44);
    ctx.fillStyle = "#26262c";
    ctx.font = `26px ${HAND}`;
    [
      "Soft-soled shoes only",
      "Brush the court when done",
      "Quiet during points",
      "Call the lines kindly",
      "Book at the desk",
    ].forEach((l, i) => ctx.fillText(l, w / 2, 112 + i * 46));
  });
}

/** The clubhouse's name board over the porch. */
function nameBoard() {
  return sign("courtside-clubhouse", 512, 96, (ctx, w, h) => {
    ctx.fillStyle = GREEN;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f6f3ea";
    ctx.textAlign = "center";
    ctx.font = `bold 44px ${PRINT}`;
    ctx.fillText("COURTSIDE CLUB", w / 2, 62);
  });
}

/** A wire ball basket on a stand, full of lime balls. */
function basket(kit: Kit, x: number, z: number) {
  kit.piece("metal", CYL, "#9aa0a8", [x, 0.4, z], [0.012, 0.8, 0.012]);
  kit.cyl("metal", "#2a2e34", [x, 0.84, z], 0.38, 0.22);
  for (const dx of [-0.17, 0.17])
    kit.box("metal", "#9aa0a8", [x + dx, 0.2, z], [0.02, 0.4, 0.02]);
  for (let i = 0; i < 9; i++)
    kit.sphere(
      "gloss",
      LIME,
      [
        x + ((i % 3) - 1) * 0.08,
        0.98 + Math.floor(i / 6) * 0.05,
        z + (Math.floor(i / 3) % 2) * 0.08 - 0.04,
      ],
      [0.068, 0.068, 0.068],
    );
}

/** Everything the club adds, as one merged group in room coordinates. */
export function buildCourtside(): THREE.Group {
  const kit = new Kit();
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;

  // the north windscreen: dark-green fabric, a white band and the name
  kit.box(
    "matte",
    GREEN,
    [cx, FENCE_H / 2, z0 + 0.06],
    [x1 - x0, FENCE_H, 0.06],
  );
  kit.box(
    "matte",
    "#e8e4d8",
    [cx, FENCE_H - 0.1, z0 + 0.1],
    [x1 - x0, 0.06, 0.02],
  );
  kit.mat(scoreboard(), FACE, [-4.5, 2.2, z0 + 0.11], [2.4, 1.2, 1]);
  kit.mat(rules(), FACE, [4.5, 1.9, z0 + 0.11], [0.9, 1.24, 1]);

  // wire fence on the east, west and south sides, 3.6 m on posts about every 3 m
  kit.mat(
    WIRE,
    wire(z1 - z0),
    [x1 - 0.05, FENCE_H / 2, cz],
    [1, 1, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(
    WIRE,
    wire(z1 - z0),
    [x0 + 0.05, FENCE_H / 2, cz],
    [1, 1, 1],
    [0, Math.PI / 2, 0],
  );
  kit.mat(WIRE, wire(x1 - x0), [cx, FENCE_H / 2, z1 + 0.05], [1, 1, 1]);
  for (let z = z0; z <= z1 + 0.01; z += 3.1)
    for (const x of [x0 + 0.05, x1 - 0.05])
      kit.piece(
        "matte",
        CYL,
        "#2a4a3a",
        [x, FENCE_H / 2, z],
        [0.09, FENCE_H, 0.09],
      );
  for (let x = x0 + 3; x < x1; x += 3)
    kit.piece(
      "matte",
      CYL,
      "#2a4a3a",
      [x, FENCE_H / 2, z1 + 0.05],
      [0.09, FENCE_H, 0.09],
    );
  for (const x of [x0 + 0.05, x1 - 0.05])
    kit.box("matte", "#2a4a3a", [x, FENCE_H, cz], [0.07, 0.07, z1 - z0]);
  kit.box("matte", "#2a4a3a", [cx, FENCE_H, z1 + 0.05], [x1 - x0, 0.07, 0.07]);

  // two ball baskets behind the baselines, a drag brush against the windscreen
  basket(kit, -6.2, COURT.baseline + 1.1);
  basket(kit, 6.2, -COURT.baseline - 1.1);
  kit.box(
    "matte",
    "#4a3a2a",
    [-7.2, 0.9, z0 + 0.5],
    [1.5, 0.05, 0.05],
    [0.35, 0, 0],
  );
  kit.box(
    "matte",
    "#2a2d33",
    [-7.2, 0.5, z0 + 0.78],
    [1.4, 0.9, 0.03],
    [0.35, 0, 0],
  );

  // a water cooler and bench legs and backs by the east side
  kit.box("matte", "#e8e8ee", [BENCH_X + 0.6, 0.45, 3.4], [0.34, 0.9, 0.34]);
  kit.mat(GLASS, CYL, [BENCH_X + 0.6, 1.14, 3.4], [0.28, 0.46, 0.28]);
  kit.cyl("gloss", "#9ad8ff", [BENCH_X + 0.6, 1.08, 3.4], 0.24, 0.34);
  for (const bz of [5.5, 7.5])
    for (const dz of [-0.75, 0.75]) {
      kit.box(
        "matte",
        "#5a4a3a",
        [BENCH_X + 0.15, 0.2, bz + dz],
        [0.4, 0.4, 0.05],
      );
      kit.box(
        "matte",
        "#c89a6a",
        [BENCH_X + 0.38, 0.72, bz + dz],
        [0.05, 0.6, 0.05],
      );
    }
  for (const bz of [5.5, 7.5])
    kit.box("matte", "#c89a6a", [BENCH_X + 0.38, 0.82, bz], [0.04, 0.4, 1.8]);

  // the net's white tape and center strap
  kit.box("matte", "#f6f3ea", [0, 0.48, 0.02], [0.04, 0.9, 0.01]);

  // the clubhouse beyond the east fence: clapboard, a green roof, a porch
  const bx0 = 12.2;
  const bx1 = 16;
  kit.mat(CLAP, BOX, [(bx0 + bx1) / 2, 2, 9.5], [bx1 - bx0, 4, 10]);
  kit.box(
    "matte",
    GREEN,
    [(bx0 + bx1) / 2, 4.15, 9.5],
    [bx1 - bx0 + 0.8, 0.3, 11],
  );
  // the porch: a wood deck, a green roof on posts, a rail along its edge
  kit.mat(DECK, BOX, [11, 0.1, 9.5], [2.4, 0.2, 9.4]);
  kit.box("matte", GREEN, [10.9, 3.4, 9.5], [2.9, 0.18, 10]);
  for (const z of [5, 7.4, 9.8, 12.2, 14])
    kit.piece("matte", CYL, "#f2efe6", [9.95, 1.7, z], [0.14, 3.4, 0.14]);
  kit.box("matte", "#f2efe6", [9.95, 1.0, 9.5], [0.06, 0.06, 9]);
  for (let z = 5; z <= 14; z += 0.45)
    kit.box("matte", "#f2efe6", [9.95, 0.55, z], [0.04, 0.9, 0.04]);
  // doors and windows with white trim, the name board over the door
  for (const z of [6.4, 12.6]) {
    kit.box("matte", "#f6f3ea", [bx0 - 0.02, 1.7, z], [0.06, 1.9, 1.3]);
    kit.mat(GLASS, BOX, [bx0 - 0.04, 1.7, z], [0.04, 1.7, 1.1]);
    kit.box("matte", "#26303a", [bx0 - 0.05, 1.7, z], [0.03, 1.7, 1.1]);
  }
  kit.box("matte", GREEN, [bx0 - 0.04, 1.1, 9.5], [0.05, 2.2, 1.0]);
  kit.mat(
    nameBoard(),
    FACE,
    [bx0 - 0.08, 3.05, 9.5],
    [2.4, 0.45, 1],
    [0, -Math.PI / 2, 0],
  );
  // planters on the rail
  for (const z of [5.4, 13.6]) {
    kit.box("matte", "#9a5a3a", [10.0, 1.1, z], [0.3, 0.22, 0.4]);
    kit.sphere("matte", "#3f8f3a", [10.0, 1.32, z], [0.34, 0.3, 0.44]);
  }
  return kit.build();
}
