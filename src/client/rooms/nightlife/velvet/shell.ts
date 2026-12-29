// The Velvet Room's shell as a hotel-bar lounge: oxblood plaster over raised
// walnut paneling, a dark coffered ceiling, a scuffed oak floor with an oak
// inlay for the dancers, brass sconces, framed pictures, the street door with
// its bright transom, the restroom door and the exit sign. Everything is added
// to one Kit, so the whole shell is a handful of draw calls. The south side
// (z = +ROOM) stays open for the camera. Called by ../VelvetRoom.tsx together
// with buildBar (./Bar.tsx) and buildFurniture (./furnish.ts) into one Kit.

import { surface } from "../../../city/worldTexture.ts";
import {
  BOX,
  DOWN,
  FACE,
  HAND,
  Kit,
  PRINT,
  UP,
  sign,
  wearMaterial,
} from "../../shops/food/real/kit.ts";
import {
  BRASS,
  exitSign,
  framedPicture,
  lightPool,
  sconce,
  WALL_YAW,
  wallFrame,
  type V3,
} from "../../real/bar.ts";
import { BOOTH, DANCE, HEIGHT, ROOM } from "./layout.ts";

const frame = wallFrame(ROOM, -ROOM);
/** Wall placement helpers for the room ("N" back wall at z = -ROOM, "W"/"E"
 * side walls at x = -/+ROOM; see wallFrame in real/bar.ts); also used by
 * ./furnish.ts and ./Bar.tsx. */
export const { onWall, sized } = frame;
const YAW = WALL_YAW;

const PLASTER = surface("painted_plaster_wall", {
  scale: 0.6,
  color: "#6a2230",
  roughness: 0.85,
});
const PANEL = surface("wood_veneer", {
  scale: 1.2,
  color: "#4a2c20",
  roughness: 0.5,
});
const PANEL_FIELD = surface("wood_veneer", {
  scale: 0.9,
  color: "#3a2218",
  roughness: 0.45,
});
const CEILING = surface("painted_plaster_wall", {
  scale: 0.5,
  color: "#4a3028",
  roughness: 0.95,
});
const OAK = surface("herringbone_parquet", {
  scale: 0.5,
  color: "#7d6a55",
  roughness: 0.45,
});
const BORDER = surface("dark_wooden_planks", {
  scale: 0.6,
  color: "#4a3c30",
  roughness: 0.5,
});

/**
 * Builds the Velvet Room shell into `kit`: ceiling and beams, three walls
 * (plaster, paneling, rail, baseboard, crown), the dance inlay and floor wear,
 * light pools, sconces, framed pictures, the street door on the west wall at
 * z = -1.5, the house card and the restroom door on the north wall.
 */
export function buildShell(kit: Kit) {
  const L = ROOM * 2;
  // ceiling: dark plaster, seen only from inside; three walnut beams
  kit.mat(CEILING, DOWN, [0, HEIGHT, 0], [L, 1, L]);
  for (const z of [-3.6, 0.2, 4.0])
    kit.piece("matte", DOWN, "#2a1810", [0, HEIGHT - 0.01, z], [L, 1, 0.3]);

  for (const wall of ["N", "W", "E"] as const) {
    // plaster slab, then the paneling in front of it
    kit.mat(
      PLASTER,
      BOX,
      onWall(wall, 0, HEIGHT / 2, -0.1),
      sized(wall, L, HEIGHT, 0.2),
    );
    kit.mat(PANEL, BOX, onWall(wall, 0, 0.55, 0.02), sized(wall, L, 1.1, 0.04));
    // raised panels, a meter apart
    for (let a = -5.5; a <= 5.5; a += 1) {
      kit.mat(
        PANEL_FIELD,
        BOX,
        onWall(wall, a, 0.58, 0.048),
        sized(wall, 0.8, 0.72, 0.012),
      );
    }
    // chair rail with a brass cap, baseboard, crown
    kit.box(
      "matte",
      "#2c1b12",
      onWall(wall, 0, 1.13, 0.05),
      sized(wall, L, 0.07, 0.08),
    );
    kit.box(
      "metal",
      BRASS,
      onWall(wall, 0, 1.175, 0.05),
      sized(wall, L, 0.012, 0.085),
    );
    kit.box(
      "matte",
      "#1f130c",
      onWall(wall, 0, 0.07, 0.04),
      sized(wall, L, 0.14, 0.06),
    );
    kit.box(
      "matte",
      "#2c1b12",
      onWall(wall, 0, HEIGHT - 0.09, 0.09),
      sized(wall, L, 0.18, 0.18),
    );
    kit.box(
      "metal",
      BRASS,
      onWall(wall, 0, HEIGHT - 0.2, 0.05),
      sized(wall, L, 0.012, 0.012),
    );
  }

  // the floor: an oak herringbone inlay under the dancers in a dark border,
  // foot-traffic wear along the bar and the path to the street door
  kit.mat(BORDER, UP, [DANCE.x, 0.004, DANCE.z], [4.0, 1, 4.0]);
  kit.mat(OAK, UP, [DANCE.x, 0.006, DANCE.z], [3.5, 1, 3.5]);
  kit.mat(wearMaterial(), UP, [-0.8, 0.008, -3.6], [7.4, 1, 1.9]);
  kit.mat(wearMaterial(), UP, [-4.2, 0.008, -1.5], [3.2, 1, 1.6]);
  kit.mat(wearMaterial(), UP, [3.2, 0.008, 3.4], [4.6, 1, 3.0]);
  // a coir mat inside the street door
  kit.box("matte", "#2b2420", [-5.35, 0.008, -1.5], [0.7, 0.016, 1.5]);

  // warm pools on the boards under the fixtures
  lightPool(kit, [-1.6, -3.6], 4.6, "#ff9a45", 0.2);
  lightPool(kit, [BOOTH.x - 0.4, BOOTH.z], 3.6, "#ff8a40", 0.2);
  lightPool(kit, [DANCE.x, DANCE.z], 4.2, "#ffb065", 0.12);

  // sconces: pairs flanking the bar and down both side walls
  for (const a of [-4.6, 2.9]) sconce(kit, onWall("N", a, 1.95, 0.0), 0);
  for (const a of [-3.4, 0.4, 3.9])
    sconce(kit, onWall("W", a, 1.95, 0.0), YAW.W);
  // the east wall's mirror hangs over the booth at z = 0.7
  for (const a of [-1.3, 2.7]) sconce(kit, onWall("E", a, 1.95, 0.0), YAW.E);

  // framed pictures: a gallery over the banquette, singles elsewhere
  framedPicture(
    kit,
    frame,
    "W",
    1.3,
    2.05,
    0.7,
    0.5,
    "vel-p1",
    ["#10161f", "#2a3340"],
    "#0d1117",
  );
  framedPicture(
    kit,
    frame,
    "W",
    2.35,
    1.95,
    0.45,
    0.62,
    "vel-p2",
    ["#2a1410", "#5a2a1c"],
    "#160c08",
    true,
  );
  framedPicture(
    kit,
    frame,
    "W",
    3.4,
    2.05,
    0.7,
    0.5,
    "vel-p3",
    ["#1a1420", "#3a2a44"],
    "#0c0910",
  );
  framedPicture(
    kit,
    frame,
    "N",
    -5.1,
    1.95,
    0.5,
    0.7,
    "vel-p4",
    ["#2a1a10", "#704a24"],
    "#120a06",
    true,
  );
  framedPicture(
    kit,
    frame,
    "E",
    -2.9,
    2.0,
    0.8,
    0.55,
    "vel-p5",
    ["#0f1a1a", "#274040"],
    "#091010",
  );
  framedPicture(
    kit,
    frame,
    "E",
    3.9,
    2.0,
    0.55,
    0.75,
    "vel-p6",
    ["#201018", "#522a3a"],
    "#100810",
    true,
  );

  // the street door, west wall at z = -1.5: double leaves, brass push plates,
  // and a bright transom (the street at dusk) with the name in gilt
  const door = (
    a: number,
    y: number,
    w: number,
    h: number,
    t: number,
    o: number,
  ): [V3, V3] => [onWall("W", a, y, o), sized("W", w, h, t)];
  const [fp, fs] = door(-1.5, 1.2, 1.9, 2.4, 0.16, 0.08);
  kit.box("matte", "#26160d", fp, fs); // the frame
  for (const side of [-1, 1]) {
    const [p, s] = door(-1.5 + side * 0.46, 1.04, 0.86, 2.06, 0.05, 0.1);
    kit.mat(PANEL, BOX, p, s);
    kit.box(
      "matte",
      "#2c1a10",
      onWall("W", -1.5 + side * 0.46, 1.04, 0.128),
      sized("W", 0.6, 1.6, 0.01),
    );
    // brass push plate and kick plate
    kit.box(
      "metal",
      BRASS,
      onWall("W", -1.5 + side * 0.12, 1.1, 0.135),
      sized("W", 0.1, 0.3, 0.012),
    );
    kit.box(
      "metal",
      BRASS,
      onWall("W", -1.5 + side * 0.46, 0.15, 0.13),
      sized("W", 0.8, 0.3, 0.01),
    );
  }
  kit.mat(
    sign(
      "vel-transom",
      256,
      64,
      (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, "#b8d0ee");
        g.addColorStop(1, "#e8eef6");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        // gilt lettering, readable from inside, sized to fit the pane
        ctx.fillStyle = "#8a6a2c";
        ctx.font = `700 ${h * 0.36}px ${PRINT}`;
        ctx.textAlign = "center";
        ctx.fillText("THE VELVET ROOM", w / 2, h * 0.62);
      },
      1.0,
    ),
    FACE,
    onWall("W", -1.5, 2.55, 0.1),
    [1.7, 0.4, 1],
    [0, YAW.W, 0],
  );
  exitSign(kit, onWall("W", -1.5, 2.98, 0.1), YAW.W);
  // handwritten house card by the door
  kit.mat(
    sign("vel-cash", 128, 64, (ctx, w, h) => {
      ctx.fillStyle = "#e9e1cc";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "#2a2018";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.34}px ${HAND}`;
      ctx.fillText("cash only", w / 2, h * 0.48);
      ctx.font = `500 ${h * 0.24}px ${HAND}`;
      ctx.fillText("no tabs after 11", w / 2, h * 0.8);
    }),
    FACE,
    onWall("W", -2.55, 1.55, 0.07),
    [0.34, 0.17, 1],
    [0, YAW.W, 0],
  );

  // restroom door, north wall east of the bar
  const rest = (
    a: number,
    y: number,
    w: number,
    h: number,
    t: number,
    o: number,
  ): [V3, V3] => [onWall("N", a, y, o), sized("N", w, h, t)];
  const [rp, rs] = rest(5.0, 1.04, 0.9, 2.06, 0.05, 0.06);
  kit.mat(PANEL, BOX, rp, rs);
  kit.box("matte", "#26160d", ...rest(5.0, 1.1, 1.06, 2.2, 0.12, 0.04));
  kit.mat(
    sign("vel-restroom", 128, 64, (ctx, w, h) => {
      ctx.fillStyle = "#1c1410";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#a8843f";
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = "#d6b46a";
      ctx.textAlign = "center";
      ctx.font = `700 ${h * 0.3}px ${PRINT}`;
      ctx.fillText("RESTROOMS", w / 2, h * 0.5);
      ctx.font = `700 ${h * 0.3}px ${PRINT}`;
      ctx.fillText("→", w / 2, h * 0.86);
    }),
    FACE,
    onWall("N", 5.0, 2.3, 0.1),
    [0.5, 0.25, 1],
  );
  kit.box("metal", BRASS, onWall("N", 4.65, 1.0, 0.1), [0.03, 0.18, 0.03]);
}
