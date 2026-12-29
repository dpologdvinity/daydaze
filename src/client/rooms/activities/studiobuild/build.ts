// Loft Studios as a working recording studio, built into one Kit: the live
// room (exposed brick, fabric acoustic panels, a heavy sound-lock door with a
// red recording light, free-standing gobos, mic stands on the instruments,
// guitar amps, a rug) and, through a long double-glazed window in the back
// wall, the control room (a mixing console with faders and a meter bridge, a
// DAW screen, an outboard rack, soffit monitors; the couch is a model in
// ../Studio.tsx). The instruments' bodies and their playable parts stay in
// ../Studio.tsx, so the notes still light where the session expects them. The
// south side has no wall, so the camera can see in. Room meters; +x east, +z
// south, so the control room is behind the north wall (z less than z0).

import { BOUNDS, STATIONS } from "../../../../game/venues/outdoors/studio.ts";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  Kit,
  UP,
  PRINT,
  contactShadows,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { wallFrame } from "../../real/bar.ts";
import { placard, wallBox } from "../../real/civic.ts";
import { lightPool } from "../../real/bar.ts";
import { TUBE } from "../../real/shop.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Floor to ceiling in meters (exported for Studio.tsx). */
export const HEIGHT = 4.2;
/** Wall placement helpers for the live room: side walls at x = +/-x1, back wall at z0 (see `wallFrame`). */
const frame = wallFrame(x1, z0);
const { onWall } = frame;
/** The control-room window's sill and head heights in the north wall. */
const SILL = 1.0;
const HEAD = 2.7;

/** Exposed brick for the live room's shell, a red carpet rug and four acoustic-fabric colors. */
const BRICK = surface("brick_wall_02", { scale: 0.6, color: "#c88a78" });
const RUG = surface("carpet_red", { scale: 0.7, color: "#f0a898" });
const FABRICS = ["#a1523f", "#3f737a", "#cc9c3e", "#5d4d72"] as const;

/** The DAW on the engineer's screen: tracks, waveforms and a playhead. */
const DAW = sign(
  "studio-daw",
  192,
  108,
  (ctx, w, h) => {
    ctx.fillStyle = "#14171d";
    ctx.fillRect(0, 0, w, h);
    const tracks = ["#ff7a59", "#5ad1ff", "#9dff6a", "#ffd24a", "#c78bff"];
    tracks.forEach((c, i) => {
      const y = 10 + i * 19;
      ctx.fillStyle = "#1e232b";
      ctx.fillRect(4, y, w - 8, 16);
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let x = 8; x < w - 8; x += 2) {
        const amp =
          3 + 4 * Math.abs(Math.sin(x * 0.11 + i * 2) * Math.sin(x * 0.03 + i));
        ctx.moveTo(x, y + 8 - amp);
        ctx.lineTo(x, y + 8 + amp);
      }
      ctx.stroke();
    });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(w * 0.58, 6, 1.5, h - 12);
  },
  1.1,
);

/** A red RECORDING sign for over the door. */
const RECORDING = sign(
  "studio-recording",
  128,
  40,
  (ctx, w, h) => {
    ctx.fillStyle = "#3a0608";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#ff4a4a";
    ctx.font = `800 ${h * 0.5}px ${PRINT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("RECORDING", w / 2, h / 2 + 2);
  },
  1.4,
);

/** A boom mic stand at (x, z): a round base, a pole `h` tall, a boom arm `boom` long and a capsule at its end, the arm pointing along `yaw` (0 is south, +z; PI/2 is east). */
function micStand(
  kit: Kit,
  [x, z]: readonly [number, number],
  h: number,
  yaw: number,
  boom = 0.55,
) {
  kit.cyl("metal", "#1b1c1f", [x, 0.015, z], 0.3, 0.03);
  kit.cyl("metal", "#2a2c30", [x, h / 2, z], 0.025, h);
  const dx = Math.sin(yaw) * boom;
  const dz = Math.cos(yaw) * boom;
  kit.box(
    "metal",
    "#2a2c30",
    [x + dx / 2, h, z + dz / 2],
    [0.02, 0.02, boom],
    [0, yaw, 0],
  );
  kit.cyl("metal", "#bfc3c8", [x + dx, h - 0.1, z + dz], 0.045, 0.16);
  kit.cyl("matte", "#1b1c1f", [x + dx, h - 0.2, z + dz], 0.05, 0.05);
}

/** A free-standing acoustic gobo at (x, z), 1.3 m wide and 1.8 m tall, facing `yaw` (0 faces south): a wood frame with a fabric face, on two feet. */
function gobo(
  kit: Kit,
  [x, z]: readonly [number, number],
  yaw: number,
  fabric: string,
) {
  const r: readonly [number, number, number] = [0, yaw, 0];
  kit.box("matte", "#6a4a30", [x, 0.97, z], [1.3, 1.8, 0.07], r);
  kit.box("matte", fabric, [x, 0.97, z], [1.18, 1.68, 0.09], r);
  for (const s of [-1, 1])
    kit.box(
      "matte",
      "#6a4a30",
      [x + Math.cos(yaw) * s * 0.5, 0.04, z - Math.sin(yaw) * s * 0.5],
      [0.1, 0.08, 0.5],
      r,
    );
}

/** A combo guitar amp at (x, z), `h` tall, its front facing `yaw` (0 south; -PI/2 faces west): black tolex, a cream grille, a chrome control strip and knobs. */
function amp(
  kit: Kit,
  [x, z]: readonly [number, number],
  yaw: number,
  h = 0.6,
) {
  const r: readonly [number, number, number] = [0, yaw, 0];
  const at = (
    f: number,
    up: number,
    side = 0,
  ): readonly [number, number, number] => [
    x + Math.sin(yaw) * f + Math.cos(yaw) * side,
    up,
    z + Math.cos(yaw) * f - Math.sin(yaw) * side,
  ];
  kit.box("matte", "#17181a", at(0, h / 2), [0.7, h, 0.32], r);
  kit.box("matte", "#cdbf9a", at(0.165, h * 0.4), [0.58, h * 0.62, 0.012], r);
  kit.box("metal", "#bfc3c8", at(0.165, h * 0.89), [0.62, 0.06, 0.012], r);
  for (let i = -3; i <= 3; i++)
    kit.cyl("matte", "#181818", at(0.18, h * 0.89, i * 0.075), 0.035, 0.03, [
      Math.PI / 2,
      yaw,
      0,
    ]);
}

/** A rack-mount cabinet of outboard gear at (x, z), its front facing `yaw` (0 south): black rails with 11 units, lit meters and knobs. */
function rack(kit: Kit, [x, z]: readonly [number, number], yaw: number) {
  const r: readonly [number, number, number] = [0, yaw, 0];
  const at = (
    f: number,
    up: number,
    side = 0,
  ): readonly [number, number, number] => [
    x + Math.sin(yaw) * f + Math.cos(yaw) * side,
    up,
    z + Math.cos(yaw) * f - Math.sin(yaw) * side,
  ];
  kit.box("matte", "#1b1c1f", at(0, 0.95), [0.6, 1.9, 0.55], r);
  const units = [0.2, 0.32, 0.5, 0.62, 0.8, 0.92, 1.1, 1.22, 1.4, 1.52, 1.7];
  units.forEach((y, i) => {
    kit.box(
      "metal",
      i % 3 === 0 ? "#2a2c30" : "#9aa0a6",
      at(0.285, y),
      [0.5, 0.09, 0.02],
      r,
    );
    kit.piece(
      "glow",
      BOX,
      i % 2 ? "#5dff9a" : "#ffb347",
      at(0.3, y, -0.18),
      [0.04, 0.02, 0.01],
      r,
    );
    kit.piece("glow", BOX, "#ff5d4a", at(0.3, y, 0.2), [0.02, 0.02, 0.01], r);
  });
}

/** The live room: brick shell with the control-room window, acoustic panels, the sound-lock door (east wall, z 3.6), gobos, mic stands, amps, ceiling clouds and the rug. */
function liveRoom(kit: Kit) {
  const len = x1 - x0;
  const side = z1 - z0;
  // brick shell: two side walls and the back wall in three runs around the window
  for (const wall of ["W", "E"] as const)
    kit.mat(
      BRICK,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.15),
      frame.sized(wall, side, HEIGHT, 0.3),
    );
  kit.mat(BRICK, BOX, onWall("N", 0, SILL / 2, -0.15), [len + 0.6, SILL, 0.3]);
  kit.mat(BRICK, BOX, onWall("N", 0, (HEAD + HEIGHT) / 2, -0.15), [
    len + 0.6,
    HEIGHT - HEAD,
    0.3,
  ]);
  for (const a of [x0 + 0.5, 0, x1 - 0.5] as const) {
    kit.mat(BRICK, BOX, onWall("N", a, (SILL + HEAD) / 2, -0.15), [
      a === 0 ? 0.6 : 1.0,
      HEAD - SILL,
      0.3,
    ]);
  }
  // window frame and sill
  kit.box("matte", "#1a1618", onWall("N", 0, SILL + 0.03, 0.06), [
    len - 0.9,
    0.06,
    0.14,
  ]);
  kit.box("matte", "#1a1618", onWall("N", 0, HEAD - 0.03, 0.06), [
    len - 0.9,
    0.06,
    0.14,
  ]);
  for (const a of [-4.6, -2.3, 2.3, 4.6])
    kit.box("matte", "#1a1618", onWall("N", a, (SILL + HEAD) / 2, 0.06), [
      0.06,
      HEAD - SILL,
      0.12,
    ]);
  kit.mat(GLASS, FACE, onWall("N", 0, (SILL + HEAD) / 2, 0.02), [
    len - 1,
    HEAD - SILL - 0.1,
    1,
  ]);
  // fabric acoustic panels down both side walls, under a wood rail
  for (const wall of ["W", "E"] as const) {
    for (let i = 0; i < 8; i++) {
      const a = z0 + 1.1 + i * 1.3;
      if (wall === "E" && a > 2.4 && a < 4.9) continue; // the door
      kit.box(
        "matte",
        FABRICS[(i + (wall === "E" ? 2 : 0)) % FABRICS.length] ?? "#a1523f",
        onWall(wall, a, 1.45, 0.06),
        frame.sized(wall, 1.1, 2.1, 0.12),
      );
      kit.box(
        "matte",
        "#5a3a26",
        onWall(wall, a, 2.54, 0.07),
        frame.sized(wall, 1.16, 0.05, 0.14),
      );
    }
    wallBox(kit, frame, wall, "matte", "#3a2618", 0, 0.12, side, 0.24, 0.1);
  }
  // wood slat diffuser high on the west wall
  for (let k = 0; k < 40; k++)
    kit.box(
      "matte",
      "#8a5a34",
      onWall("W", z0 + 0.6 + k * 0.28, 3.4, 0.06),
      frame.sized("W", 0.1, 1.1 + (k % 3) * 0.08, 0.1),
    );
  // the sound-lock door in the east wall, a red RECORDING light over it
  const dz = 3.6;
  kit.box(
    "matte",
    "#1d1b1c",
    onWall("E", dz, 1.15, 0.05),
    frame.sized("E", 1.2, 2.3, 0.1),
  );
  kit.box(
    "matte",
    "#4a4d52",
    onWall("E", dz, 1.1, 0.1),
    frame.sized("E", 1.0, 2.1, 0.06),
  );
  kit.box(
    "gloss",
    "#22303a",
    onWall("E", dz, 1.55, 0.14),
    frame.sized("E", 0.3, 0.4, 0.02),
  );
  kit.box(
    "metal",
    "#cfd2d4",
    onWall("E", dz - 0.38, 1.05, 0.16),
    frame.sized("E", 0.04, 0.4, 0.05),
  );
  placard(kit, frame, "E", dz, 2.58, [0.7, 0.22], RECORDING, 0.06);
  // ceiling clouds (seen only from below) and the wear on the boards
  for (const [x, z, w, d] of [
    [-4.5, -1, 3, 2],
    [0, 3, 3.4, 2],
    [4.6, 0, 3, 2],
    [-4.5, 3.6, 2.6, 1.6],
  ] as const)
    kit.piece("matte", DOWN, "#3a3238", [x, HEIGHT - 0.5, z], [w, 1, d]);
  kit.mat(wearMaterial(), UP, [0, 0.006, 2.6], [10, 1, 5]);
  // a rug under the piano
  const [px, pz] = STATIONS.piano.at;
  kit.mat(RUG, BOX, [px, 0.01, pz + 0.4], [3.4, 0.02, 3.6]);
  // gobos between the instruments, mic stands on each
  gobo(kit, [2.3, -2.2], 0.5, FABRICS[1]);
  gobo(kit, [-2.3, -2.4], -0.5, FABRICS[0]);
  micStand(kit, [px + 1.2, pz + 0.2], 1.5, -Math.PI / 2, 0.9);
  micStand(kit, [px - 1.2, pz + 0.2], 1.5, Math.PI / 2, 0.9);
  const [dx, dz2] = STATIONS.drums.at;
  micStand(kit, [dx - 1.6, dz2 - 0.8], 1.9, Math.PI / 2, 1.0);
  micStand(kit, [dx + 1.7, dz2 - 0.8], 1.9, -Math.PI / 2, 1.0);
  micStand(kit, [-2.2, 3.2], 1.65, 0, 0.3);
  // amps against the east wall
  amp(kit, [7.5, -0.4], -Math.PI / 2);
  amp(kit, [7.5, 0.6], -Math.PI / 2, 0.75);
  contactShadows(kit, [
    [px, pz, 2.4, 3],
    [dx, dz2, 3, 2.6],
    [0, -4.4, 3, 1.2],
  ]);
}

/** The control room behind the window: console, DAW screens, monitors, rack and a rug for the couch (the couch itself is a model in Studio.tsx). */
function controlRoom(kit: Kit) {
  const back = z0 - 4.1;
  kit.piece(
    "matte",
    UP,
    "#2a232d",
    [0, 0.004, (z0 + back) / 2 - 0.15],
    [x1 - x0, 1, z0 - back - 0.3],
  );
  // walls: back and both sides, dark plaster with fabric panels
  kit.box(
    "matte",
    "#3a2f42",
    [0, HEIGHT / 2, back - 0.15],
    [x1 - x0 + 0.6, HEIGHT, 0.3],
  );
  for (const sx of [-1, 1])
    kit.box(
      "matte",
      "#3a2f42",
      [sx * (x1 + 0.15), HEIGHT / 2, (z0 + back) / 2],
      [0.3, HEIGHT, z0 - back],
    );
  for (let i = 0; i < 9; i++)
    kit.box(
      "matte",
      FABRICS[i % FABRICS.length] ?? "#a1523f",
      [x0 + 1.2 + i * 1.7, 1.9, back + 0.07],
      [1.5, 2.2, 0.12],
    );
  // soffit monitors flush in the back wall
  for (const sx of [-3.4, 3.4]) {
    kit.box("matte", "#121214", [sx, 2.4, back + 0.2], [0.9, 0.7, 0.35]);
    kit.cyl("matte", "#26282c", [sx, 2.4, back + 0.38], 0.5, 0.02, [
      Math.PI / 2,
      0,
      0,
    ]);
  }
  // the console: a long desk with a sloped, fader-covered top and a meter bridge
  const cz = z0 - 1.4;
  kit.box("matte", "#1d1a22", [0, 0.4, cz], [4.2, 0.8, 0.95]);
  kit.box("matte", "#2a2d33", [0, 0.86, cz], [4.2, 0.1, 0.95], [0.12, 0, 0]);
  for (let i = 0; i < 28; i++) {
    const x = -1.8 + i * 0.133;
    kit.box(
      "matte",
      "#3a3e46",
      [x, 0.92, cz + 0.1],
      [0.095, 0.012, 0.58],
      [0.12, 0, 0],
    );
    kit.box(
      "glow",
      i % 4 === 0 ? "#ff8a4a" : "#e9edf2",
      [x, 0.935, cz + 0.2 - ((i * 37) % 7) * 0.05],
      [0.03, 0.02, 0.07],
      [0.12, 0, 0],
    );
    kit.cyl(
      "matte",
      ["#d9503a", "#3a8fd9", "#e9e9e0"][i % 3] ?? "#e9e9e0",
      [x, 0.945, cz - 0.2],
      0.04,
      0.03,
      [0.12, 0, 0],
    );
  }
  kit.box("matte", "#17181c", [0, 1.15, cz - 0.4], [4.2, 0.22, 0.18]);
  for (let i = 0; i < 28; i++)
    kit.piece(
      "glow",
      BOX,
      i % 7 === 0 ? "#ff5d4a" : i % 3 === 0 ? "#ffd24a" : "#5dff9a",
      [-1.8 + i * 0.133, 1.15, cz - 0.3],
      [0.03, 0.1, 0.01],
    );
  // two screens on the console facing the engineer (their backs show to the
  // live room), and a big DAW screen on the back wall
  for (const sx of [-0.9, 0.9]) {
    kit.box("matte", "#0e0f12", [sx, 1.4, cz + 0.3], [1.0, 0.6, 0.04]);
    kit.mat(DAW, FACE, [sx, 1.4, cz + 0.278], [0.92, 0.52, 1], [0, Math.PI, 0]);
  }
  kit.box("matte", "#0e0f12", [0, 2.05, back + 0.1], [1.9, 1.1, 0.06]);
  kit.mat(DAW, FACE, [0, 2.05, back + 0.135], [1.8, 1.0, 1]);
  // near-field monitor speakers on stands, toed in toward the seat
  for (const sx of [-2.4, 2.4]) {
    kit.cyl("metal", "#2a2c30", [sx, 0.5, cz - 0.5], 0.05, 1.0);
    kit.box(
      "matte",
      "#17181a",
      [sx, 1.15, cz - 0.5],
      [0.32, 0.44, 0.3],
      [0, sx > 0 ? 0.5 : -0.5, 0],
    );
  }
  // outboard rack by the east wall, couch area by the back wall
  rack(kit, [x1 - 0.8, back + 1.2], -Math.PI / 2);
  kit.mat(RUG, BOX, [0, 0.012, back + 1.4], [3.4, 0.02, 1.8]);
  contactShadows(kit, [[0, cz, 4.8, 1.8]]);
  // a warm lamp pool by the couch and a cool strip over the back wall
  lightPool(kit, [-3.2, back + 1.6], 2.8, "#ffbf73", 0.3);
  kit.piece("glow", BOX, TUBE, [0, 3.58, back + 0.2], [3.4, 0.05, 0.12]);
}

/** Adds the studio's live room and control room to `kit` (the caller builds it). */
export function buildStudio(kit: Kit) {
  liveRoom(kit);
  controlRoom(kit);
}
