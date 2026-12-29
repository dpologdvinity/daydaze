// Bassline's dressing as a Bushwick warehouse party, built into one Kit on top
// of the brick shell, trusses, container and bar in ../Warehouse.tsx: a black
// ceiling with a duct and a sprinkler line, spray-painted graffiti and the
// event name stenciled on the brick, a "no photos" sticker, a taped-up floor
// with oil stains and cables, a fire exit and the roll-up door's frame. The
// chain-link barrier, generator, roll-up door and work lamps are models
// (placed in ../Warehouse.tsx). Merged by ../Warehouse.tsx into one group.

import * as THREE from "three";
import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import { exitSign } from "../../real/bar.ts";

/**
 * Shell in meters: side walls at x = ±X, back wall at z = BACK, ceiling at
 * CEILING_Y (the walls are 0.3 m thick, so their inner faces are 0.15 m in).
 * ../Warehouse.tsx repeats these as WALL_X, BACK_Z and HEIGHT, so change them
 * together.
 */
export const X = 7.6;
export const BACK = -7.2;
export const CEILING_Y = 6;
/** Spray-painted brick decal material, tiled at 0.3 per meter. */
const GRAFFITI = surface("graffiti", {
  scale: 0.3,
  color: "#c8c0c0",
  roughness: 0.9,
});

/** Where the roll-up door stands, on the east wall: [x, z] in meters. Its
 * model is placed by ../Warehouse.tsx, so the frame here lines up. */
export const ROLL_UP = [X - 0.1, 5.0] as const;

/**
 * Adds the dressing to `kit`: ceiling duct and sprinkler line, floor wear,
 * gaffer tape and cables, graffiti, the stenciled event name, a no-photos
 * sticker, the fire exit and the roll-up door's steel frame.
 */
export function buildWarehouse(kit: Kit) {
  kit.piece("matte", DOWN, "#08060a", [0, CEILING_Y, -0.25], [2 * X, 1, 14]);
  kit.piece(
    "metal",
    DOWN,
    "#4a4c54",
    [0, CEILING_Y - 0.01, 3.6],
    [2 * X, 1, 0.8],
  );
  kit.piece(
    "metal",
    DOWN,
    "#8a1c14",
    [0, CEILING_Y - 0.01, -2.6],
    [2 * X, 1, 0.1],
  );

  // floor: stained concrete with oil and wear, gaffer tape lines, cables
  kit.mat(wearMaterial(), UP, [0, 0.006, 1.5], [12, 1, 8]);
  kit.mat(wearMaterial(), UP, [-5, 0.006, 1.2], [3, 1, 6]);
  kit.piece("matte", UP, "#2a2a30", [2.6, 0.004, 4.4], [1.6, 1, 1.0]);
  kit.piece("matte", UP, "#6a6c74", [-3.2, 0.006, -3.2], [0.06, 1, 2.2]);
  kit.piece("matte", UP, "#c8c060", [3.2, 0.006, -3.2], [0.06, 1, 2.2]);
  for (const [x1, z1, x2, z2] of [
    [-3, -4.6, -5.2, -2.2],
    [3, -4.6, 5.4, -1.4],
  ] as const) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x1, 0.02, z1),
      new THREE.Vector3((x1 + x2) / 2, 0.02, (z1 + z2) / 2 + 0.3),
      new THREE.Vector3(x2, 0.02, z2),
    ]);
    kit.piece(
      "matte",
      new THREE.TubeGeometry(curve, 12, 0.014, 5),
      "#101012",
      [0, 0, 0],
      [1, 1, 1],
    );
  }

  // graffiti panels and the event name stenciled on the back brick
  kit.mat(GRAFFITI, BOX, [-5.6, 2.2, BACK + 0.18], [3.2, 2.2, 0.02]);
  kit.mat(GRAFFITI, BOX, [X - 0.17, 2.0, -2.8], [0.02, 2.2, 3.6]);
  kit.mat(
    sign(
      "wh-stencil",
      256,
      64,
      (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = "#e8e0d0";
        ctx.textAlign = "center";
        ctx.font = `800 ${h * 0.7}px 'Impact', ${PRINT}`;
        ctx.fillText("BASS-LINE  4AM", w / 2, h * 0.76);
      },
      0.2,
    ),
    FACE,
    [-4.6, 3.6, BACK + 0.2],
    [2.6, 0.65, 1],
    [0, 0, -0.04],
  );
  // a "no photos" sticker, stuck near the door
  kit.mat(
    sign("wh-nophoto", 64, 64, (ctx, w, h) => {
      ctx.fillStyle = "#f4f0e8";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c82a2a";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.38, 0, Math.PI * 2);
      ctx.moveTo(w * 0.24, h * 0.24);
      ctx.lineTo(w * 0.76, h * 0.76);
      ctx.stroke();
      ctx.fillStyle = "#1a1a22";
      ctx.fillRect(w * 0.34, h * 0.4, w * 0.32, h * 0.22);
    }),
    FACE,
    [X - 0.16, 1.4, 3.2],
    [0.3, 0.3, 1],
    [0, -Math.PI / 2, 0],
  );
  exitSign(kit, [X - 0.16, 3.0, 6.3], -Math.PI / 2);
  // the roll-up door's steel frame
  kit.box("metal", "#3a3c44", [X - 0.12, 3.2, ROLL_UP[1]], [0.2, 0.2, 3.3]);
  for (const dz of [-1.6, 1.6])
    kit.box(
      "metal",
      "#3a3c44",
      [X - 0.12, 1.6, ROLL_UP[1] + dz],
      [0.2, 3.2, 0.2],
    );
}
