// The Starlight Galleria's shop windows and fascias: each store's window is a
// dressed display behind the glass, lit from above by small spots whose
// light falls on the backdrop. Glitterbox shows mannequins in dresses over a
// garment rail and a shelf of bags, Gloss & Glow a vanity, a wall of bottles
// and two display busts, Curl & Chrome a mirror and wig heads on stands,
// Platform Palace a shoe wall and two hero pedestals, Track 99 a record wall,
// speakers and headphones. The fascia over each door is a backlit board in
// that store's own lettering. The mannequins are merged shapes, not dolls, so
// five windows cost a few hundred boxes and no extra draw calls. Stores are
// dressed by their position in `STORES` (index 0 to 4); window coordinates are
// room meters with the glass at NORTH_Z (a store's inside is at smaller z,
// toward the north wall).

import * as THREE from "three";
import {
  NORTH_Z,
  STORE_WIDTH,
  type Store,
} from "../../../../game/venues/outdoors/galleria.ts";
import {
  CONE,
  CYL,
  DOWN,
  FACE,
  Kit,
  SPHERE,
  UP,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";
import { MIRROR } from "../../shops/salon/build.ts";

/** The spot lens color: warm white pushed past 1 so it blooms. */
const SPOT = hdr("#fff2d8", 2.6);
/** Mannequin and display-head skin: a neutral pale gray-beige. */
const SKIN = "#e9e1d8";
/** The faint cone of light under each spot: additive and 4.5% opaque. */
const BEAM = new THREE.MeshBasicMaterial({
  color: "#fff0d0",
  transparent: true,
  opacity: 0.045,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  toneMapped: false,
  side: THREE.DoubleSide,
});

/** A spot position in room x and z (the window's inside runs from the glass at
 * NORTH_Z back to the back wall 1.9 m behind it). */
type Spot = { x: number; z: number };

/** A mannequin on a pole and base at (x, y, z), turned `yaw`, in a dress (`top` bodice, `bottom` skirt) or a top and trousers. */
function mannequin(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  yaw: number,
  top: string,
  kind: "dress" | "suit",
  bottom = top,
) {
  const rot: readonly [number, number, number] = [0, yaw, 0];
  kit.cyl("matte", "#2a2a30", [x, y + 0.01, z], 0.4, 0.02);
  kit.cyl("metal", "#c9ccd0", [x, y + 0.5, z], 0.03, 0.9);
  // torso, neck, head with a smooth face, shoulders
  kit.sphere("matte", top, [x, y + 1.3, z], [0.36, 0.5, 0.22]);
  kit.sphere("matte", SKIN, [x, y + 1.62, z], [0.09, 0.14, 0.09]);
  kit.sphere("matte", SKIN, [x, y + 1.76, z], [0.15, 0.2, 0.17]);
  kit.sphere("matte", top, [x - 0.2, y + 1.45, z], [0.12, 0.12, 0.12]);
  kit.sphere("matte", top, [x + 0.2, y + 1.45, z], [0.12, 0.12, 0.12]);
  // arms hang from the shoulders
  for (const dx of [-0.24, 0.24])
    kit.piece(
      "matte",
      CYL,
      SKIN,
      [x + dx, y + 1.12, z],
      [0.07, 0.5, 0.07],
      [0, 0, dx > 0 ? 0.08 : -0.08],
    );
  if (kind === "dress") {
    // an A-line skirt, wider at the hem
    kit.piece("matte", CONE, bottom, [x, y + 0.72, z], [0.78, 0.86, 0.78], rot);
    kit.box("matte", top, [x, y + 1.0, z], [0.3, 0.1, 0.2], rot);
  } else {
    for (const dx of [-0.08, 0.08])
      kit.piece("matte", CYL, bottom, [x + dx, y + 0.62, z], [0.12, 1.0, 0.12]);
  }
}

/** A sneaker with a platform sole at (x, y, z), toe to the front (+z, toward the glass). */
function shoe(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  color: string,
  sole = "#f4f0ea",
) {
  kit.box("matte", sole, [x, y + 0.03, z], [0.1, 0.06, 0.28]);
  kit.box("gloss", color, [x, y + 0.09, z + 0.01], [0.09, 0.07, 0.22]);
  kit.box("gloss", color, [x, y + 0.14, z - 0.05], [0.085, 0.1, 0.1]);
}

/** A bottle or jar for a beauty shelf at (x, y, z); `tall` makes it 0.2 m instead of 0.12 m. */
function bottle(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  color: string,
  tall = false,
) {
  kit.piece(
    "gloss",
    CYL,
    color,
    [x, y + (tall ? 0.1 : 0.06), z],
    [0.07, tall ? 0.2 : 0.12, 0.07],
  );
  kit.piece(
    "metal",
    CYL,
    "#e8e8ea",
    [x, y + (tall ? 0.22 : 0.14), z],
    [0.04, 0.04, 0.04],
  );
}

/** A bust or head on a stand at (x, y, z) (1.3 m tall with hair), with an optional `hair` color. */
function head(kit: Kit, x: number, y: number, z: number, hair?: string) {
  kit.cyl("metal", "#c9ccd0", [x, y + 0.5, z], 0.03, 1.0);
  kit.cyl("matte", "#2a2a30", [x, y + 0.01, z], 0.3, 0.02);
  kit.sphere("matte", SKIN, [x, y + 1.14, z], [0.17, 0.24, 0.19]);
  kit.sphere("matte", SKIN, [x, y + 0.96, z], [0.08, 0.12, 0.08]);
  if (hair) {
    kit.sphere("matte", hair, [x, y + 1.2, z - 0.03], [0.2, 0.26, 0.23]);
    kit.sphere("matte", hair, [x, y + 1.38, z - 0.04], [0.1, 0.1, 0.1]);
  }
}

/** A row of garments on hangers along a rail at height `y`, centered on `x`, `span` meters long at depth `z`, one every 0.2 m in the `palette` colors. */
function rail(
  kit: Kit,
  rnd: () => number,
  x: number,
  y: number,
  z: number,
  span: number,
  palette: readonly string[],
) {
  kit.box("metal", "#c9ccd0", [x, y, z], [span, 0.025, 0.025]);
  for (const dx of [-span / 2 + 0.05, span / 2 - 0.05])
    kit.box("metal", "#c9ccd0", [x + dx, y / 2, z], [0.025, y, 0.025]);
  const n = Math.floor(span / 0.2);
  for (let i = 0; i < n; i++) {
    const gx = x - span / 2 + 0.2 + i * 0.2;
    const len = 0.5 + rnd() * 0.3;
    kit.box("metal", "#c9ccd0", [gx, y - 0.04, z], [0.3, 0.02, 0.02]);
    kit.box(
      "matte",
      palette[i % palette.length] ?? "#f4f0ea",
      [gx, y - 0.06 - len / 2, z],
      [0.28, len, 0.05],
      [0, rnd() * 0.5 - 0.25, 0],
    );
  }
}

/** The back of the window at store column `x`: a floor in `floor`, a backdrop wall in `wall`, a ceiling and a light strip in `accent`, and two dark side panels. */
function shell(
  kit: Kit,
  x: number,
  floor: string,
  wall: string,
  accent: string,
) {
  const w = STORE_WIDTH - 0.3;
  const z = NORTH_Z;
  kit.piece("matte", UP, floor, [x, 0.012, z - 1], [w, 1, 2]);
  kit.box("matte", wall, [x, 1.5, z - 1.97], [w, 3.0, 0.04]);
  kit.box("matte", "#f4f2ee", [x, 2.72, z - 1], [w, 0.04, 2]);
  kit.box("glow", accent, [x, 2.58, z - 1.94], [w - 0.4, 0.05, 0.02]);
  kit.box("matte", "#2a2a30", [x - w / 2 + 0.02, 1.35, z - 1], [0.04, 2.7, 2]);
  kit.box("matte", "#2a2a30", [x + w / 2 - 0.02, 1.35, z - 1], [0.04, 2.7, 2]);
}

/** Small spots over the display at the given x, z (2.6 m up), each with a faint cone of light under it. */
function spots(kit: Kit, spotsAt: readonly Spot[]) {
  for (const s of spotsAt) {
    kit.cyl("matte", "#1a1a1e", [s.x, 2.66, s.z], 0.14, 0.1);
    kit.piece("glow", DOWN, SPOT, [s.x, 2.6, s.z], [0.1, 1, 0.1]);
    kit.mat(BEAM, CONE, [s.x, 1.3, s.z], [1.1, 2.6, 1.1], [Math.PI, 0, 0]);
  }
}

/** A small price tag texture (cached by `key`): red text on cream. */
const PRICE = (key: string, text: string) =>
  sign(key, 96, 48, (ctx, w, h) => {
    ctx.fillStyle = "#f6f3ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#c8302e";
    ctx.textAlign = "center";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText(text, w / 2, 34);
  });

/** Dresses the window of store `index` (0 to 4, as in `STORES`; see the file header); `rnd` is the seeded sequence for small variation. */
export function dressWindow(
  kit: Kit,
  store: Store,
  index: number,
  rnd: () => number,
) {
  const x = store.x;
  const z = NORTH_Z;
  if (index === 0) {
    shell(kit, x, "#6a5560", "#2b2230", "#ff4fb3");
    for (const [dx, dz, top, bottom, yaw] of [
      [-1.7, -0.7, "#ff4fb3", "#ff4fb3", 0.4],
      [1.7, -0.7, "#e8c86a", "#e8c86a", -0.4],
    ] as const) {
      kit.box("matte", "#f4f2ee", [x + dx, 0.08, z + dz], [0.9, 0.16, 0.9]);
      mannequin(kit, x + dx, 0.16, z + dz, yaw, top, "dress", bottom);
    }
    kit.box("matte", "#f4f2ee", [x, 0.08, z - 1.3], [0.9, 0.16, 0.9]);
    mannequin(kit, x, 0.16, z - 1.3, 0, "#7a4ad8", "suit", "#2a2a40");
    rail(kit, rnd, x - 1.2, 1.75, z - 1.8, 1.5, [
      "#ff4fb3",
      "#f4f0ea",
      "#7a4ad8",
      "#e8c86a",
      "#1c1a24",
    ]);
    rail(kit, rnd, x + 1.2, 1.75, z - 1.8, 1.5, [
      "#2a8ab8",
      "#f4f0ea",
      "#ff8ac8",
      "#1c1a24",
    ]);
    for (let i = 0; i < 4; i++)
      kit.box(
        "matte",
        ["#e8c86a", "#ff4fb3", "#1c1a24", "#f4f0ea"][i] ?? "#ff4fb3",
        [x - 2.0 + i * 0.28, 0.55, z - 1.75],
        [0.22, 0.16, 0.08],
      );
    kit.box("matte", "#f4f2ee", [x - 1.7, 0.4, z - 1.75], [1.2, 0.03, 0.3]);
    spots(kit, [
      { x: x - 1.7, z: z - 0.7 },
      { x: x + 1.7, z: z - 0.7 },
      { x, z: z - 1.3 },
    ]);
  } else if (index === 1) {
    shell(kit, x, "#d8cfc8", "#efe4e0", "#ffd1f0");
    for (const y of [0.9, 1.35, 1.8, 2.25])
      kit.box("matte", "#ffffff", [x, y, z - 1.8], [3.6, 0.03, 0.26]);
    const cols = [
      "#f4a8c8",
      "#fff1d8",
      "#9ad8ff",
      "#f1c453",
      "#c8a8e8",
      "#f4f0ea",
    ];
    for (const [r, y] of [0.9, 1.35, 1.8, 2.25].entries())
      for (let i = 0; i < 16; i++)
        bottle(
          kit,
          x - 1.7 + i * 0.226,
          y,
          z - 1.8,
          cols[(i + r) % cols.length] ?? "#f4a8c8",
          (i + r) % 3 === 0,
        );
    // a vanity: a table, a round lit mirror, brush cups, a stool
    kit.box("matte", "#ffffff", [x, 0.38, z - 1.0], [1.1, 0.76, 0.5]);
    kit.box("gloss", "#f4e8e4", [x, 0.78, z - 1.0], [1.14, 0.04, 0.54]);
    kit.cyl("metal", "#d8dce0", [x, 1.45, z - 1.3], 0.7, 0.03, [
      Math.PI / 2,
      0,
      0,
    ]);
    kit.cyl("glow", hdr("#fff6e6", 1.1), [x, 1.45, z - 1.29], 0.78, 0.02, [
      Math.PI / 2,
      0,
      0,
    ]);
    for (let i = 0; i < 5; i++)
      kit.cyl(
        "matte",
        ["#ff4fb3", "#2a2a30", "#f1c453", "#7fd8ff", "#f4f0ea"][i] ?? "#ff4fb3",
        [x - 0.35 + i * 0.07, 0.95, z - 1.0],
        0.04,
        0.22,
      );
    kit.cyl("matte", "#ffd1f0", [x, 0.28, z - 0.4], 0.4, 0.5);
    for (const dx of [-1.7, 1.7]) {
      kit.box("matte", "#f4f2ee", [x + dx, 0.45, z - 0.8], [0.5, 0.9, 0.5]);
      head(kit, x + dx, 0.9, z - 0.8);
      kit.piece(
        "matte",
        SPHERE,
        "#e0507a",
        [x + dx, 1.9, z - 0.78],
        [0.09, 0.03, 0.05],
      );
    }
    spots(kit, [
      { x: x - 1.7, z: z - 0.8 },
      { x, z: z - 1.4 },
      { x: x + 1.7, z: z - 0.8 },
    ]);
  } else if (index === 2) {
    shell(kit, x, "#8a949a", "#c9d2d8", "#4fe3ff");
    // a big mirror, steel frame, with a shelf of product under it
    kit.mat(MIRROR, FACE, [x, 1.5, z - 1.93], [3.2, 1.6, 1]);
    kit.box("metal", "#c9ccd0", [x, 1.5, z - 1.95], [3.3, 1.7, 0.02]);
    kit.box("matte", "#f4f2ee", [x, 0.62, z - 1.75], [3.4, 0.05, 0.3]);
    for (let i = 0; i < 18; i++)
      bottle(
        kit,
        x - 1.6 + i * 0.19,
        0.64,
        z - 1.75,
        ["#9ad8ff", "#f4f0ea", "#c8a8e8", "#2a2a30"][i % 4] ?? "#9ad8ff",
        i % 3 === 0,
      );
    // wig heads on stands, each with its own style
    for (const [dx, dz, hair] of [
      [-1.7, -0.6, "#1b1014"],
      [-0.6, -1.2, "#f1d78f"],
      [0.6, -1.2, "#ff4fb3"],
      [1.7, -0.6, "#7b4dff"],
    ] as const) {
      kit.box("matte", "#f4f2ee", [x + dx, 0.3, z + dz], [0.45, 0.6, 0.45]);
      head(kit, x + dx, 0.6, z + dz, hair);
    }
    spots(kit, [
      { x: x - 1.7, z: z - 0.6 },
      { x: x - 0.6, z: z - 1.2 },
      { x: x + 0.6, z: z - 1.2 },
      { x: x + 1.7, z: z - 0.6 },
    ]);
  } else if (index === 3) {
    shell(kit, x, "#2a2a32", "#1d1d26", "#ffd84f");
    // the shoe wall: four tiers of sneakers across the back
    for (let t = 0; t < 4; t++) {
      const y = 0.7 + t * 0.5;
      kit.box("matte", "#f4f2ee", [x, y, z - 1.8], [4.0, 0.03, 0.3]);
      for (let i = 0; i < 12; i++)
        shoe(
          kit,
          x - 1.8 + i * 0.33,
          y + 0.015,
          z - 1.8,
          ["#ff4fb3", "#ffd84f", "#4fe3ff", "#f4f0ea", "#7dff6b", "#b06bff"][
            (i + t) % 6
          ] ?? "#ff4fb3",
          t % 2 ? "#f4f0ea" : "#2a2a30",
        );
    }
    // two hero pedestals and an ottoman
    for (const [dx, dz, c] of [
      [-1.6, -0.7, "#ff4fb3"],
      [1.6, -0.7, "#ffd84f"],
    ] as const) {
      kit.box("matte", "#f4f2ee", [x + dx, 0.3, z + dz], [0.7, 0.6, 0.7]);
      shoe(kit, x + dx, 0.6, z + dz, c);
      kit.mat(
        PRICE(`gal-price-${c}`, "$89"),
        FACE,
        [x + dx, 0.45, z + dz + 0.36],
        [0.3, 0.15, 1],
      );
    }
    kit.box("matte", "#ffd84f", [x, 0.22, z - 0.9], [1.1, 0.44, 0.5]);
    spots(kit, [
      { x: x - 1.6, z: z - 0.7 },
      { x: x + 1.6, z: z - 0.7 },
      { x, z: z - 1.7 },
    ]);
  } else {
    shell(kit, x, "#241a3c", "#1c1633", "#b06bff");
    // a record wall: three rows of sleeves, every one a different color
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 12; c++) {
        const col =
          [
            "#ff4fb3",
            "#4fe3ff",
            "#ffd84f",
            "#7dff6b",
            "#b06bff",
            "#f4f0ea",
            "#ff8a3d",
          ][(r * 5 + c * 3) % 7] ?? "#ff4fb3";
        kit.box(
          "matte",
          col,
          [x - 1.8 + c * 0.33, 1.0 + r * 0.42, z - 1.93],
          [0.3, 0.3, 0.02],
        );
        kit.cyl(
          "matte",
          "#101014",
          [x - 1.8 + c * 0.33, 1.0 + r * 0.42, z - 1.92],
          0.2,
          0.01,
          [Math.PI / 2, 0, 0],
        );
      }
    // two speakers, a headphone stand and a crate of records
    for (const dx of [-1.8, 1.8]) {
      kit.box("matte", "#101014", [x + dx, 0.6, z - 0.9], [0.55, 1.2, 0.45]);
      kit.cyl("matte", "#2a2a34", [x + dx, 0.85, z - 0.66], 0.36, 0.04, [
        Math.PI / 2,
        0,
        0,
      ]);
      kit.cyl("matte", "#2a2a34", [x + dx, 0.38, z - 0.66], 0.2, 0.04, [
        Math.PI / 2,
        0,
        0,
      ]);
    }
    kit.cyl("metal", "#c9ccd0", [x, 0.6, z - 1.0], 0.03, 1.2);
    kit.cyl("matte", "#2a2a30", [x, 0.01, z - 1.0], 0.3, 0.02);
    kit.piece(
      "matte",
      SPHERE,
      "#b06bff",
      [x - 0.1, 1.28, z - 1.0],
      [0.07, 0.2, 0.18],
    );
    kit.piece(
      "matte",
      SPHERE,
      "#b06bff",
      [x + 0.1, 1.28, z - 1.0],
      [0.07, 0.2, 0.18],
    );
    kit.box("matte", "#b06bff", [x, 1.42, z - 1.0], [0.3, 0.04, 0.05]);
    kit.box("matte", "#4a3a2a", [x + 0.9, 0.3, z - 0.5], [0.8, 0.6, 0.4]);
    for (let i = 0; i < 8; i++)
      kit.box(
        "matte",
        ["#ff4fb3", "#4fe3ff", "#ffd84f", "#f4f0ea"][i % 4] ?? "#ff4fb3",
        [x + 0.55 + i * 0.1, 0.72, z - 0.5],
        [0.07, 0.26, 0.34],
        [0, 0, (i - 4) * 0.05],
      );
    spots(kit, [
      { x: x - 1.8, z: z - 0.9 },
      { x, z: z - 1.0 },
      { x: x + 0.9, z: z - 0.5 },
    ]);
  }
}

/** The fascia over each door: a backlit board in the store's own lettering (font, color and letter spacing by `index`; nothing is drawn for an index past the five known stores). */
export function fascia(kit: Kit, store: Store, index: number) {
  const w = STORE_WIDTH - 0.3;
  const style = [
    {
      bg: "#f6d0e2",
      fg: "#b0125a",
      name: "Glitterbox",
      font: "italic 700 64px Georgia, 'Times New Roman', serif",
      space: "1px",
    },
    {
      bg: "#ffffff",
      fg: "#26262c",
      name: "GLOSS & GLOW",
      font: "300 46px Helvetica, Arial, sans-serif",
      space: "8px",
    },
    {
      bg: "#16222e",
      fg: "#4fe3ff",
      name: "curl & chrome",
      font: "bold 52px 'Courier New', monospace",
      space: "1px",
    },
    {
      bg: "#ffd84f",
      fg: "#111114",
      name: "PLATFORM PALACE",
      font: "900 48px Impact, 'Arial Black', sans-serif",
      space: "2px",
    },
    {
      bg: "#150a24",
      fg: "#ff7bd8",
      name: "Track 99",
      font: "italic 64px 'Brush Script MT', cursive",
      space: "0px",
    },
  ][index];
  if (!style) return;
  const board = sign(
    `gal-fascia-${store.id}`,
    512,
    80,
    (ctx, cw, ch) => {
      ctx.fillStyle = style.bg;
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = style.fg;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = style.font;
      ctx.letterSpacing = style.space;
      ctx.fillText(style.name, cw / 2, ch / 2 + 2, cw - 30);
    },
    0.85,
  );
  kit.box("matte", "#26262c", [store.x, 3.05, NORTH_Z + 0.06], [w, 0.7, 0.12]);
  kit.mat(board, FACE, [store.x, 3.05, NORTH_Z + 0.125], [w - 0.15, 0.58, 1]);
}
