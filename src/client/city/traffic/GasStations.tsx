// The city's gas stations, drawn like a modern American roadside station with
// no real brands: a white-fascia canopy with one colored stripe and recessed
// light cans over concrete pump islands, clad steel columns, instanced fuel
// dispensers (a downloaded model, two nozzles each), a glass-fronted
// convenience store under a dark name fascia, an ice chest, propane cage, air
// pump and a price pylon. The static pieces merge into a few draw calls per
// station (one vertex-colored paint material carries every flat color) and the
// whole station is skipped past `DRAW_DISTANCE`. Layout and pump positions come
// from game/city/traffic/gasStations.ts, which the fuel prompt and walk area share.
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  APRON,
  GAS_STATIONS,
  islandsOf,
  MART,
  outX,
  SIDEWALK,
  type GasStation,
} from "../../../game/city/traffic/gasStations.ts";
import { Batch } from "../../rooms/shared/batch.ts";
import { canvasTex, hdr } from "../../rooms/shared/materials.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { partsOf } from "../street/CityFurniture.tsx";
import { disposeInstanced } from "../dispose.ts";
import { useDaylight } from "../weather/daylight.ts";
import { surface } from "../worldTexture.ts";
import { isMesh } from "../../world/guards.ts";

/** Stations past this distance (meters) aren't drawn. */
const DRAW_DISTANCE = 180;

/** The fuel dispenser (AspectStudios, CC-BY: docs/assets.md). */
const PUMP_URL = "/models/meshy/street/gas-pump.glb";
/** A dispenser cabinet's height in meters (the model is trimmed to the cabinet:
 * art/street/trim_gas_pump.mjs), and how much its width and depth are squeezed
 * so it reads as a slim dispenser, not a squat box. */
const PUMP_HEIGHT = 1.45;
const PUMP_WIDTH = 0.8;
const PUMP_DEPTH = 0.88;
/** Top of an island's curb (meters), where the dispensers and columns stand. */
const ISLAND_TOP = 0.22;
/** The canopy's underside height and the fascia's height (meters). */
const CANOPY_LOW = 4.9;
const FASCIA = 1.0;
/** The mart's wall height and the height where its glass front ends under the dark name fascia (meters). */
const MART_H = 4.2;
const GLASS_TOP = 3.0;

const CONCRETE = surface("garage_floor", { scale: 0.25, color: "#c4c2c8" });
const ISLAND = surface("concrete_pavement", { scale: 0.5, color: "#d0cfd2" });
const MART_WALL = surface("beige_wall_001", { scale: 0.5, color: "#e2dccf" });
/** Every flat color (white fascia, dark frames, gray bollards, tanks) rides in
 * the geometry's `color` attribute, so one material and one draw call. */
const PAINT = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.55,
  // lifted a little at night (see GasStations): the canopy's lights are
  // drawn, not real, so its paint would otherwise sit in the dark
  emissive: "#3a3d48",
  emissiveIntensity: 0,
});
const CAN = new THREE.MeshBasicMaterial({
  color: hdr("#fff6e0", 2.2),
  toneMapped: false,
});

/** The painted pieces' colors. */
const WHITE = "#f1f2f4";
const SOFFIT = "#c9ccd2";
const STEEL = "#8d9299";
const DARK = "#22242a";
const FASCIA_DARK = "#2b2d33";

/** Dollars per gallon at each station (regular, plus, diesel), in GAS_STATIONS order. */
const PRICES: readonly (readonly [number, number, number])[] = [
  [3.49, 3.79, 4.19],
  [3.59, 3.89, 4.29],
  [3.39, 3.69, 4.09],
];
/** Each mart's generic name over its door. */
const MART_NAMES: Readonly<Record<string, string>> = {
  "glow-gas": "FOOD MART",
  "night-owl-fuel": "QUICK STOP",
  "lucky-pump": "CORNER MARKET",
};

/** Paints every vertex of `g` (in place, and returns it) with `hex` in its `color` attribute, which PAINT reads. */
function painted(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const c = new THREE.Color(hex);
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
}

/** The price pylon's face: name header over a black LED price panel. */
function pylonTex(s: GasStation, prices: readonly number[]) {
  return canvasTex(512, 768, (ctx) => {
    ctx.fillStyle = "#101114";
    ctx.fillRect(0, 0, 512, 768);
    // header: white with the station's stripe and name
    ctx.fillStyle = "#f3f4f6";
    ctx.fillRect(0, 0, 512, 200);
    ctx.fillStyle = s.color;
    ctx.fillRect(0, 128, 512, 26);
    ctx.fillStyle = "#23252b";
    ctx.textAlign = "center";
    ctx.font = "bold 76px Arial, sans-serif";
    ctx.fillText(s.name, 256, 104, 470);
    // rows
    const rows = ["REGULAR", "PLUS", "DIESEL"];
    rows.forEach((label, i) => {
      const y = 200 + i * 189;
      ctx.fillStyle = "#2b2d33";
      ctx.fillRect(0, y, 512, 3);
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.font = "bold 40px Arial, sans-serif";
      ctx.fillText(label, 24, y + 112);
      const p = prices[i] ?? 0;
      const [whole = "", frac = ""] = p.toFixed(2).split(".");
      ctx.fillStyle = "#ffb12a";
      ctx.textAlign = "right";
      ctx.font = "bold 124px 'Courier New', monospace";
      ctx.fillText(`${whole}.${frac}`, 452, y + 140);
      ctx.font = "bold 56px 'Courier New', monospace";
      ctx.fillText("9", 500, y + 84);
    });
    ctx.strokeStyle = "#3a3d45";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 760);
  });
}

/** The station's name for the canopy's long faces, on the fascia's white. */
function canopyTex(s: GasStation) {
  return canvasTex(1024, 128, (ctx) => {
    ctx.fillStyle = WHITE;
    ctx.fillRect(0, 0, 1024, 128);
    ctx.fillStyle = "#23252b";
    ctx.textAlign = "center";
    ctx.font = "bold 92px Arial, sans-serif";
    ctx.fillText(s.name, 512, 98, 960);
  });
}

/** The mart's name in white block letters on its dark fascia. */
function martTex(name: string, color: string) {
  return canvasTex(1024, 96, (ctx) => {
    ctx.fillStyle = FASCIA_DARK;
    ctx.fillRect(0, 0, 1024, 96);
    ctx.fillStyle = color;
    ctx.fillRect(0, 88, 1024, 8);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "bold 66px Arial, sans-serif";
    ctx.fillText(name, 512, 68, 900);
  });
}

/**
 * The shop seen through the storefront glass: warm light panels, back wall
 * shelves of packaged goods, a bank of coolers and the aisle ends. Painted
 * once from a fixed sequence so every station's window matches its neighbors.
 */
function interiorTex() {
  return canvasTex(1536, 240, (ctx) => {
    const w = 1536;
    const h = 240;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#fff4d8");
    g.addColorStop(1, "#d9c18f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // ceiling light panels
    ctx.fillStyle = "#ffffff";
    for (let x = 30; x < w; x += 190) ctx.fillRect(x, 8, 130, 14);
    // back wall shelves of goods
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const goods = ["#d8392f", "#2f7dd8", "#f2c230", "#3aa65a", "#e8e4dc"];
    for (let row = 0; row < 3; row++) {
      const y = 62 + row * 38;
      ctx.fillStyle = "#6b5a44";
      ctx.fillRect(0, y + 30, w, 4);
      for (let x = 0; x < w; x += 14) {
        if (rnd() < 0.12) continue;
        ctx.fillStyle = goods[Math.floor(rnd() * goods.length)] ?? "#d8392f";
        ctx.fillRect(x + 2, y + 6 + rnd() * 6, 10, 24);
      }
    }
    // coolers: tall cold-lit doors in the right third
    for (let x = 1020; x < 1480; x += 60) {
      ctx.fillStyle = "#cfe9ff";
      ctx.fillRect(x, 56, 54, 140);
      ctx.fillStyle = "#4a82b8";
      ctx.fillRect(x, 56, 54, 6);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = goods[Math.floor(rnd() * goods.length)] ?? "#2f7dd8";
        ctx.fillRect(x + 6, 70 + k * 30, 42, 20);
      }
    }
    // the counter and the aisle ends, darker, nearest the glass
    ctx.fillStyle = "#7a6246";
    ctx.fillRect(120, 168, 300, 58);
    ctx.fillStyle = "#3b3a3a";
    for (const x of [520, 700, 880]) ctx.fillRect(x, 96, 46, 144);
    // the floor
    const f = ctx.createLinearGradient(0, 200, 0, h);
    f.addColorStop(0, "rgba(120,100,70,0)");
    f.addColorStop(1, "rgba(120,100,70,0.7)");
    ctx.fillStyle = f;
    ctx.fillRect(0, 200, w, 40);
  });
}

/** Small signs for the ice chest, air pump and propane cage, one cell each. */
const LABELS = ["ICE", "AIR", "PROPANE"] as const;
function labelTex() {
  return canvasTex(768, 128, (ctx) => {
    const cells: readonly [string, string][] = [
      ["#ffffff", "#1d6fd1"],
      ["#1d4f91", "#ffffff"],
      ["#d8391f", "#ffffff"],
    ];
    LABELS.forEach((text, i) => {
      const [bg = "#fff", fg = "#000"] = cells[i] ?? [];
      ctx.fillStyle = bg;
      ctx.fillRect(i * 256, 0, 256, 128);
      ctx.fillStyle = fg;
      ctx.textAlign = "center";
      ctx.font = "bold 80px Arial, sans-serif";
      ctx.fillText(text, i * 256 + 128, 96, 236);
    });
  });
}

/** A plane showing one cell of the label atlas. */
function labelPlane(w: number, h: number, name: (typeof LABELS)[number]) {
  const g = new THREE.PlaneGeometry(w, h);
  const cell = LABELS.indexOf(name);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setX(i, (cell + uv.getX(i)) / 3);
  return g;
}

/** A soft warm pool of light, stretched over the forecourt. */
function poolTex() {
  return canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
    g.addColorStop(0, "rgba(255,240,205,0.95)");
    g.addColorStop(0.55, "rgba(255,230,185,0.5)");
    g.addColorStop(1, "rgba(255,225,170,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
}

/**
 * One station's static pieces, merged per material into a group (`Batch`),
 * plus the materials and textures this station made, to dispose on unmount.
 * `index` picks its price row; `shared` holds the textures every station uses.
 */
function build(
  s: GasStation,
  index: number,
  shared: {
    interior: THREE.Texture;
    labels: THREE.Texture;
    pool: THREE.Material;
  },
) {
  const side = s.side;
  const z0 = s.z0;
  const z1 = s.z1;
  const midZ = (z0 + z1) / 2;
  const lotX = outX(s, SIDEWALK + APRON / 2);
  const front = outX(s, SIDEWALK + APRON);
  const martX = outX(s, SIDEWALK + APRON + MART / 2);
  const batch = new Batch();
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  /** A painted box at a position. */
  const box = (
    w: number,
    h: number,
    d: number,
    hex: string,
    x: number,
    y: number,
    z: number,
  ) =>
    batch.add(painted(new THREE.BoxGeometry(w, h, d), hex), PAINT, {
      position: [x, y, z],
    });

  // the forecourt slab, a hair above the street
  batch.add(
    new THREE.BoxGeometry(SIDEWALK + APRON + MART, 0.06, z1 - z0),
    CONCRETE,
    { position: [outX(s, (SIDEWALK + APRON + MART) / 2), 0.02, midZ] },
  );

  // the canopy's light on the forecourt at night (opacity follows the hour)
  batch.add(new THREE.PlaneGeometry(14, 26), shared.pool, {
    position: [lotX, 0.075, midZ],
    rotation: [-Math.PI / 2, 0, 0],
  });

  // pump islands: a concrete curb, gray bollards, a trash can and squeegee
  // bucket between the dispensers, and a clad column at each end
  const stripe = new THREE.MeshStandardMaterial({
    color: s.color,
    emissive: s.color,
    emissiveIntensity: 0.45,
    roughness: 0.4,
  });
  materials.push(stripe);
  const columns: number[] = [];
  for (const island of islandsOf(s)) {
    const zs = island.map((p) => p[1]);
    const iz = (Math.min(...zs) + Math.max(...zs)) / 2;
    batch.add(new THREE.BoxGeometry(1, 0.2, 5), ISLAND, {
      position: [lotX, 0.12, iz],
    });
    for (const end of [-1, 1]) {
      columns.push(iz + end * 2.15);
      for (const sx of [-1, 1])
        batch.add(
          painted(new THREE.CylinderGeometry(0.09, 0.09, 1, 10), STEEL),
          PAINT,
          { position: [lotX + sx * 0.4, ISLAND_TOP + 0.5, iz + end * 2.2] },
        );
    }
    batch.add(
      painted(new THREE.CylinderGeometry(0.19, 0.17, 0.8, 14), "#34413a"),
      PAINT,
      { position: [lotX, ISLAND_TOP + 0.4, iz - 0.28] },
    );
    batch.add(
      painted(new THREE.CylinderGeometry(0.205, 0.205, 0.06, 14), "#262e29"),
      PAINT,
      { position: [lotX, ISLAND_TOP + 0.83, iz - 0.28] },
    );
    batch.add(
      painted(new THREE.CylinderGeometry(0.15, 0.12, 0.34, 12), "#2f6fb0"),
      PAINT,
      { position: [lotX, ISLAND_TOP + 0.17, iz + 0.5] },
    );
    // each dispenser's hat: a white head over both faces with a colored band
    for (const dz of [-1.2, 1.2]) {
      box(
        0.94,
        0.22,
        0.92,
        WHITE,
        lotX,
        ISLAND_TOP + PUMP_HEIGHT + 0.11,
        iz + dz,
      );
      batch.add(new THREE.BoxGeometry(0.96, 0.07, 0.94), stripe, {
        position: [lotX, ISLAND_TOP + PUMP_HEIGHT + 0.08, iz + dz],
      });
    }
  }

  // the canopy: clad columns with a colored base band, a white fascia with one
  // stripe and the name, a gray soffit and recessed light cans
  const colH = CANOPY_LOW - ISLAND_TOP;
  for (const cz of columns) {
    box(0.55, colH, 0.55, WHITE, lotX, ISLAND_TOP + colH / 2, cz);
    box(0.6, 1.1, 0.6, s.color, lotX, ISLAND_TOP + 0.55, cz);
    box(0.62, 0.1, 0.62, DARK, lotX, ISLAND_TOP + 1.15, cz);
  }
  const fasciaY = CANOPY_LOW + FASCIA / 2;
  box(10, FASCIA, 22, WHITE, lotX, fasciaY, midZ);
  box(10.3, 0.1, 22.3, "#b4b8c0", lotX, CANOPY_LOW + FASCIA + 0.05, midZ);
  batch.add(new THREE.BoxGeometry(10.06, 0.26, 22.06), stripe, {
    position: [lotX, CANOPY_LOW + 0.3, midZ],
  });
  batch.add(painted(new THREE.PlaneGeometry(9.96, 21.96), SOFFIT), PAINT, {
    position: [lotX, CANOPY_LOW - 0.012, midZ],
    rotation: [Math.PI / 2, 0, 0],
  });
  for (const dx of [-2.6, 2.6])
    for (let dz = -9; dz <= 9; dz += 3) {
      batch.add(
        painted(new THREE.RingGeometry(0.21, 0.3, 14), "#9a9ea6"),
        PAINT,
        {
          position: [lotX + dx, CANOPY_LOW - 0.02, midZ + dz],
          rotation: [Math.PI / 2, 0, 0],
        },
      );
      batch.add(new THREE.CircleGeometry(0.21, 14), CAN, {
        position: [lotX + dx, CANOPY_LOW - 0.02, midZ + dz],
        rotation: [Math.PI / 2, 0, 0],
      });
    }
  // the name on both long faces, over the stripe
  const nameTex = canopyTex(s);
  const nameMat = new THREE.MeshBasicMaterial({
    map: nameTex,
    toneMapped: false,
  });
  textures.push(nameTex);
  materials.push(nameMat);
  for (const out of [-1, 1])
    batch.add(new THREE.PlaneGeometry(8, 0.5), nameMat, {
      position: [lotX + out * 5.04, CANOPY_LOW + 0.72, midZ],
      rotation: [0, (out * Math.PI) / 2, 0],
    });

  // the convenience store: stucco body, flat parapet, dark name fascia,
  // full-height glass front with dark frames and a double door
  batch.add(new THREE.BoxGeometry(MART, MART_H, z1 - z0 - 4), MART_WALL, {
    position: [martX, MART_H / 2, midZ],
  });
  const fx = (dd: number) => front - side * dd;
  const faceYaw = (-side * Math.PI) / 2;
  const glassW = 18;
  const glassBottom = 0.25;
  const glassH = GLASS_TOP - glassBottom;
  const glass = new THREE.MeshBasicMaterial({
    map: shared.interior,
    color: "#efe6d2",
    toneMapped: false,
  });
  materials.push(glass);
  batch.add(new THREE.PlaneGeometry(glassW, glassH), glass, {
    position: [fx(0.03), glassBottom + glassH / 2, midZ],
    rotation: [0, faceYaw, 0],
  });
  // frames: sill, head, transom, and a mullion every 3 m with the door pair
  // (dark handles) in the middle
  box(0.1, 0.25, glassW + 0.2, DARK, fx(0.06), 0.13, midZ);
  box(0.1, 0.2, glassW + 0.2, DARK, fx(0.06), GLASS_TOP + 0.05, midZ);
  box(0.08, 0.1, glassW, DARK, fx(0.05), 2.35, midZ);
  for (const dz of [-9, -6, -3, -1.5, 0, 1.5, 3, 6, 9])
    box(0.1, glassH, 0.1, DARK, fx(0.06), glassBottom + glassH / 2, midZ + dz);
  for (const dz of [-0.35, 0.35])
    box(0.06, 1.0, 0.05, STEEL, fx(0.14), 1.15, midZ + dz);
  // the dark name fascia, a light coping on top
  box(0.3, 1.2, z1 - z0 - 3.7, FASCIA_DARK, fx(0.15), GLASS_TOP + 0.7, midZ);
  box(MART + 0.3, 0.14, z1 - z0 - 3.7, "#d7d4cc", martX, MART_H + 0.07, midZ);
  const martName = martTex(MART_NAMES[s.id] ?? "FOOD MART", s.color);
  const martMat = new THREE.MeshBasicMaterial({
    map: martName,
    toneMapped: false,
  });
  textures.push(martName);
  materials.push(martMat);
  batch.add(new THREE.PlaneGeometry(9.6, 0.9), martMat, {
    position: [fx(0.31), GLASS_TOP + 0.7, midZ],
    rotation: [0, faceYaw, 0],
  });

  // the ice chest and propane cage either side of the door, the air pump at
  // the corner of the lot
  const icez = midZ - 4.5;
  box(0.65, 1.0, 1.3, WHITE, fx(0.5), 0.5, icez);
  box(0.69, 0.1, 1.34, "#1d6fd1", fx(0.5), 1.04, icez);
  const labels = new THREE.MeshBasicMaterial({
    map: shared.labels,
    toneMapped: false,
  });
  materials.push(labels);
  batch.add(labelPlane(0.9, 0.45, "ICE"), labels, {
    position: [fx(0.84), 0.55, icez],
    rotation: [0, faceYaw, 0],
  });
  const cagez = midZ + 4.5;
  for (const dz of [-0.7, 0.7])
    for (const dx of [-0.35, 0.35])
      box(0.05, 1.6, 0.05, STEEL, fx(0.5 + dx), 0.8, cagez + dz);
  for (const y of [0.05, 0.8, 1.6])
    box(0.8, 0.05, 1.5, STEEL, fx(0.5), y, cagez);
  for (const dz of [-0.7, 0.7])
    box(0.05, 0.05, 0.05, STEEL, fx(0.5), 1.6, cagez + dz);
  for (let i = 0; i < 6; i++)
    batch.add(
      painted(new THREE.CylinderGeometry(0.14, 0.14, 0.5, 10), "#f0efe8"),
      PAINT,
      {
        position: [
          fx(0.5 + ((i % 2) - 0.5) * 0.4),
          0.3 + Math.floor(i / 3) * 0.75,
          cagez + ((i % 3) - 1) * 0.42,
        ],
      },
    );
  batch.add(labelPlane(0.9, 0.3, "PROPANE"), labels, {
    position: [fx(0.9), 1.3, cagez],
    rotation: [0, faceYaw, 0],
  });
  const airX = fx(0.9);
  const airZ = z0 + 1.2;
  box(0.4, 1.4, 0.4, "#2d5aa0", airX, 0.7, airZ);
  box(0.46, 0.1, 0.46, DARK, airX, 1.45, airZ);
  batch.add(painted(new THREE.TorusGeometry(0.15, 0.025, 6, 14), DARK), PAINT, {
    position: [airX - side * 0.22, 0.75, airZ],
    rotation: [0, faceYaw, 0],
  });
  batch.add(labelPlane(0.34, 0.17, "AIR"), labels, {
    position: [airX - side * 0.205, 1.2, airZ],
    rotation: [0, faceYaw, 0],
  });

  // the price pylon at the curb, its sign on both faces toward the traffic
  const pylonX = outX(s, SIDEWALK - 1);
  const pylonZ = z1 - 1.5;
  box(0.7, 0.5, 0.7, "#a7a8ad", pylonX, 0.25, pylonZ);
  box(0.36, 4.5, 0.36, WHITE, pylonX, 2.25, pylonZ);
  box(2.4, 3.6, 0.36, DARK, pylonX, 6.0, pylonZ);
  const pylon = pylonTex(s, PRICES[index] ?? PRICES[0] ?? [3.49, 3.79, 4.19]);
  const pylonMat = new THREE.MeshBasicMaterial({
    map: pylon,
    toneMapped: false,
  });
  textures.push(pylon);
  materials.push(pylonMat);
  for (const f of [-1, 1])
    batch.add(new THREE.PlaneGeometry(2.3, 3.45), pylonMat, {
      position: [pylonX, 6.0, pylonZ + f * 0.185],
      rotation: [0, f > 0 ? 0 : Math.PI, 0],
    });

  const group = batch.build();
  group.name = `gas station ${s.id}`;
  return { group, materials, textures };
}

/** The model's meshes, normalized to a dispenser's height standing on the
 * ground at the origin, instanced for every dispenser face at station `s`
 * (two back-to-back faces per dispenser, two dispensers per island). */
function dispensers(
  model: THREE.Object3D,
  s: GasStation,
): THREE.InstancedMesh[] {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const k = PUMP_HEIGHT / Math.max(1e-3, size.y);
  const depth = size.z * k * PUMP_DEPTH;
  const norm = new THREE.Matrix4()
    .makeScale(k * PUMP_WIDTH, k, k * PUMP_DEPTH)
    .multiply(
      new THREE.Matrix4().makeTranslation(
        -(box.min.x + box.max.x) / 2,
        -box.min.y,
        -(box.min.z + box.max.z) / 2,
      ),
    );
  const lotX = outX(s, SIDEWALK + APRON / 2);
  // each dispenser is two units back to back, one facing each lane
  const spots: THREE.Matrix4[] = [];
  for (const island of islandsOf(s)) {
    const zs = island.map((p) => p[1]);
    const iz = (Math.min(...zs) + Math.max(...zs)) / 2;
    for (const dz of [-1.2, 1.2])
      for (const face of [-1, 1]) {
        // the model's face looks down -z: turn it to its lane
        const m = new THREE.Matrix4().makeRotationY((-face * Math.PI) / 2);
        m.setPosition(lotX + (face * depth) / 2, ISLAND_TOP, iz + dz);
        spots.push(m.multiply(norm));
      }
  }
  const parts = partsOf(model, null, spots.length);
  for (const part of parts) {
    part.frustumCulled = true;
    part.castShadow = true;
    part.name = "gas dispenser";
    spots.forEach((m, i) => part.setMatrixAt(i, m));
    part.count = spots.length;
    part.instanceMatrix.needsUpdate = true;
    part.computeBoundingSphere();
  }
  return parts;
}

/** Instances the dispenser model into each station's group once it loads. */
function Dispensers({
  groups,
  neon,
}: {
  groups: readonly THREE.Group[];
  neon: number;
}) {
  const gltf = useGLTF(PUMP_URL);
  const meshes = useMemo(
    () => GAS_STATIONS.map((s) => dispensers(gltf.scene, s)),
    [gltf],
  );
  // the dispensers' own painted skin glows a little at night
  useEffect(() => {
    for (const parts of meshes)
      for (const p of parts) {
        const m: unknown = p.material;
        if (!(m instanceof THREE.MeshStandardMaterial)) continue;
        m.emissive.set("#ffffff");
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0.35 * neon;
      }
  }, [meshes, neon]);
  useEffect(() => {
    meshes.forEach((parts, i) => groups[i]?.add(...parts));
    return () => {
      meshes.forEach((parts, i) => {
        for (const p of parts) groups[i]?.remove(p);
        disposeInstanced(parts, true);
      });
    };
  }, [meshes, groups]);
  return null;
}

/**
 * The city's gas stations, each drawn only within DRAW_DISTANCE of the player.
 * Night lifts the paint's glow and lights the forecourt pool; the fuel prompt
 * itself is FuelStop.tsx.
 */
export function GasStations({ player }: { player: Player }) {
  const built = useMemo(() => {
    const poolMap = poolTex();
    const pool = new THREE.MeshBasicMaterial({
      map: poolMap,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      opacity: 0,
    });
    const shared = {
      interior: interiorTex(),
      labels: labelTex(),
      pool,
      poolMap,
    };
    return {
      shared,
      stations: GAS_STATIONS.map((s, i) => ({ s, ...build(s, i, shared) })),
    };
  }, []);
  // night lifts the paint and lights the forecourt
  const { neon } = useDaylight();
  useEffect(() => {
    PAINT.emissiveIntensity = 0.6 * neon;
    built.shared.pool.opacity = 0.4 * neon;
    built.shared.pool.visible = neon > 0.02;
  }, [neon, built]);
  const groups = useMemo(() => built.stations.map((b) => b.group), [built]);
  useEffect(
    () => () => {
      built.shared.interior.dispose();
      built.shared.labels.dispose();
      built.shared.pool.dispose();
      built.shared.poolMap.dispose();
      for (const b of built.stations) {
        for (const t of b.textures) t.dispose();
        for (const m of b.materials) m.dispose();
        b.group.traverse((o) => {
          if (isMesh(o)) o.geometry.dispose();
        });
      }
    },
    [built],
  );
  const shown = useRef<boolean[]>([]);
  useFrame(() => {
    built.stations.forEach((b, i) => {
      const near =
        Math.hypot(
          player.pos.x - outX(b.s, 10),
          player.pos.z - (b.s.z0 + b.s.z1) / 2,
        ) < DRAW_DISTANCE;
      if (shown.current[i] !== near) {
        shown.current[i] = near;
        b.group.visible = near;
      }
    });
  });
  return (
    <>
      {built.stations.map((b) => (
        <primitive key={b.s.id} object={b.group} />
      ))}
      <Dispensers groups={groups} neon={neon} />
    </>
  );
}

useGLTF.preload(PUMP_URL);
