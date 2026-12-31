// Orbit 9's dressing (the space-station club on Gallery Row), built into one
// Kit on top of the window wall, stage and bar in ../Orbit.tsx: a black
// ceiling with pinhole stars and flat ducts, navy wall panels with seams and
// cool LED strips, two pinball machines, a ringed-planet neon, a coin-price
// board, a model rocket on the bar's shelf, flyers and floor wear. The south
// side stays open for the camera. Merged by ../Orbit.tsx, which also uses
// `spaceCarpet` for its floor map.

import * as THREE from "three";
import { BAR, WINDOW_Z } from "../../../../game/venues/nightlife/orbit.ts";
import {
  CYL,
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  boardSign,
  exitSign,
  ledStrip,
  lightPool,
  WALL_YAW,
  wallFrame,
} from "../../real/bar.ts";
import { poster } from "../../shared/details.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";

/**
 * Shell in meters: side walls at x = ±X, the open front at z = FRONT, ceiling
 * at CEILING_Y. The window wall at the back is at WINDOW_Z. ../Orbit.tsx
 * repeats these as WALL_X, FRONT_Z and HEIGHT, so change them together.
 */
export const X = 8;
export const FRONT = 7.2;
export const CEILING_Y = 5.2;
const frame = wallFrame(X, WINDOW_Z);
// wall placement helpers: "W"/"E" side walls (see real/bar.ts)
const { onWall, sized } = frame;
/** Room depth (z extent) and its center z, meters. */
const SIDE = FRONT - WINDOW_Z;
const ZC = (FRONT + WINDOW_Z) / 2;

/** Accent colors (sRGB hex) for the lounge's strips and glow. */
const COOL = "#6a8aff";
const VIOLET = "#9b7bff";
const PINK = "#ff4fb3";

/** A black ceiling with pinhole stars, lit faintly so they read. */
const STARS = new THREE.MeshStandardMaterial({
  map: canvasTex(
    256,
    256,
    (ctx) => {
      ctx.fillStyle = "#06060c";
      ctx.fillRect(0, 0, 256, 256);
      let seed = 11;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
      };
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = `rgba(${200 + rand() * 55},${210 + rand() * 45},255,${0.4 + rand() * 0.6})`;
        ctx.fillRect(rand() * 256, rand() * 256, 1.6, 1.6);
      }
    },
    [3, 3],
  ),
  roughness: 0.95,
  emissive: "#ffffff",
  emissiveIntensity: 0.25,
});
/**
 * The space-print carpet for the floor's `map`: navy with tiny planets and
 * stars, repeating every 2.2 m over a `width` x `depth` meter floor. Each call
 * paints a new texture, so memoize it (Orbit.tsx does).
 */
export function spaceCarpet(width: number, depth: number) {
  const t = canvasTex(256, 256, (ctx) => {
    ctx.fillStyle = "#10142c";
    ctx.fillRect(0, 0, 256, 256);
    let seed = 5;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const cols = ["#3a4a9a", "#6a4ab0", "#2a7a9a", "#8a3a7a"];
    for (let i = 0; i < 26; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const r = 4 + rand() * 9;
      ctx.fillStyle = cols[i % cols.length] ?? "#3a4a9a";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      if (i % 4 === 0) {
        ctx.strokeStyle = "rgba(200,210,255,0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.8, r * 0.5, 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.fillStyle = "rgba(220,230,255,0.7)";
    for (let i = 0; i < 90; i++)
      ctx.fillRect(rand() * 256, rand() * 256, 1.5, 1.5);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(width / 2.2, depth / 2.2);
  return t;
}

/**
 * Adds the dressing to `kit`: starry ceiling and ducts, panel seams and LED
 * strips on both side walls, floor wear, two pinball machines, the planet
 * neon, the coin-price board, a model rocket and the signs. The walls,
 * window and stage are in Orbit.tsx.
 */
export function buildOrbit(kit: Kit) {
  kit.mat(STARS, DOWN, [0, CEILING_Y, ZC], [2 * X, 1, SIDE]);
  kit.piece(
    "metal",
    DOWN,
    "#2a2c3a",
    [-3, CEILING_Y - 0.01, ZC],
    [0.6, 1, SIDE],
  );
  kit.piece(
    "metal",
    DOWN,
    "#2a2c3a",
    [4, CEILING_Y - 0.01, ZC],
    [0.4, 1, SIDE],
  );

  // navy panel seams and cool LED strips on both side walls
  for (const wall of ["W", "E"] as const) {
    for (let a = WINDOW_Z + 2; a < FRONT - 0.5; a += 2.4)
      kit.box(
        "matte",
        "#0c1226",
        onWall(wall, a, CEILING_Y / 2, 0.015),
        sized(wall, 0.05, CEILING_Y, 0.02),
      );
    kit.box(
      "matte",
      "#0a0e1e",
      onWall(wall, ZC, 0.12, 0.03),
      sized(wall, SIDE, 0.24, 0.05),
    );
    ledStrip(
      kit,
      onWall(wall, ZC, 0.3, 0.04),
      sized(wall, SIDE - 0.4, 0.025, 0.02),
      hdr(COOL, 1.6),
    );
    ledStrip(
      kit,
      onWall(wall, ZC, CEILING_Y - 0.4, 0.04),
      sized(wall, SIDE - 0.4, 0.025, 0.02),
      hdr(VIOLET, 1.5),
    );
  }
  kit.mat(wearMaterial(), UP, [0, 0.006, 3.6], [6, 1, 3]);
  kit.mat(wearMaterial(), UP, [6.2, 0.006, 1.3], [1.8, 1, 6]);
  lightPool(kit, [6.2, 1.3], 4.4, "#6a8aff", 0.12);

  // ---- two pinball machines on the east wall, south of the bar ----
  for (const [z, art] of [
    [5.0, PINK],
    [6.0, VIOLET],
  ] as const) {
    const x = X - 0.55;
    kit.box("matte", "#1a1c2e", [x, 0.8, z], [0.9, 0.12, 0.6]);
    kit.box(
      "glow",
      hdr(art, 0.5),
      [x - 0.02, 0.88, z],
      [0.8, 0.01, 0.5],
      [0, 0, -0.1],
    );
    kit.box("matte", "#14162a", [X - 0.2, 1.45, z], [0.3, 1.1, 0.6]);
    kit.box("glow", hdr(art, 1.4), [X - 0.37, 1.55, z], [0.01, 0.7, 0.52]);
    for (const dx of [-0.38, 0.38])
      for (const dz of [-0.25, 0.25])
        kit.box("metal", "#c9c9d4", [x + dx, 0.37, z + dz], [0.05, 0.74, 0.05]);
  }
  // ---- a ringed-planet neon over the pinball machines, flat on the east wall ----
  const py = 3.9;
  const pz = 4.9;
  kit.sphere("glow", hdr(VIOLET, 2.2), [X - 0.06, py, pz], [0.5, 0.5, 0.5]);
  kit.mat(
    new THREE.MeshBasicMaterial({ color: hdr(COOL, 3), toneMapped: false }),
    new THREE.TorusGeometry(0.5, 0.02, 6, 40),
    [X - 0.06, py, pz],
    [1.6, 1.6, 0.5],
    [0.3, Math.PI / 2, 0.5],
  );
  // the coin-price board and a model rocket on the bar's shelf end
  kit.mat(
    boardSign(
      "ob-coins",
      "coin prices",
      [
        "Pinball ..... 1 coin",
        "Cabinets .... 1 coin",
        "Star Siege .. 2 coins",
        "Soda ......... 3 coins",
        "Tokens: 4 for $1",
      ],
      {
        bg: "#0c1226",
        ink: "#9fe0ff",
        w: 320,
        h: 400,
        glow: 0.6,
      },
    ),
    FACE,
    onWall("E", 6.2, 2.0, 0.03),
    [0.9, 1.1, 1],
    [0, WALL_YAW.E, 0],
  );
  const cz = (BAR.z0 + BAR.z1) / 2;
  // the model rocket stands on the counter top (y 1.07), between two mugs
  const rx = BAR.back - 0.15;
  const rz = cz + 1.15;
  kit.piece("metal", CYL, "#d8dce8", [rx, 1.21, rz], [0.09, 0.28, 0.09]);
  kit.piece(
    "matte",
    new THREE.ConeGeometry(0.5, 1, 12),
    "#d83a3a",
    [rx, 1.47, rz],
    [0.09, 0.24, 0.09],
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    kit.box(
      "matte",
      "#d83a3a",
      [rx + Math.cos(a) * 0.06, 1.13, rz + Math.sin(a) * 0.06],
      [0.02, 0.1, 0.05],
      [0, -a, 0],
    );
  }
  // flyers, a hull sign, the exit, the airlock plate
  [-3.4, -1.0, 1.4].forEach((z, i) =>
    poster(
      kit.batch,
      { x: -X + 0.04, y: 2.4, z, ry: WALL_YAW.W },
      [3, 6, 1][i] ?? 0,
      0.6,
      0.8,
    ),
  );
  kit.mat(
    sign(
      "ob-airlock",
      128,
      40,
      (ctx, w, h) => {
        ctx.fillStyle = "#0c1226";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffd060";
        ctx.textAlign = "center";
        ctx.font = `800 ${h * 0.5}px ${PRINT}`;
        ctx.fillText("AIRLOCK 9", w / 2, h * 0.68);
      },
      0.6,
    ),
    FACE,
    onWall("W", 6.2, 2.6, 0.04),
    [0.8, 0.25, 1],
    [0, WALL_YAW.W, 0],
  );
  exitSign(kit, onWall("W", 6.8, 3.0, 0.04), WALL_YAW.W);
}
