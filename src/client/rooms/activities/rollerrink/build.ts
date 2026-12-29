// The Starlite Roller Disco's fit-out beyond the rink: a loud geometric
// carpet (the hall floor and a dado round the walls), a black 6 m ceiling on
// steel trusses hung with colored par cans, the rules board and skate-size
// chart on the north wall, a run of lockers down the west wall, four arcade
// cabinets in the north-east corner, a snack bar along the east wall under
// warm 2700 K pendants, and steel legs under the benches. The maple oval,
// padded rail, LED floor, mirror ball, DJ booth and rental counter are
// RollerRink.tsx's. Built once in `useMemo`. Room meters; +x east, +z south
// (the DJ, rules board and arcade are north; the benches and exit south).

import * as THREE from "three";
import {
  ARCADE,
  BENCH_Z,
  FLOOR_BOUNDS,
  LOCKERS,
  SNACK,
} from "../../../../game/venues/outdoors/rollerRink.ts";
import {
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";

const { x0, x1, z0, z1 } = FLOOR_BOUNDS;
/** Floor to ceiling in meters (exported for RollerRink.tsx). */
export const H = 6;
/** The rink's neon palette, shared by the carpet, signs and lights. */
const PINK = "#ff4fb3";
const CYAN = "#4fe3ff";
const YELLOW = "#ffd84f";
const PURPLE = "#b06bff";
/** The snack-bar pendants' warm light, pushed past 1 so it glows. */
const WARM = hdr("#ffcf94", 2.2);

/** The carpet: a navy ground with teal, magenta, yellow and violet triangles
 * and squiggles, the way every rink's carpet is, repeating `rx` by `ry` times
 * over the surface (a new texture each call; the caller owns and disposes it). */
export function carpetTexture(rx: number, ry: number): THREE.CanvasTexture {
  return canvasTex(
    128,
    128,
    (ctx) => {
      ctx.fillStyle = "#14123a";
      ctx.fillRect(0, 0, 128, 128);
      const tri = (
        x: number,
        y: number,
        s: number,
        color: string,
        up: boolean,
      ) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, up ? y + s : y);
        ctx.lineTo(x + s / 2, up ? y : y + s);
        ctx.lineTo(x + s, up ? y + s : y);
        ctx.closePath();
        ctx.fill();
      };
      const colors = [CYAN, PINK, YELLOW, PURPLE];
      for (let r = 0; r < 4; r++)
        for (let c = 0; c < 4; c++)
          tri(
            c * 32 + 4,
            r * 32 + 4,
            24,
            colors[(r + c) % 4] ?? CYAN,
            (r + c) % 2 === 0,
          );
      ctx.strokeStyle = "rgba(255,255,255,0.55)";
      ctx.lineWidth = 2;
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        ctx.moveTo(0, r * 32 + 28);
        for (let x = 0; x <= 128; x += 16)
          ctx.lineTo(x, r * 32 + 28 + ((x / 16) % 2) * 4);
        ctx.stroke();
      }
    },
    [rx, ry],
  );
}

/** The rules board: six numbered rules, in a marker hand. */
function rules() {
  return sign("roller-rules", 320, 400, (ctx, w, h) => {
    ctx.fillStyle = "#14123a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = CYAN;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = YELLOW;
    ctx.textAlign = "center";
    ctx.font = `bold 40px ${PRINT}`;
    ctx.fillText("RINK RULES", w / 2, 66);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.font = `28px ${HAND}`;
    [
      "1. Skate with the flow",
      "2. Counterclockwise only",
      "3. No racing, no tag",
      "4. Helmets for under 12",
      "5. Couples skate: slow down",
      "6. Food stays off the floor",
    ].forEach((l, i) => ctx.fillText(l, 28, 120 + i * 44));
  });
}

/** The skate-size chart (kids, women, men) and the opening hours. */
function sizes() {
  return sign("roller-sizes", 320, 400, (ctx, w, h) => {
    ctx.fillStyle = "#14123a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = PINK;
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = PINK;
    ctx.textAlign = "center";
    ctx.font = `bold 36px ${PRINT}`;
    ctx.fillText("SKATE SIZES", w / 2, 62);
    ctx.fillStyle = "#ffffff";
    ctx.font = `26px ${PRINT}`;
    [
      ["Kids", "10 to 5"],
      ["Women", "5 to 11"],
      ["Men", "6 to 13"],
    ].forEach(([a, b], i) => {
      ctx.textAlign = "left";
      ctx.fillText(a ?? "", 36, 118 + i * 42);
      ctx.textAlign = "right";
      ctx.fillText(b ?? "", w - 36, 118 + i * 42);
    });
    ctx.fillStyle = CYAN;
    ctx.textAlign = "center";
    ctx.font = `bold 28px ${PRINT}`;
    ctx.fillText("OPEN SKATE", w / 2, 270);
    ctx.fillStyle = "#ffffff";
    ctx.font = `26px ${HAND}`;
    ctx.fillText("Tue to Sun, 4 till 11", w / 2, 310);
    ctx.fillText("Disco night on Fridays", w / 2, 348);
  });
}

/** The snack menu over the bar. */
function menu() {
  return sign(
    "roller-snacks",
    384,
    192,
    (ctx, w, h) => {
      ctx.fillStyle = "#2a1408";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = YELLOW;
      ctx.textAlign = "center";
      ctx.font = `bold 38px ${PRINT}`;
      ctx.fillText("SNACK BAR", w / 2, 50);
      ctx.fillStyle = "#fff1d8";
      ctx.font = `26px ${HAND}`;
      ctx.textAlign = "left";
      [
        ["Pizza slice", "3"],
        ["Fries", "4"],
        ["Nachos", "5"],
        ["Slush", "2"],
      ].forEach(([a, b], i) => {
        const x = i < 2 ? 28 : 208;
        const y = 98 + (i % 2) * 44;
        ctx.textAlign = "left";
        ctx.fillText(a ?? "", x, y);
        ctx.textAlign = "right";
        ctx.fillText(b ?? "", x + 148, y);
      });
    },
    0.8,
  );
}

/** One arcade cabinet's lit screen, a gradient of `colors` (top, bottom) with nine white blocks, cached under `key`. */
function screen(key: string, colors: readonly [string, string]) {
  return sign(
    key,
    64,
    64,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, colors[0]);
      g.addColorStop(1, colors[1]);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      for (let i = 0; i < 9; i++)
        ctx.fillRect(6 + (i % 3) * 18, 8 + Math.floor(i / 3) * 16, 10, 8);
    },
    1.2,
  );
}

/** A par can at (x, y, z): a dark body hung under a truss, a lens in `color` (pushed past 1 so it glows) facing down. */
function par(kit: Kit, x: number, y: number, z: number, color: string) {
  kit.cyl("matte", "#101014", [x, y, z], 0.22, 0.26);
  kit.box("matte", "#101014", [x, y + 0.22, z], [0.03, 0.3, 0.03]);
  kit.piece("glow", DOWN, hdr(color, 2.4), [x, y - 0.14, z], [0.18, 1, 0.18]);
}

/** Everything the hall adds, as one merged group in room coordinates (meters). */
export function buildRollerRink(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(4041);
  const cz = (z0 + z1) / 2;
  const d = z1 - z0;
  const w = x1 - x0;

  // the ceiling: black, flat; trusses and par cans hang below it
  kit.piece("matte", DOWN, "#08080c", [0, H - 0.003, cz], [w, 1, d]);
  for (const x of [-6.5, 0, 6.5])
    kit.box("matte", "#17171e", [x, H - 0.2, cz], [0.14, 0.28, d]);
  for (let z = z0 + 2; z < z1; z += 4)
    kit.box("matte", "#17171e", [0, H - 0.15, z], [w, 0.08, 0.08]);
  const colors = [PINK, CYAN, YELLOW, PURPLE];
  let k = 0;
  for (const x of [-6.5, 0, 6.5])
    for (const z of [-6, -2, 2, 6])
      par(kit, x, H - 0.55, z, colors[k++ % colors.length] ?? PINK);

  // the carpet dado, 1 m high, round the three walls (north, west and east);
  // the carpet maps are tiled once per meter of wall
  const dadoMat = new THREE.MeshStandardMaterial({
    map: carpetTexture(w, 1),
    roughness: 0.95,
  });
  kit.mat(
    dadoMat,
    new THREE.BoxGeometry(1, 1, 1),
    [0, 0.5, z0 + 0.03],
    [w, 1, 0.06],
  );
  const sideMat = new THREE.MeshStandardMaterial({
    map: carpetTexture(d, 1),
    roughness: 0.95,
  });
  for (const x of [x0 + 0.03, x1 - 0.03])
    kit.mat(
      sideMat,
      new THREE.BoxGeometry(1, 1, 1),
      [x, 0.5, cz],
      [0.06, 1, d],
    );

  // the rules board and the size chart on the north wall, either side of the DJ
  kit.mat(rules(), FACE, [-4.5, 2.2, z0 + 0.05], [1.2, 1.5, 1]);
  kit.mat(sizes(), FACE, [4.5, 2.2, z0 + 0.05], [1.2, 1.5, 1]);

  // lockers down the west wall: teal and pink doors, a vent and a handle each
  const lw = 0.36;
  const count = Math.round((LOCKERS.z1 - LOCKERS.z0) / lw);
  kit.box(
    "matte",
    "#1a1a22",
    [(LOCKERS.x0 + LOCKERS.x1) / 2, 0.9, (LOCKERS.z0 + LOCKERS.z1) / 2],
    [LOCKERS.x1 - LOCKERS.x0, 1.8, LOCKERS.z1 - LOCKERS.z0],
  );
  for (let i = 0; i < count; i++) {
    const z = LOCKERS.z0 + lw / 2 + i * lw;
    kit.box(
      "gloss",
      i % 2 ? PINK : "#3fe0d0",
      [LOCKERS.x1 + 0.01, 0.9, z],
      [0.03, 1.74, lw - 0.03],
    );
    for (let v = 0; v < 3; v++)
      kit.box(
        "matte",
        "#14142a",
        [LOCKERS.x1 + 0.03, 1.55 + v * 0.05, z],
        [0.01, 0.02, 0.2],
      );
    kit.box(
      "metal",
      "#d8dce0",
      [LOCKERS.x1 + 0.04, 1.0, z + 0.1],
      [0.03, 0.12, 0.02],
    );
  }

  // four arcade cabinets facing west in the north-east corner
  // each cabinet's [marquee glow color, screen bottom color]
  const shots: readonly (readonly [string, string])[] = [
    [PINK, "#2a0a4a"],
    [CYAN, "#0a2a4a"],
    [YELLOW, "#4a2a0a"],
    ["#7dff6b", "#0a3a2a"],
  ];
  shots.forEach((c, i) => {
    const z = ARCADE.z0 + 0.55 + i * 1.1;
    const x = ARCADE.x1 - 0.4;
    kit.box("matte", "#1c1640", [x, 0.9, z], [0.8, 1.8, 0.78]);
    kit.box("glow", hdr(c[0], 1.6), [x - 0.35, 1.74, z], [0.12, 0.22, 0.7]);
    kit.mat(
      screen(`roller-arcade-${i}`, c),
      FACE,
      [x - 0.41, 1.3, z],
      [0.56, 0.42, 1],
      [0, -Math.PI / 2, 0],
    );
    kit.box(
      "matte",
      "#0e0e1c",
      [x - 0.4, 0.95, z],
      [0.12, 0.06, 0.6],
      [0, 0, 0.0],
    );
    kit.cyl("metal", "#d8dce0", [x - 0.4, 1.02, z - 0.12], 0.03, 0.12);
    kit.sphere(
      "gloss",
      i % 2 ? PINK : "#ff3b3b",
      [x - 0.4, 1.1, z - 0.12],
      [0.07, 0.07, 0.07],
    );
    kit.box("matte", "#0e0e1c", [x - 0.4, 0.45, z], [0.04, 0.5, 0.6]);
  });

  // the snack bar: counter, popcorn machine, cups and candy jars, a menu and
  // warm pendants over it
  const sz = (SNACK.z0 + SNACK.z1) / 2;
  const sl = SNACK.z1 - SNACK.z0;
  kit.box(
    "matte",
    "#c8302e",
    [(SNACK.x0 + SNACK.x1) / 2, 0.55, sz],
    [SNACK.x1 - SNACK.x0, 1.1, sl],
  );
  kit.box(
    "matte",
    "#f6f1e6",
    [(SNACK.x0 + SNACK.x1) / 2 - 0.02, 1.13, sz],
    [SNACK.x1 - SNACK.x0 + 0.08, 0.05, sl + 0.04],
  );
  kit.box(
    "glow",
    hdr("#ffe3b0", 1.6),
    [SNACK.x0 - 0.005, 0.2, sz],
    [0.01, 0.04, sl],
  );
  kit.box("matte", "#8a1a1a", [10.55, 1.5, 1.6], [0.5, 0.7, 0.6]);
  kit.mat(
    new THREE.MeshStandardMaterial({
      color: "#fff6e0",
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    }),
    new THREE.BoxGeometry(1, 1, 1),
    [10.55, 1.5, 1.6],
    [0.46, 0.64, 0.56],
  );
  for (let i = 0; i < 8; i++)
    kit.sphere(
      "matte",
      "#fff2c8",
      [
        10.55 + (rnd() - 0.5) * 0.2,
        1.4 + rnd() * 0.25,
        1.6 + (rnd() - 0.5) * 0.3,
      ],
      [0.1, 0.08, 0.1],
    );
  for (let i = 0; i < 3; i++) {
    kit.cyl("matte", "#f6f6f2", [10.5, 1.22 + i * 0.05, 2.5], 0.09, 0.05);
    kit.cyl(
      "gloss",
      ["#ff4fb3", "#4fe3ff", "#ffd84f"][i] ?? PINK,
      [10.5, 1.28, 3.1 + i * 0.22],
      0.13,
      0.22,
    );
  }
  kit.mat(
    menu(),
    FACE,
    [SNACK.x1 - 0.04, 2.5, 3.9],
    [1.5, 0.75, 1],
    [0, -Math.PI / 2, 0],
  );
  for (let i = 0; i < 3; i++) {
    const z = SNACK.z0 + 0.8 + i * 1.4;
    kit.box("matte", "#101014", [10.4, 3.7, z], [0.02, 0.5, 0.02]);
    kit.cyl("matte", "#c8302e", [10.4, 3.4, z], 0.34, 0.16);
    kit.piece("glow", DOWN, WARM, [10.4, 3.31, z], [0.24, 1, 0.24]);
  }

  // steel legs under the vinyl benches on the south wall
  for (const bx of [3.5, 6.5])
    for (const dx of [-0.8, 0.8])
      kit.box("metal", "#c9ccd0", [bx + dx, 0.2, BENCH_Z], [0.06, 0.4, 0.36]);
  return kit.build();
}
