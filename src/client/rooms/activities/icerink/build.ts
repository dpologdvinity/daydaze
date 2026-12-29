// The Park Ice Rink's fit-out beyond the ice, part of the `activities/icerink`
// folder (composed by `../IceRink.tsx`): the city skyline behind the rink with
// lit windows, the ice machine's door in the north boards and the resurfacer
// parked beside it, black rubber mats on the deck, a skate-rental counter on
// the west side with a shelf of skates behind it, a free-standing rules board
// by the door, the cocoa stand's posts, valance, menu, urn and cups, four
// floodlight poles with a warm-white HDR lamp, and shavings piled along the
// boards. `buildIceRink` is built once in `useMemo` into one merged group.
// The module also exports `RINK` and the two canvas textures `iceTexture` and
// `adTexture` that IceRink.tsx puts on the ice and on the boards' outside face
// (the boards, kickplate, benches, skaters and curling sheet are IceRink.tsx's).
//
// Room space: meters, +z south, the rink's center at the origin; the door and
// rules board are at the south end, the ice machine and skyline to the north.

import * as THREE from "three";
import {
  BOX,
  CYL,
  FACE,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  seeded,
  sign,
} from "../../shops/food/real/kit.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";

/** The ice: an ellipse with these half-widths (x and z, meters), centered on the hall. */
export const RINK = { rx: 8.4, rz: 5 } as const;
/** The hall floor's half-width (x) and half-depth (z), meters; 22 x 16 m in all. */
const HALL = { x: 11, z: 8 } as const;
/** The four accent colors, for the ad band and the skate stripes. */
const COLORS = ["#ff4fb3", "#4fe3ff", "#ffd84f", "#7dff6b"] as const;
/** Warm-white floodlight lens color (about 4000 K); 2.6 pushes it past 1 to bloom. */
const FLOOD = hdr("#fff1de", 2.6);

/**
 * The ice: a 512 x 256 white-blue texture scored with 110 faint skate-scrape
 * arcs and 40 white chips, drawn from a fixed seed so it never changes. The
 * caller owns (and disposes) it.
 */
export function iceTexture(): THREE.CanvasTexture {
  return canvasTex(512, 256, (ctx) => {
    ctx.fillStyle = "#e4f1fc";
    ctx.fillRect(0, 0, 512, 256);
    const rnd = seeded(2217);
    ctx.lineCap = "round";
    for (let i = 0; i < 110; i++) {
      const x = rnd() * 512;
      const y = rnd() * 256;
      const r = 40 + rnd() * 160;
      const a = rnd() * 6;
      ctx.strokeStyle = `rgba(${150 + Math.floor(rnd() * 40)},${190 + Math.floor(rnd() * 40)},235,${0.12 + rnd() * 0.18})`;
      ctx.lineWidth = 0.6 + rnd() * 1.4;
      ctx.beginPath();
      ctx.arc(x, y, r, a, a + 0.4 + rnd() * 0.8);
      ctx.stroke();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(rnd() * 512, rnd() * 256, 2 + rnd() * 5, 1 + rnd() * 2);
    }
  });
}

/**
 * A band of rink ads: eight 128 px panels of made-up local businesses (no
 * real brands), tiled twice around the boards (`repeat` [2, 1]). The caller
 * owns (and disposes) it.
 */
export function adTexture(): THREE.CanvasTexture {
  return canvasTex(
    1024,
    64,
    (ctx) => {
      const names = [
        "HOT COCOA",
        "SKATE LESSONS",
        "PARK PRETZELS",
        "CITY CREDIT UNION",
        "WINTER CARNIVAL",
        "NORTH PEAK BIKES",
        "FAMILY DAY SUNDAY",
        "HOLLY DENTAL",
      ];
      names.forEach((n, i) => {
        const x = i * 128;
        ctx.fillStyle = COLORS[i % COLORS.length] ?? "#4fe3ff";
        ctx.fillRect(x, 0, 128, 64);
        ctx.fillStyle = "#101828";
        ctx.textAlign = "center";
        ctx.font = `bold 14px ${PRINT}`;
        const words = n.split(" ");
        words.forEach((wd, j) =>
          ctx.fillText(wd, x + 64, 30 + (j - (words.length - 1) / 2) * 17),
        );
      });
    },
    [2, 1],
  );
}

/**
 * The skyline's lit windows on a navy ground, a lit-sign material cached by
 * key (one canvas for every tower): about a third of the 8 px cells glow,
 * mostly warm and a few cool.
 */
function windows() {
  return sign(
    "ice-skyline",
    64,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#0e1630";
      ctx.fillRect(0, 0, w, h);
      const rnd = seeded(77);
      for (let y = 4; y < h - 4; y += 8)
        for (let x = 4; x < w - 4; x += 8)
          if (rnd() < 0.35) {
            ctx.fillStyle = rnd() < 0.8 ? "#ffd98a" : "#bfe0ff";
            ctx.fillRect(x, y, 4, 5);
          }
    },
    0.8,
  );
}

/** The rink rules, on a board by the door (hours and age rules are flavor text). */
function rules() {
  return sign("ice-rules", 256, 352, (ctx, w, h) => {
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#1c3a6a";
    ctx.fillRect(0, 0, w, 62);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = `bold 30px ${PRINT}`;
    ctx.fillText("RINK RULES", w / 2, 44);
    ctx.fillStyle = "#26262c";
    ctx.font = `24px ${HAND}`;
    [
      "Skate counterclockwise",
      "No racing, no pushing",
      "Helmets under 8",
      "Open 10 am to 10 pm",
      "Zamboni at the hour",
    ].forEach((l, i) => ctx.fillText(l, w / 2, 108 + i * 44));
  });
}

/** The cocoa menu, hung from the awning; prices are flavor text. */
function menu() {
  return sign("ice-menu", 256, 192, (ctx, w, h) => {
    ctx.fillStyle = "#2a1a10";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ffe2b8";
    ctx.textAlign = "center";
    ctx.font = `bold 34px ${PRINT}`;
    ctx.fillText("HOT COCOA", w / 2, 50);
    ctx.font = `26px ${HAND}`;
    ["marshmallows 1", "warm cider 3", "soft pretzel 4"].forEach((l, i) =>
      ctx.fillText(l, w / 2, 100 + i * 38),
    );
  });
}

/**
 * A floodlight pole at (x, z): a 6.4 m steel pole, a crossarm, and a bank of
 * six lit lenses (two rows of three) meant to face the center of the ice.
 */
function pole(kit: Kit, x: number, z: number) {
  kit.piece("metal", CYL, "#8a9098", [x, 3.2, z], [0.16, 6.4, 0.16]);
  kit.box(
    "matte",
    "#4a4f58",
    [x, 6.35, z],
    [1.5, 0.5, 0.18],
    [0, Math.atan2(-x, -z) + Math.PI / 2, 0],
  );
  for (let i = 0; i < 6; i++) {
    const dx = ((i % 3) - 1) * 0.42;
    const dy = Math.floor(i / 3) * 0.24 - 0.12;
    // a lens, set across the arm and turned to face the middle of the ice
    const yaw = Math.atan2(-x, -z);
    kit.box(
      "glow",
      FLOOD,
      [
        x + Math.cos(yaw) * dx - Math.sin(yaw) * 0.1,
        6.35 + dy,
        z - Math.sin(yaw) * dx - Math.cos(yaw) * 0.1,
      ],
      [0.34, 0.2, 0.04],
      [0.5, yaw + Math.PI, 0],
    );
  }
}

/** Everything the hall adds, merged into one group in room space. */
export function buildIceRink(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(9091);
  const win = windows();

  // the skyline: 18 towers of lit windows 21-27 m north of the center, well
  // beyond the deck's north edge, spread across x = -34..38
  for (let i = 0; i < 18; i++) {
    const w = 3 + rnd() * 3;
    const h = 10 + rnd() * 26;
    const x = -34 + i * 4 + rnd() * 1.5;
    kit.mat(win, BOX, [x, h / 2, -21 - rnd() * 6], [w, h, 3]);
  }

  // two black rubber mats on the deck: one by the south door, one at the
  // south-west
  kit.box("matte", "#1b1c22", [0, 0.012, 6.6], [2.4, 0.024, 1.8]);
  kit.box("matte", "#1b1c22", [-8.4, 0.012, 6.7], [3.2, 0.024, 1.4]);

  // the ice machine's door in the north boards, and the resurfacer by it
  const nz = -(RINK.rz + 0.3);
  for (const dx of [-0.6, 0.6]) {
    kit.box("matte", "#3a3f48", [dx, 0.65, nz], [1.15, 1.3, 0.1]);
    kit.box("matte", "#ffd84f", [dx, 1.18, nz + 0.06], [1.15, 0.1, 0.02]);
  }
  kit.box("matte", "#1a1d24", [0, 1.4, nz], [2.5, 0.12, 0.14]);
  const mx = -5.2;
  const mz = -6.9;
  kit.box("gloss", "#2a5fa8", [mx, 0.85, mz], [3.2, 0.9, 1.5]);
  kit.box("gloss", "#2a5fa8", [mx - 0.9, 1.55, mz], [1.0, 0.9, 1.3]);
  kit.mat(
    new THREE.MeshStandardMaterial({
      color: "#cfe8ff",
      transparent: true,
      opacity: 0.45,
      roughness: 0.1,
    }),
    BOX,
    [mx - 0.9, 1.65, mz],
    [1.02, 0.6, 1.32],
  );
  kit.box("matte", "#e8f2ff", [mx + 0.3, 1.5, mz], [1.6, 0.5, 1.3]);
  kit.box("matte", "#4a4f58", [mx + 1.8, 0.45, mz], [0.5, 0.5, 1.5]);
  for (const dx of [-1.1, 1.2])
    for (const dz of [-0.78, 0.78])
      kit.piece(
        "matte",
        CYL,
        "#14151a",
        [mx + dx, 0.32, mz + dz],
        [0.64, 0.18, 0.64],
        [Math.PI / 2, 0, 0],
      );
  kit.box("glow", hdr("#ffb02e", 2.4), [mx - 0.9, 2.05, mz], [0.2, 0.12, 0.2]);
  kit.box("matte", "#ffd84f", [mx, 0.9, mz + 0.76], [3.2, 0.12, 0.02]);

  // skate rental on the west side: a counter, a wall shelf of 28 skates
  // (four rows of seven; the till is a model in IceRink.tsx), and a sign
  kit.box("matte", "#c8302e", [-10.2, 0.55, 0], [0.8, 1.1, 3]);
  kit.box("matte", "#f6f1e6", [-10.2, 1.12, 0], [0.9, 0.05, 3.1]);
  kit.box("matte", "#3a3f48", [-10.85, 1.1, 0], [0.12, 2.2, 3.2]);
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 7; c++) {
      const z = -1.35 + c * 0.45;
      const y = 0.4 + r * 0.45;
      kit.box("matte", "#22252c", [-10.75, y - 0.2, z], [0.3, 0.03, 0.38]);
      kit.box(
        "matte",
        (c + r) % 2 ? "#f4f4f8" : "#2a2a34",
        [-10.72, y - 0.08, z],
        [0.22, 0.2, 0.14],
      );
      kit.box(
        "matte",
        COLORS[(c + r) % COLORS.length] ?? "#4fe3ff",
        [-10.62, y - 0.14, z],
        [0.1, 0.03, 0.34],
      );
    }
  kit.mat(
    sign("ice-rental", 256, 64, (ctx, w, h) => {
      ctx.fillStyle = "#1c3a6a";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.font = `bold 32px ${PRINT}`;
      ctx.fillText("SKATE RENTAL", w / 2, 44);
    }),
    FACE,
    [-10.15, 2.6, 0],
    [2.2, 0.55, 1],
    [0, Math.PI / 2, 0],
  );
  for (const z of [-1.4, 1.4])
    kit.box("matte", "#3a3f48", [-10.2, 2.3, z], [0.06, 0.8, 0.06]);

  // the rules board by the door, on two posts
  for (const x of [3.0, 3.8])
    kit.box("matte", "#4a3a2a", [x, 0.7, 6.9], [0.06, 1.4, 0.06]);
  kit.mat(rules(), FACE, [3.4, 1.5, 6.94], [0.8, 1.1, 1]);

  // the cocoa stand: posts and a striped valance for the awning, a menu on
  // both faces, a steel urn, stacked cups and marshmallow jars
  for (const [px, pz] of [
    [6.5, 5.95],
    [8.7, 5.95],
    [6.5, 6.85],
    [8.7, 6.85],
  ] as const)
    kit.box("matte", "#4a3a2a", [px, 1.25, pz], [0.07, 2.5, 0.07]);
  for (let i = 0; i < 12; i++)
    kit.box(
      "matte",
      i % 2 ? "#f6f3ea" : "#d94f4f",
      [6.48 + i * 0.2, 2.25, 5.78],
      [0.2, 0.2, 0.03],
    );
  for (const yaw of [0, Math.PI])
    kit.mat(
      menu(),
      FACE,
      [7.6, 1.85, 6.4 + (yaw ? -0.02 : 0.02)],
      [0.8, 0.6, 1],
      [0, yaw, 0],
    );
  kit.piece("metal", CYL, "#c9ccd0", [8.3, 1.4, 6.4], [0.3, 0.6, 0.3]);
  kit.box("glow", hdr("#ff7a3a", 1.8), [8.3, 1.25, 6.22], [0.05, 0.05, 0.02]);
  for (let i = 0; i < 3; i++)
    kit.cyl("matte", "#f6f6f2", [6.9, 1.14 + i * 0.06, 6.3], 0.09, 0.06);
  for (let i = 0; i < 4; i++) {
    kit.cyl("gloss", "#f6f6f2", [7.2 + i * 0.22, 1.2, 6.55], 0.12, 0.18);
    kit.cyl("matte", "#d94f4f", [7.2 + i * 0.22, 1.32, 6.55], 0.13, 0.04);
  }

  // four floodlight poles 0.6 m in from the deck's corners
  for (const [x, z] of [
    [-HALL.x + 0.6, -HALL.z + 0.6],
    [HALL.x - 0.6, -HALL.z + 0.6],
    [-HALL.x + 0.6, HALL.z - 0.6],
    [HALL.x - 0.6, HALL.z - 0.6],
  ] as const)
    pole(kit, x, z);

  // 26 shavings piled just inside the boards (90-95% of the rink's radii),
  // where the skaters stop
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2;
    const k = 0.9 + rnd() * 0.05;
    kit.piece(
      "matte",
      SPHERE,
      "#f6fbff",
      [Math.cos(a) * RINK.rx * k, 0.04, Math.sin(a) * RINK.rz * k],
      [0.18 + rnd() * 0.2, 0.05 + rnd() * 0.04, 0.14 + rnd() * 0.12],
      [0, rnd() * 3, 0],
    );
  }
  return kit.build();
}
