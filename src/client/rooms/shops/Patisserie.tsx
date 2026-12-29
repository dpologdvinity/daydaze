// Sucre patisserie scene, built after an Upper East Side French bakery and tea
// salon: cream plaster and sage paneling with gold molding, a hexagon tile
// floor, a 9 m marble-topped pastry case under glass (macarons by the dozen,
// croissants, eclairs, tarts and cakes on two lit tiers), a back counter with
// an espresso machine and gold-rimmed shelves of gift boxes and tins, a crystal
// chandelier, round marble tables with tea sets and the marble stand where the
// macaron tower minigame builds. The tower draws at most MAX_LAYERS layers;
// tower units become meters through UNIT. Layout numbers (bounds, case, stand,
// tables, baker) are the game's, in src/game/venues/dining/patisserie.ts. The
// tower's state is in ./patisserie/session.ts and its overlay in
// ./patisserie/TowerPanel.tsx. Part of the shops rooms (see ./README.md).
// Axes: +x east, +z south (the door), -z north (the case and back counter).

import { useFrame } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type JSX,
} from "react";
import * as THREE from "three";
import { height, WIDTH } from "../../../game/minigames/macaronTower.ts";
import type { Look } from "../../../game/avatar/look.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import {
  BAKER,
  BOUNDS,
  CASE,
  RIBBON_BASES,
  RIBBON_COUNTER,
  STAND,
  TABLES,
} from "../../../game/venues/dining/patisserie.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { surface } from "../../city/worldTexture.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { FootprintFallback } from "../shared/FootprintFallback.tsx";
import { Bakes, type Bake } from "../shared/Bakes.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { NeonText, SCRIPT } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { PropSet } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { sliderNow, tower } from "./patisserie/session.ts";
import { FoodSet } from "./food/real/FoodSet.tsx";
import {
  BOX,
  CYL,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  UP,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
  wearMaterial,
} from "./food/real/kit.ts";
import { DISC_DOWN, tipJar } from "./food/wave2/fixtures.ts";
import { drawExit } from "./food/wave2/signs.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;
/** Floor to ceiling, in meters. */
const H = 3.8;
/** Meters per tower unit (a full macaron is `WIDTH` units, so 0.32 m wide). */
const UNIT = 0.32;
/** A macaron's thickness in meters. */
const LAYER = 0.07;
/** Height in meters of the marble stand's top, where the first macaron sits. */
const STAND_TOP = 1.05;
/** Most macarons drawn on the tower (the instanced mesh's capacity); taller towers stop growing visually. */
const MAX_LAYERS = 60;
/** Pastel shell colors cycled up the tower, one per layer. */
const MACARON_COLORS = ["#ffb3d9", "#b8f0d8", "#fff0a8", "#d8c0ff", "#ffc8a8"];

/** Shop palette: gold trim, cream and blush cabinetry, sage paneling, rose accents, dark ink for lettering. */
const GOLD = "#d9b45a";
const CREAM = "#f6eee0";
const BLUSH = "#f2c9d4";
const SAGE = "#bfdccb";
const ROSE = "#c85a78";
const INK = "#3a2a2e";
/** Heights in meters: the case's marble top (the lower tier's floor) and the upper glass tier's shelf. */
const TOP = 0.94;
const SHELF = 1.22;

/** Colette, the baker behind the case. */
const BAKER_LOOK: Look = {
  skin: "#e6b48e",
  hairStyle: "top-knot",
  hairColor: "#b77a3e",
  lips: "lips-nude-pink-gloss",
  brows: "brows-feathered-honey",
  outfit: "sundress",
  outfitColor: "#e8e2ff",
  shadow: "#ffd1f0",
};
/** The guest chatting by the east wall, a recolor of the baker's look. */
const GUEST: Look = {
  ...BAKER_LOOK,
  skin: "#633c29",
  hairStyle: "sleek-bob",
  hairColor: "#1b1014",
  outfit: "baby-tee-mini",
  outfitColor: "#ff2f9a",
  shadow: "#d23cff",
};

/** Macaron flavor colors (pistachio, raspberry, lemon, rose, lavender, chocolate, caramel, mint); indexed by tray and reused for jars and tea-table treats. */
const FLAVORS = [
  "#9fcf9a",
  "#e8607a",
  "#f4e07a",
  "#f4b6c8",
  "#c8b0e0",
  "#6a3a2a",
  "#d8a05a",
  "#8fd0d0",
] as const;
/** Seven trays of macarons on the upper tier: x of the first tray's left edge, and the spacing between trays, in meters. */
const TRAYS = 7;
const TRAY_X0 = -4.2;
const TRAY_PITCH = 0.42;

/**
 * Every macaron in the case (7 trays of 5 by 3): [x, y, z, FLAVORS index].
 * The z values sit inside the case (CASE.z0 -4.4 to z1 -3.6).
 */
const MACARONS: readonly (readonly [number, number, number, number])[] =
  (() => {
    const out: (readonly [number, number, number, number])[] = [];
    for (let t = 0; t < TRAYS; t++)
      for (let i = 0; i < 5; i++)
        for (let k = 0; k < 3; k++)
          out.push([
            TRAY_X0 + t * TRAY_PITCH + 0.05 + i * 0.075,
            SHELF + 0.036,
            -4.18 + k * 0.1,
            (t + (k % 2)) % FLAVORS.length,
          ]);
    return out;
  })();

/** Name and dollar price of each pastry on the case's front price cards (decor only). */
const PRICES = [
  ["Opera", "9"],
  ["Paris-Brest", "8"],
  ["Tarte citron", "7"],
  ["Fraisier", "9"],
  ["Mille-feuille", "8"],
  ["Eclair", "6"],
  ["Croissant", "4"],
] as const;

/** Little price cards along the case's front rail. */
function drawTags(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  PRICES.forEach(([name, price], i) => {
    const cw = w / PRICES.length;
    const x = cw * i + cw * 0.06;
    ctx.fillStyle = "#fbf6ea";
    ctx.fillRect(x, 3, cw * 0.88, h - 6);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, 3, cw * 0.88, h - 6);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${h * 0.34}px ${HAND}`;
    ctx.fillText(name, x + cw * 0.44, h * 0.34, cw * 0.82);
    ctx.fillStyle = ROSE;
    ctx.font = `800 ${h * 0.38}px ${HAND}`;
    ctx.fillText(`$${price}`, x + cw * 0.44, h * 0.74);
  });
}

/**
 * Returns a canvas painter for a lit menu board: a title, a gold rule, up to
 * about seven [name, price] lines and a footer line. Prices are display text.
 */
function drawBoard(
  title: string,
  lines: readonly (readonly [string, string])[],
  foot: string,
) {
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#fbf6ea";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = ROSE;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `800 ${h * 0.1}px ${PRINT}`;
    ctx.fillText(title, w / 2, h * 0.12);
    ctx.fillStyle = GOLD;
    ctx.fillRect(w * 0.2, h * 0.19, w * 0.6, 3);
    ctx.fillStyle = INK;
    ctx.font = `700 ${h * 0.068}px ${HAND}`;
    lines.forEach(([name, price], i) => {
      const y = h * (0.29 + i * 0.1);
      ctx.textAlign = "left";
      ctx.fillText(name, w * 0.1, y, w * 0.66);
      ctx.textAlign = "right";
      ctx.fillStyle = ROSE;
      ctx.fillText(price, w * 0.9, y);
      ctx.fillStyle = INK;
    });
    ctx.textAlign = "center";
    ctx.font = `700 ${h * 0.055}px ${HAND}`;
    ctx.fillStyle = "#7a6a60";
    ctx.fillText(foot, w / 2, h * 0.92, w * 0.84);
  };
}

/** The two menu boards that flank the script sign (decor; not the game's price list). */
const drawPastryBoard = drawBoard(
  "PATISSERIE",
  [
    ["Croissant, plain or almond", "4 / 5"],
    ["Pain au chocolat", "5"],
    ["Eclair, vanilla or coffee", "6"],
    ["Tarte au citron", "7"],
    ["Mille-feuille", "8"],
    ["Opera, by the slice", "9"],
    ["Paris-Brest", "8"],
  ],
  "baked this morning, gone by four",
);
const drawMacaronBoard = drawBoard(
  "MACARONS",
  [
    ["Pistachio", "3.25"],
    ["Raspberry", "3.25"],
    ["Lemon", "3.25"],
    ["Rose petal", "3.25"],
    ["Lavender honey", "3.25"],
    ["Dark chocolate", "3.25"],
    ["Box of six / twelve", "18 / 34"],
  ],
  "ask for the flavor of the week",
);

/** A framed vintage print: a cream plate with one pastry in line and wash. */
function drawPrint(kind: "macaron" | "eclair" | "tart") {
  return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#f3ead4";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#b99a58";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#5a4a40";
    if (kind === "macaron") {
      [
        ["#e8607a", 0.62],
        ["#9fcf9a", 0.47],
        ["#f4e07a", 0.32],
      ].forEach(([c, y]) => {
        ctx.fillStyle = String(c);
        ctx.beginPath();
        ctx.ellipse(
          w / 2,
          h * Number(y),
          w * 0.27,
          h * 0.06,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fbf3e0";
        ctx.fillRect(w * 0.26, h * Number(y) + h * 0.04, w * 0.48, h * 0.028);
      });
    } else if (kind === "eclair") {
      ctx.fillStyle = "#d8a860";
      ctx.beginPath();
      ctx.roundRect(w * 0.15, h * 0.42, w * 0.7, h * 0.17, h * 0.08);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#5a3a2a";
      ctx.beginPath();
      ctx.roundRect(w * 0.17, h * 0.4, w * 0.66, h * 0.08, h * 0.04);
      ctx.fill();
    } else {
      ctx.fillStyle = "#e8c070";
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.5, w * 0.3, h * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e8607a";
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(
          w * (0.32 + (i % 4) * 0.12),
          h * (0.46 + (i % 2) * 0.05),
          w * 0.035,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 ${h * 0.07}px ${HAND}`;
    ctx.fillText(
      kind === "macaron"
        ? "Les Macarons"
        : kind === "eclair"
          ? "L'Eclair"
          : "La Tarte",
      w / 2,
      h * 0.85,
      w * 0.8,
    );
  };
}

/** A cream rug with a blush border, gold lines and a rosette, under the tables. */
function drawRug(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f3e8d8";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = BLUSH;
  ctx.fillRect(0, 0, w, h * 0.09);
  ctx.fillRect(0, h * 0.91, w, h * 0.09);
  ctx.fillRect(0, 0, w * 0.07, h);
  ctx.fillRect(w * 0.93, 0, w * 0.07, h);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 5;
  ctx.strokeRect(w * 0.1, h * 0.12, w * 0.8, h * 0.76);
  ctx.lineWidth = 2;
  ctx.strokeRect(w * 0.12, h * 0.15, w * 0.76, h * 0.7);
  for (let k = 0; k < 8; k++) {
    ctx.fillStyle = k % 2 ? "#e8b6c4" : "#f2d4dc";
    ctx.beginPath();
    ctx.ellipse(
      w / 2,
      h / 2,
      w * 0.2,
      h * 0.07,
      (k * Math.PI) / 8,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, h * 0.04, 0, Math.PI * 2);
  ctx.fill();
}

/** The hours, on a brass plate by the door. */
function drawHours(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6eed8";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, w - 12, h - 12);
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `800 ${h * 0.14}px ${PRINT}`;
  ctx.fillText("HOURS", w / 2, h * 0.14);
  ctx.font = `700 ${h * 0.11}px ${HAND}`;
  ctx.fillText("Tue to Sun  8 - 6", w / 2, h * 0.42, w * 0.86);
  ctx.fillText("closed Mondays", w / 2, h * 0.6, w * 0.86);
  ctx.fillStyle = ROSE;
  ctx.fillText("cards welcome", w / 2, h * 0.84, w * 0.86);
}

/** A mirror: polished silver the room's environment shows in. */
const MIRROR = new THREE.MeshStandardMaterial({
  color: "#d4dde0",
  metalness: 1,
  roughness: 0.08,
  envMapIntensity: 3,
  emissive: "#2c3032",
});

/** Octahedron for the chandelier's crystal drops. */
const OCT = new THREE.OctahedronGeometry(0.5);
/** Pale box and jar colors for cake boxes, tins and gift shelves. */
const PASTELS = ["#f4c8d6", "#c8e8d4", "#e0d0f0", "#fbf1d6"] as const;

/**
 * The static fit-out as one merged group: paneled walls, ceiling and rug, the
 * pastry case with its trays, the back counter, gift shelves, mirrors,
 * consoles, prints, fridge, tables, the tower's marble stand and the
 * chandelier. Nothing in it takes clicks. The caller disposes it.
 */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(551);
  const plaster = surface("white_stucco", {
    scale: 0.5,
    color: "#fbf1de",
    roughness: 0.9,
  });
  const panel = surface("painted_plaster_wall", {
    scale: 0.5,
    color: SAGE,
    roughness: 0.5,
  });
  const marble = surface("marble_white", {
    scale: 0.9,
    color: "#f4f0ea",
    roughness: 0.2,
  });
  const lamp = new THREE.Color("#ffe4bc").multiplyScalar(1.8);
  // the case and back counter are 9 m long (CASE.x1 - CASE.x0); cz is the case's middle line
  const cw = 9;
  const cz = (CASE.z0 + CASE.z1) / 2;

  // ---- shell: back and side walls, sage paneling with gold molding
  kit.mat(plaster, BOX, [0, H / 2, z0 - 0.15], [W + 0.4, H, 0.3]);
  for (const s of [-1, 1])
    kit.mat(plaster, BOX, [s * (x1 + 0.15), H / 2, 0], [0.3, H, D]);
  kit.mat(panel, BOX, [0, 0.6, z0 + 0.025], [W, 1.2, 0.05]);
  for (const s of [-1, 1])
    kit.mat(panel, BOX, [s * (x1 - 0.025), 0.6, 0], [0.05, 1.2, D]);
  // molding: a cap rail, a baseboard and gold-edged panels every 1.4 m
  kit.box("metal", GOLD, [0, 1.22, z0 + 0.05], [W, 0.04, 0.04]);
  kit.box("matte", CREAM, [0, 0.07, z0 + 0.04], [W, 0.14, 0.04]);
  for (const s of [-1, 1]) {
    kit.box("metal", GOLD, [s * (x1 - 0.05), 1.22, 0], [0.04, 0.04, D]);
    kit.box("matte", CREAM, [s * (x1 - 0.04), 0.07, 0], [0.04, 0.14, D]);
  }
  for (let x = x0 + 0.7; x < x1; x += 1.4) {
    for (const y of [0.25, 1.1])
      kit.box("metal", GOLD, [x, y, z0 + 0.052], [1.1, 0.012, 0.008]);
    for (const dx of [-0.55, 0.55])
      kit.box("metal", GOLD, [x + dx, 0.675, z0 + 0.052], [0.012, 0.85, 0.008]);
  }
  for (const s of [-1, 1])
    for (let z = z0 + 0.7; z < z1; z += 1.4) {
      for (const y of [0.25, 1.1])
        kit.box("metal", GOLD, [s * (x1 - 0.052), y, z], [0.008, 0.012, 1.1]);
      for (const dz of [-0.55, 0.55])
        kit.box(
          "metal",
          GOLD,
          [s * (x1 - 0.052), 0.675, z + dz],
          [0.008, 0.85, 0.012],
        );
    }
  // ceiling, cornice and a medallion over the chandelier
  kit.piece("matte", DOWN, "#f4ecdc", [0, H, 0], [W, 1, D]);
  kit.box("matte", CREAM, [0, H - 0.09, z0 + 0.1], [W, 0.18, 0.14]);
  for (const s of [-1, 1])
    kit.box("matte", CREAM, [s * (x1 - 0.1), H - 0.09, 0], [0.14, 0.18, D]);
  kit.box("metal", GOLD, [0, H - 0.2, z0 + 0.06], [W, 0.015, 0.015]);
  kit.piece("matte", DISC_DOWN, "#f9f2e2", [1.5, H - 0.01, 1.2], [1.9, 1, 1.9]);
  kit.piece("metal", DISC_DOWN, GOLD, [1.5, H - 0.015, 1.2], [1.4, 1, 1.4]);
  kit.piece("matte", DISC_DOWN, "#f9f2e2", [1.5, H - 0.02, 1.2], [1.3, 1, 1.3]);
  kit.mat(
    sign("sucre-rug", 1024, 800, drawRug),
    UP,
    [2.8, 0.007, 1.9],
    [7.4, 1, 5.8],
  );
  kit.mat(wearMaterial(), UP, [0, 0.004, 0], [W, 1, D]);

  // ---- the pastry case: blush paneled cabinet, marble top, glass above
  kit.box("gloss", CREAM, [0, 0.45, cz], [cw, 0.9, 0.8]);
  for (let i = 0; i < 12; i++) {
    const x = -4.12 + i * 0.75;
    kit.box("gloss", BLUSH, [x, 0.47, CASE.z1 - 0.005], [0.62, 0.62, 0.012]);
    kit.box("metal", GOLD, [x, 0.78, CASE.z1 + 0.003], [0.64, 0.012, 0.008]);
    kit.box("metal", GOLD, [x, 0.16, CASE.z1 + 0.003], [0.64, 0.012, 0.008]);
  }
  kit.box("metal", GOLD, [0, 0.05, CASE.z1 + 0.01], [cw, 0.1, 0.02]);
  kit.mat(marble, BOX, [0, 0.92, cz], [cw + 0.1, 0.04, 0.9]);
  kit.mat(GLASS, FACE, [0, 1.25, CASE.z1 - 0.07], [cw - 0.2, 0.6, 1]);
  kit.mat(GLASS, UP, [0, 1.55, cz], [cw - 0.2, 1, 0.7]);
  for (const s of [-1, 1])
    kit.mat(GLASS, BOX, [s * (cw / 2 - 0.1), 1.25, cz], [0.01, 0.6, 0.7]);
  kit.mat(GLASS, BOX, [0, SHELF - 0.008, cz], [cw - 0.3, 0.012, 0.62]);
  kit.box(
    "metal",
    GOLD,
    [0, SHELF - 0.008, CASE.z1 - 0.07],
    [cw - 0.3, 0.02, 0.014],
  );
  for (let i = 0; i <= 8; i++) {
    const x = -4.3 + i * 1.075;
    kit.box("metal", GOLD, [x, 1.25, CASE.z1 - 0.07], [0.02, 0.62, 0.02]);
    kit.box("metal", GOLD, [x, 1.25, CASE.z0 + 0.07], [0.02, 0.62, 0.02]);
  }
  kit.box("metal", GOLD, [0, 1.56, CASE.z1 - 0.07], [cw - 0.2, 0.025, 0.025]);
  kit.box("metal", GOLD, [0, 1.56, CASE.z0 + 0.07], [cw - 0.2, 0.025, 0.025]);
  kit.piece("glow", DOWN, lamp, [0, 1.545, cz], [cw - 0.5, 1, 0.5]);
  // trays: gold-rimmed china under the macarons, eclairs and croissants
  for (let t = 0; t < TRAYS; t++) {
    const x = TRAY_X0 + t * TRAY_PITCH + 0.21;
    kit.box("gloss", "#faf6ea", [x, SHELF + 0.006, -4.08], [0.39, 0.012, 0.36]);
    kit.box("metal", GOLD, [x, SHELF + 0.006, -3.905], [0.39, 0.014, 0.01]);
  }
  for (let t = 0; t < 4; t++) {
    const x = 1.55 + t * 0.7;
    kit.box("gloss", "#faf6ea", [x, SHELF + 0.006, -4.05], [0.62, 0.012, 0.4]);
    kit.box("metal", GOLD, [x, SHELF + 0.006, -3.855], [0.62, 0.014, 0.01]);
    // eclairs: a bun with a glaze, three rows of four on each tray
    for (let r = 0; r < 3; r++)
      for (let k = 0; k < 4; k++) {
        const ex = x - 0.24 + k * 0.16;
        const ez = -4.2 + r * 0.12;
        kit.box(
          "gloss",
          "#d8a860",
          [ex, SHELF + 0.03, ez],
          [0.13, 0.034, 0.045],
        );
        kit.box(
          "gloss",
          t % 2 ? "#5a3a2a" : "#f2e4c8",
          [ex, SHELF + 0.05, ez],
          [0.125, 0.012, 0.042],
        );
      }
  }
  // price cards along the case's front
  kit.mat(
    sign("sucre-tags", 1600, 90, drawTags, 0.1),
    FACE,
    [0, 1.025, CASE.z1 + 0.012],
    [5.6, 0.12, 1],
  );
  // cake stands and glass domes on the marble at either end
  for (const x of [-4.55, 4.55]) {
    kit.cyl("metal", GOLD, [x, 0.97, cz], 0.2, 0.06);
    kit.cyl("gloss", "#fbf6ea", [x, 1.02, cz], 0.3, 0.04);
  }

  // ---- the back counter: cream, marble top, espresso machine, boxes
  kit.box("gloss", CREAM, [0, 0.46, z0 + 0.2], [cw, 0.92, 0.4]);
  kit.mat(marble, BOX, [0, 0.94, z0 + 0.2], [cw + 0.1, 0.04, 0.44]);
  kit.box("metal", GOLD, [0, 0.07, z0 + 0.41], [cw, 0.04, 0.02]);
  // espresso machine: a steel body, a copper boiler, group heads and cups
  kit.box("metal", "#c9ccce", [3.2, 1.19, z0 + 0.2], [0.8, 0.4, 0.34]);
  kit.cyl("metal", "#b87b4a", [3.2, 1.5, z0 + 0.2], 0.32, 0.18);
  for (const dx of [-0.22, 0.22]) {
    kit.cyl("metal", "#2a2a2a", [3.2 + dx, 1.02, z0 + 0.38], 0.07, 0.05);
    kit.box("matte", "#1c1a18", [3.2 + dx, 1.0, z0 + 0.44], [0.03, 0.03, 0.1]);
  }
  for (let i = 0; i < 6; i++)
    kit.cyl(
      "gloss",
      "#faf6ea",
      [2.9 + i * 0.12, 1.4 + (i % 2 ? 0.04 : 0), z0 + 0.3],
      0.07,
      0.05,
    );
  // stacked cake boxes with ribbon, tied cartons, a tissue roll
  for (const [x, n] of [
    [-3.6, 4],
    [-3.0, 3],
    [-0.6, 5],
    [0.2, 3],
  ] as const)
    for (let i = 0; i < n; i++) {
      const c = PASTELS[(i + Math.round(x)) % PASTELS.length] ?? "#f4c8d6";
      kit.box("gloss", c, [x, 0.99 + i * 0.1, z0 + 0.2], [0.34, 0.1, 0.34]);
      kit.box(
        "matte",
        GOLD,
        [x, 0.99 + i * 0.1, z0 + 0.2],
        [0.03, 0.102, 0.342],
      );
    }
  kit.cyl("matte", "#e8a8bc", [1.2, 1.1, z0 + 0.2], 0.12, 0.3, [
    0,
    0,
    Math.PI / 2,
  ]);

  // ---- gold-rimmed shelves of gift boxes, tins and jars over the counter
  for (const [sx, y] of [
    [-2.55, 1.6],
    [-2.55, 2.05],
    [2.55, 1.6],
    [2.55, 2.05],
  ] as const) {
    kit.box("gloss", CREAM, [sx, y, z0 + 0.15], [3.6, 0.035, 0.26]);
    kit.box("metal", GOLD, [sx, y + 0.015, z0 + 0.275], [3.6, 0.02, 0.012]);
    for (const dx of [-1.7, 1.7])
      kit.box("metal", GOLD, [sx + dx, y - 0.1, z0 + 0.06], [0.03, 0.2, 0.04]);
  }
  for (const sx of [-2.55, 2.55])
    for (const y of [1.6, 2.05])
      for (let i = 0; i < 9; i++) {
        const x = sx - 1.6 + i * 0.4;
        const c = PASTELS[Math.floor(rnd() * 4)] ?? "#f4c8d6";
        if (i % 3 === 0) {
          kit.box("gloss", c, [x, y + 0.1, z0 + 0.15], [0.26, 0.16, 0.2]);
          kit.box(
            "matte",
            GOLD,
            [x, y + 0.1, z0 + 0.15],
            [0.025, 0.162, 0.202],
          );
        } else if (i % 3 === 1) {
          kit.cyl("gloss", c, [x, y + 0.11, z0 + 0.15], 0.16, 0.18);
          kit.cyl("metal", GOLD, [x, y + 0.205, z0 + 0.15], 0.165, 0.02);
        } else {
          kit.cyl("gloss", "#e6f0ee", [x, y + 0.1, z0 + 0.15], 0.15, 0.16);
          kit.sphere(
            "gloss",
            FLAVORS[Math.floor(rnd() * 8)] ?? ROSE,
            [x, y + 0.08, z0 + 0.15],
            [0.11, 0.09, 0.11],
          );
        }
      }
  // lit menu boards flanking the script sign, and the kitchen door
  for (const [x, key, draw] of [
    [-3.2, "sucre-board-a", drawPastryBoard],
    [3.2, "sucre-board-b", drawMacaronBoard],
  ] as const) {
    kit.box("metal", GOLD, [x, 3.0, z0 + 0.04], [1.7, 0.84, 0.05]);
    kit.mat(
      sign(key, 560, 520, draw, 0.2),
      FACE,
      [x, 3.0, z0 + 0.07],
      [1.6, 0.74, 1],
    );
  }
  kit.box("matte", "#4a2f2a", [5.6, 1.05, z0 + 0.04], [1.0, 2.1, 0.06]);
  kit.box("metal", GOLD, [5.6, 2.12, z0 + 0.05], [1.1, 0.05, 0.07]);
  kit.cyl("gloss", "#e8f0ee", [5.6, 1.6, z0 + 0.075], 0.3, 0.02, [
    Math.PI / 2,
    0,
    0,
  ]);
  kit.box("metal", GOLD, [5.2, 1.0, z0 + 0.09], [0.03, 0.3, 0.03]);

  // ---- the left wall: gilt mirrors and consoles with sconces between
  for (const z of [-3.6, -0.6, 2.4]) {
    kit.box("metal", GOLD, [x0 + 0.03, 2.0, z], [0.04, 2.15, 1.3]);
    kit.mat(MIRROR, BOX, [x0 + 0.045, 2.0, z], [0.01, 2.0, 1.15]);
    kit.box("matte", CREAM, [x0 + 0.17, 0.82, z], [0.3, 0.04, 1.1]);
    for (const dz of [-0.5, 0.5])
      kit.box("metal", GOLD, [x0 + 0.17, 0.4, z + dz], [0.04, 0.8, 0.04]);
    kit.mat(marble, BOX, [x0 + 0.17, 0.85, z], [0.34, 0.03, 1.12]);
  }
  for (const z of [-2.1, 0.9, 3.9]) {
    kit.box("metal", GOLD, [x0 + 0.05, 2.5, z], [0.04, 0.24, 0.1]);
    kit.piece(
      "glow",
      SPHERE,
      new THREE.Color("#ffe0c0").multiplyScalar(1.5),
      [x0 + 0.17, 2.56, z],
      [0.17, 0.2, 0.17],
    );
    kit.cyl("metal", GOLD, [x0 + 0.12, 2.45, z], 0.05, 0.03);
  }
  // ---- the right wall: framed prints, a lit cake fridge, gift shelves
  [
    [-3.0, "macaron"],
    [-1.4, "eclair"],
    [0.2, "tart"],
  ].forEach(([z, kind]) => {
    kit.box("metal", GOLD, [x1 - 0.04, 2.3, Number(z)], [0.03, 0.74, 0.58]);
    kit.mat(
      sign(
        `sucre-print-${kind}`,
        360,
        440,
        drawPrint(
          kind === "eclair" ? "eclair" : kind === "tart" ? "tart" : "macaron",
        ),
      ),
      FACE,
      [x1 - 0.058, 2.3, Number(z)],
      [0.5, 0.66, 1],
      [0, -Math.PI / 2, 0],
    );
  });
  // a lit cake fridge: an open cabinet with a glowing back and a glass front
  const FX = x1 - 0.45;
  kit.box(
    "glow",
    new THREE.Color("#fff0dc").multiplyScalar(0.9),
    [x1 - 0.07, 0.95, 2.2],
    [0.03, 1.8, 1.46],
  );
  for (const z of [1.45, 2.95])
    kit.box("matte", "#e8e0d0", [FX, 0.95, z], [0.8, 1.9, 0.04]);
  kit.box("matte", "#e8e0d0", [FX, 1.92, 2.2], [0.84, 0.04, 1.54]);
  kit.box("matte", "#e8e0d0", [FX, 0.06, 2.2], [0.84, 0.12, 1.54]);
  for (const y of [0.4, 0.85, 1.3]) {
    kit.box("gloss", "#f4efe4", [FX + 0.05, y, 2.2], [0.66, 0.02, 1.42]);
    for (let k = 0; k < 3; k++)
      kit.cyl(
        "gloss",
        PASTELS[(k + Math.round(y * 3)) % 4] ?? "#f4c8d6",
        [FX + 0.05, y + 0.07, 1.8 + k * 0.4],
        0.28,
        0.12,
      );
  }
  kit.mat(GLASS, BOX, [FX - 0.4, 0.97, 2.2], [0.012, 1.7, 1.46]);
  kit.box("metal", GOLD, [FX - 0.41, 1.0, 2.9], [0.02, 0.5, 0.025]);
  // a gift display: posts and four boards of boxed sweets and tins
  for (const z of [-3.9, -2.5])
    for (const dx of [-0.2, 0.2])
      kit.box("metal", GOLD, [FX + dx, 0.85, z], [0.03, 1.7, 0.03]);
  for (const y of [0.4, 0.85, 1.3, 1.7]) {
    kit.box("gloss", CREAM, [FX, y, -3.2], [0.46, 0.03, 1.5]);
    for (let k = 0; k < 4; k++) {
      const c = PASTELS[(k + Math.round(y * 5)) % 4] ?? "#f4c8d6";
      if ((k + Math.round(y * 5)) % 2) {
        kit.box(
          "gloss",
          c,
          [FX, y + 0.09, -3.8 + k * 0.38],
          [0.28, 0.15, 0.24],
        );
        kit.box(
          "matte",
          GOLD,
          [FX, y + 0.09, -3.8 + k * 0.38],
          [0.03, 0.152, 0.242],
        );
      } else {
        kit.cyl("gloss", c, [FX, y + 0.1, -3.8 + k * 0.38], 0.2, 0.17);
        kit.cyl("metal", GOLD, [FX, y + 0.19, -3.8 + k * 0.38], 0.205, 0.02);
      }
    }
  }
  // ---- by the door: topiaries, a hours plate, an EXIT, a wet-floor sign
  for (const x of [x0 + 0.7, x1 - 0.7]) {
    kit.cyl("metal", GOLD, [x, 0.22, z1 - 0.8], 0.36, 0.44);
    kit.cyl("matte", "#5a3a22", [x, 0.6, z1 - 0.8], 0.04, 0.36);
    kit.sphere("matte", "#3f7a4a", [x, 1.05, z1 - 0.8], [0.62, 0.62, 0.62]);
  }
  kit.mat(
    sign("sucre-hours", 300, 220, drawHours),
    FACE,
    [x1 - 0.06, 1.5, 4.9],
    [0.36, 0.26, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("sucre-exit", 256, 96, drawExit, 1),
    FACE,
    [x1 - 0.06, 2.6, 5.4],
    [0.4, 0.15, 1],
    [0, -Math.PI / 2, 0],
  );

  tipJar(kit, [3.35, TOP, -3.95]);

  // ---- the stand: marble pedestal on a gold plinth, for the tower game
  kit.mat(marble, CYL, [STAND[0], 0.475, STAND[1]], [0.9, 0.95, 0.9]);
  kit.mat(
    marble,
    CYL,
    [STAND[0], STAND_TOP - 0.05, STAND[1]],
    [0.96, 0.1, 0.96],
  );
  kit.piece("metal", CYL, GOLD, [STAND[0], 0.04, STAND[1]], [1.02, 0.08, 1.02]);
  kit.piece(
    "metal",
    CYL,
    GOLD,
    [STAND[0], STAND_TOP - 0.095, STAND[1]],
    [0.98, 0.012, 0.98],
  );

  // ---- tables: marble tops on gilt pedestals, a tea set and a rose each
  for (const [x, z] of TABLES) {
    kit.mat(marble, CYL, [x, 0.74, z], [0.8, 0.035, 0.8]);
    kit.piece("metal", CYL, GOLD, [x, 0.718, z], [0.82, 0.012, 0.82]);
    kit.cyl("metal", GOLD, [x, 0.37, z], 0.06, 0.7);
    kit.cyl("metal", GOLD, [x, 0.025, z], 0.42, 0.05);
    kit.cyl("gloss", "#fbf6ea", [x + 0.2, 0.765, z + 0.12], 0.2, 0.012);
    for (let k = 0; k < 3; k++)
      kit.piece(
        "gloss",
        SPHERE,
        FLAVORS[(k * 3 + Math.round(x)) % 8] ?? ROSE,
        [x + 0.14 + k * 0.06, 0.785, z + 0.12],
        [0.055, 0.03, 0.055],
      );
    kit.cyl("gloss", "#e6f0ee", [x - 0.22, 0.79, z + 0.18], 0.045, 0.08);
    kit.cyl("matte", "#4a7a3a", [x - 0.22, 0.87, z + 0.18], 0.006, 0.1);
    kit.sphere("matte", ROSE, [x - 0.22, 0.93, z + 0.18], [0.07, 0.06, 0.07]);
    napkinBox(kit, [x - 0.05, 0.76, z + 0.3]);
  }

  // ---- the crystal chandelier: a gold column, two rings of drops, arms
  const CX = 1.5;
  const CZ = 1.2;
  kit.cyl("metal", GOLD, [CX, H - 0.5, CZ], 0.02, 1.0);
  kit.cyl("metal", GOLD, [CX, H - 1.02, CZ], 0.06, 0.12);
  for (const [r, y, n] of [
    [0.5, H - 0.95, 16],
    [0.28, H - 0.78, 10],
  ] as const) {
    kit.piece("metal", CYL, GOLD, [CX, y, CZ], [r * 2, 0.012, r * 2]);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = CX + Math.cos(a) * r;
      const pz = CZ + Math.sin(a) * r;
      kit.cyl("metal", GOLD, [px, y + 0.1, pz], 0.012, 0.2);
      kit.sphere(
        "glow",
        new THREE.Color("#fff4e0").multiplyScalar(2),
        [px, y + 0.2, pz],
        [0.035, 0.05, 0.035],
      );
      kit.piece(
        "glow",
        OCT,
        new THREE.Color("#fff8f0").multiplyScalar(1.2),
        [px, y - 0.06, pz],
        [0.032, 0.09, 0.032],
      );
    }
  }
  kit.piece(
    "glow",
    OCT,
    new THREE.Color("#fff8f0").multiplyScalar(1.2),
    [CX, H - 1.12, CZ],
    [0.07, 0.18, 0.07],
  );

  contactShadows(kit, [
    ...TABLES.map(([x, z]) => [x, z, 2.2, 1.8] as const),
    [STAND[0], STAND[1], 1.5, 1.5],
    [x1 - 0.45, 2.2, 1.2, 1.8],
    [x1 - 0.45, -3.2, 0.9, 1.8],
    [x0 + 0.17, -3.6, 0.7, 1.4],
    [x0 + 0.17, -0.6, 0.7, 1.4],
    [x0 + 0.17, 2.4, 0.7, 1.4],
  ]);

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/**
 * The macarons in the case: two instanced draws (shells tinted per instance,
 * and a cream filling band), matrices written once in a layout effect.
 */
function Macarons(): JSX.Element {
  const shells = useRef<THREE.InstancedMesh>(null);
  const cream = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const s = shells.current;
    const c = cream.current;
    if (!s || !c) return;
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    MACARONS.forEach(([x, y, z, flavor], i) => {
      o.position.set(x, y, z);
      o.scale.set(0.062, 0.034, 0.062);
      o.updateMatrix();
      s.setMatrixAt(i, o.matrix);
      s.setColorAt(i, col.set(FLAVORS[flavor] ?? ROSE));
      o.position.set(x, y, z);
      o.scale.set(0.06, 0.012, 0.06);
      o.updateMatrix();
      c.setMatrixAt(i, o.matrix);
    });
    s.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
    if (s.instanceColor) s.instanceColor.needsUpdate = true;
    s.computeBoundingSphere();
    c.computeBoundingSphere();
  }, []);
  return (
    <>
      <instancedMesh
        ref={shells}
        args={[undefined, undefined, MACARONS.length]}
      >
        <sphereGeometry args={[0.5, 10, 6]} />
        <meshStandardMaterial roughness={0.5} />
      </instancedMesh>
      <instancedMesh ref={cream} args={[undefined, undefined, MACARONS.length]}>
        <cylinderGeometry args={[0.5, 0.5, 1, 10]} />
        <meshStandardMaterial color="#fbf3e0" roughness={0.8} />
      </instancedMesh>
    </>
  );
}

/**
 * The tower going up on the stand, and the macaron sliding over it. Layers
 * are rewritten when the session state changes; the sliding macaron follows
 * the clock each frame (no allocation: it only sets position and scale).
 */
function Tower() {
  const s = tower.use();
  const layers = useRef<THREE.InstancedMesh>(null);
  const slider = useRef<THREE.Mesh>(null);
  useLayoutEffect(() => {
    const m = layers.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    // the base layer is the stand itself; macarons from 1 up
    const list = s.on ? s.tower.layers.slice(1, MAX_LAYERS + 1) : [];
    list.forEach((l, i) => {
      o.position.set(
        STAND[0] + l.x * UNIT,
        STAND_TOP + LAYER / 2 + i * LAYER,
        STAND[1],
      );
      o.scale.set(l.width * UNIT, LAYER, WIDTH * UNIT);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(
        i,
        c.set(MACARON_COLORS[i % MACARON_COLORS.length] ?? "#fff"),
      );
    });
    m.count = list.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [s]);
  useFrame(() => {
    const m = slider.current;
    if (!m) return;
    const live = tower.get();
    m.visible = live.on && !live.tower.over;
    if (!m.visible) return;
    const top = live.tower.layers[live.tower.layers.length - 1];
    m.position.set(
      STAND[0] + sliderNow(performance.now()) * UNIT,
      STAND_TOP + LAYER / 2 + Math.min(height(live.tower), MAX_LAYERS) * LAYER,
      STAND[1],
    );
    m.scale.set((top?.width ?? WIDTH) * UNIT, LAYER, WIDTH * UNIT);
  });
  return (
    <>
      <instancedMesh
        ref={layers}
        args={[undefined, undefined, MAX_LAYERS]}
        frustumCulled={false}
      >
        <sphereGeometry args={[0.5, 16, 8]} />
        <meshStandardMaterial roughness={0.45} />
      </instancedMesh>
      <mesh ref={slider} visible={false}>
        <sphereGeometry args={[0.5, 16, 8]} />
        <meshStandardMaterial color="#ffb3d9" roughness={0.45} />
      </mesh>
    </>
  );
}

/** Models cycled along the case's lower tier (the Bakery pack). */
const CASE_MODELS = [
  "tart-fruit",
  "pie-berry",
  "tart-choc",
  "pie-cream",
  "pie-lattice",
  "cake-strawberry",
] as const;
/** Slots (of 14, one per 0.6 m of marble) left empty for the two layer cakes `Fitout` draws. */
const CAKE_SLOTS = new Set([4, 9]);
/** The lower tier's pies and tarts: one per 0.6 m on the marble, minus the cake slots. */
const CASE_BAKES: readonly Bake[] = Array.from({ length: 14 }, (_, i) => ({
  model: CASE_MODELS[i % CASE_MODELS.length] ?? "pie-berry",
  x: CASE.x0 + 0.4 + i * 0.6,
  y: TOP + 0.004,
  z: (CASE.z0 + CASE.z1) / 2,
  yaw: i * 1.3,
})).filter((_, i) => !CAKE_SLOTS.has(i));

/** The Meshy ribbon counter, three modules along the pastry case as its
 * visible face (optional decor, so a failed load leaves the plain case). Metal
 * is lowered: the room's light has little for it to reflect. */
function RibbonCounter(): JSX.Element {
  const at = useMemo(
    () => RIBBON_COUNTER.at.map(([x, z]) => [x, 0, z, 0] as const),
    [],
  );
  const { width, depth, height } = RIBBON_COUNTER;
  // a failed load leaves plain boxes over the blockers, not invisible walls
  return (
    <AssetBoundary
      fallback={
        <FootprintFallback
          footprints={RIBBON_BASES}
          height={height}
          color="#d9e4d2"
        />
      }
    >
      <Suspense fallback={null}>
        <PropSet
          model="sucre-patisserie-ribbon-counter"
          dir={meshyDir("sucre-patisserie-ribbon-counter")}
          at={at}
          allParts
          metalness={0.2}
          width={width}
          depth={depth}
          height={height}
        />
      </Suspense>
    </AssetBoundary>
  );
}

/** The patisserie's furnishings: the merged kit plus the instanced models (chairs, tea sets, cakes, croissants, vases, register). */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  const chairs = useMemo(
    () =>
      TABLES.flatMap(([x, z]) => [
        [x - 0.75, 0, z, Math.PI / 2] as const,
        [x + 0.75, 0, z, -Math.PI / 2] as const,
      ]),
    [],
  );
  return (
    <>
      <primitive object={group} />
      <RibbonCounter />
      <Macarons />
      <Bakes items={CASE_BAKES} />
      <FoodSet
        model="painted_wooden_chair_01"
        width={0.46}
        depth={0.46}
        height={0.88}
        paint="#f3d6da"
        at={chairs}
      />
      <FoodSet
        model="tea_set_01"
        width={0.34}
        depth={0.26}
        height={0.12}
        at={TABLES.map(([x, z]) => [x - 0.1, 0.755, z - 0.1, 0.4] as const)}
      />
      <FoodSet
        model="strawberry_chocolate_cake"
        width={0.28}
        depth={0.28}
        height={0.1}
        at={[
          [CASE.x0 + 0.4 + 4 * 0.6, TOP + 0.004, (CASE.z0 + CASE.z1) / 2, 0],
          [CASE.x0 + 0.4 + 9 * 0.6, TOP + 0.004, (CASE.z0 + CASE.z1) / 2, 0.6],
        ]}
      />
      <FoodSet
        model="croissant"
        width={0.15}
        depth={0.08}
        height={0.06}
        at={[-0.9, -0.5, 0.3, 1.1].flatMap((x, i) => [
          [x, SHELF + 0.01, -4.12 + (i % 2) * 0.02, 0.2 * i] as const,
          [x + 0.19, SHELF + 0.01, -4.0, 0.3 + i * 0.1] as const,
          [x + 0.05, SHELF + 0.01, -3.88, -0.2] as const,
        ])}
      />
      <FoodSet
        model="brass_vase_03"
        width={0.16}
        depth={0.16}
        height={0.34}
        at={[
          [x0 + 0.17, 0.87, -3.6, 0],
          [x0 + 0.17, 0.87, 2.4, 0],
          [-4.55, 1.06, (CASE.z0 + CASE.z1) / 2, 0],
          [4.55, 1.06, (CASE.z0 + CASE.z1) / 2, 0],
        ]}
      />
      <FoodSet
        model="CashRegister_01"
        width={0.4}
        depth={0.36}
        height={0.34}
        at={[[3.9, TOP, -3.9, -0.3]]}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[-2.2, 0, 5.2, 0.3]]}
      />
    </>
  );
}

/**
 * Sucre on Park Avenue: a cream and sage salon de the, a long glass case of
 * macarons, croissants, eclairs, tarts and cakes, marble tables under a
 * crystal chandelier, and the marble stand where you can build a macaron
 * tower. Colette bakes.
 */
export function Patisserie({ onPick }: { onPick: PickHandler }): JSX.Element {
  return (
    <>
      <color attach="background" args={["#2a1a20"]} />
      <HdriLight file="anniversary_lounge" intensity={0.25} />
      <hemisphereLight args={["#fff4f8", "#a88a88", 0.9]} />
      <pointLight
        position={[1.5, 3.0, 1.2]}
        color="#ffe2bd"
        intensity={9}
        distance={14}
      />
      <pointLight
        position={[0, 2.4, -3]}
        color="#ffd8b0"
        intensity={6}
        distance={9}
      />
      <Floor
        width={W}
        depth={D}
        color="#e9e1d6"
        texture={{ id: "hex_tile_white", scale: 1.6 }}
        roughness={0.75}
        mirror={0.05}
        mixStrength={0.3}
        low={{ metalness: 0, roughness: 0.75 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.patisserie} color="#ffc8dd" />
      <Fitout />
      <Tower />
      <NeonText
        text="sucre"
        color="#ff8ac8"
        font={SCRIPT}
        width={2.2}
        k={2.4}
        position={[0, 3.05, z0 + 0.06]}
      />
      <TalkingNpc
        name="Colette"
        role="server"
        look={BAKER_LOOK}
        mood="idle"
        at={[BAKER[0], 0, BAKER[1]]}
        rot={0}
        seed={551}
        greet
        context={{ venue: "patisserie", neighborhood: "uptown" }}
      />
      <group position={[5.6, 0, 2.2]} rotation-y={-2.2}>
        <CrowdFigure look={GUEST} move="chatting" seed={552} />
      </group>
    </>
  );
}
