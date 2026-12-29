// Lechon and Kamayan Hall, Little Manila's banquet-style Filipino restaurant,
// built after the party halls of Jersey City and the Bay Area: a 3.6 m room with
// a mineral-fiber drop ceiling and fluorescent troffers under brass
// chandeliers and swaying parols, cream plaster over a wood dado, capiz
// windows, the flag, a nine-meter boodle-fight table down the middle
// (Meshy's banana-leaf feast on a bench-lined trestle, sawsawan bowls and
// bananas on top), round banquet tables with monobloc chairs by the door, the
// lechon carving station on the west wall under heat lamps, the cook-off
// kitchen with hoods on the back wall, a pasalubong shelf, a lit price board
// and the videoke corner. Throws at render if the venue is missing from
// FOOD_VENUES. NPCs and ordering live in ./kamayan/Npcs.tsx. Layout (table,
// carving station, round tables, videoke, trophy) is
// `src/game/venues/outdoors/kamayanHall.ts`. The shell (walls, floor, ceiling,
// lights, portal) is the shared `Hall` from `../shops/food/wave3/Hall.tsx`
// configured by `SHELL`; this file adds the fit-out. Frame: x east, z south;
// the kitchen and price board are on the back (north) wall at z0, the carving
// station on the west wall, the pasalubong shelf on the east.

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { windowSky } from "../../../game/city/weather/daylight.ts";
import { FOOD_VENUES } from "../../../game/food/venues.ts";
import {
  CARVING,
  CENTERPIECE,
  COOKOFF_TROPHY,
  FLOOR_BOUNDS,
  PROSCENIUM,
  ROUND_TABLES,
  SOFA,
  TABLE,
  VIDEOKE,
} from "../../../game/venues/outdoors/kamayanHall.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import { useDaylight } from "../../city/weather/daylight.ts";
import { groundMaps, surface } from "../../city/worldTexture.ts";
import { useReducedMotion } from "../../motion.ts";
import { Kitchen } from "./kamayan/Stove.tsx";
import { KamayanNpcs } from "./kamayan/Npcs.tsx";
import {
  CHALKBOARD,
  PRINTED,
  drawBoard,
  drawFlag,
  drawNotice,
} from "../shops/food/wave3/boards.ts";
import { Hall, type HallSpec } from "../shops/food/wave3/Hall.tsx";
import { ModelSet } from "../shops/food/wave3/ModelSet.tsx";
import { FoodSet } from "../shops/food/real/FoodSet.tsx";
import {
  BOX,
  CONE,
  FACE,
  HAND,
  Kit,
  bottle,
  contactShadows,
  disposeGroup,
  napkinBox,
  seeded,
  sign,
  troffer,
} from "../shops/food/real/kit.ts";
import { DISC_DOWN } from "../shops/food/wave2/fixtures.ts";
import { drawExit } from "../shops/food/wave2/signs.ts";
import { AssetBoundary, AssetSlot } from "../shared/AssetBoundary.tsx";
import { Dishes, type DishAt } from "../shared/Dishes.tsx";
import type { PickHandler } from "../shared/Floor.tsx";
import { ImagePiece } from "../shared/ImagePiece.tsx";
import { GOLD, canvasTex, hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PropSet } from "../shared/Prop.tsx";
import { TrophyPlinth } from "../shared/TrophyPlinth.tsx";
import { bunting } from "../shared/details.ts";
import type { Player } from "../../world/PlayerController.tsx";

/** The venue record for this room; `KamayanHall` throws if it is missing. */
const VENUE = FOOD_VENUES.find((v) => v.id === "lechon-kamayan-hall");
/** Hall bounds (x0, x1 and the back wall z0) in meters, and the ceiling
 * height. */
const { x0, x1, z0 } = FLOOR_BOUNDS;
const H = 3.6;
/** Festival colors cycled over the hanging parols. */
const PAROL_COLORS = [
  "#ff2f4f",
  "#ffd84f",
  "#4fe3ff",
  "#7dff6b",
  "#ff4fb3",
  "#ff8a3d",
];

/** The shared hall shell's settings for this room. */
const SHELL: HallSpec = {
  room: "kamayan-hall",
  bounds: FLOOR_BOUNDS,
  height: H,
  // a banquet hall's vinyl plank floor, scuffed pale oak
  floor: {
    id: "laminate_floor_02",
    scale: 0.5,
    color: "#b9a284",
    roughness: 0.55,
  },
  // cream plaster over a stained wood dado with a cap rail
  wall: { id: "white_stucco", scale: 0.5, color: "#efdcb4" },
  wainscot: {
    id: "wood_plank_wall",
    scale: 0.8,
    color: "#8a6644",
    height: 1.05,
  },
  base: "#3a281c",
  ceiling: { kind: "tile", color: "#e8e3d2" },
  // warm bounce off the cream walls
  fill: { sky: "#ffe2b4", ground: "#6a5238", intensity: 0.95 },
  lights: [
    // the troffers' spill and the chandeliers, about 3000 K
    { position: [0, 3.1, -1.4], color: "#ffd29a", intensity: 11, distance: 14 },
    // the heat lamps over the carving station
    { position: [-5.6, 2.2, -2], color: "#ff8f45", intensity: 4, distance: 6 },
  ],
  background: "#1a0e08",
  portal: "#ffd84f",
};

/** The up axis, for swaying the parols. */
const UPV = new THREE.Vector3(0, 1, 0);
// Scratch objects reused each frame so `useFrame` allocates nothing.
const scratch = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(),
};

// the benches' oak, the carving station's dark wood, the tile splash and
// the pasalubong shelf's light plywood (shared, never disposed)
const BENCH = surface("oak_wood_planks", {
  scale: 1,
  color: "#a07048",
  roughness: 0.75,
});
const STATION = surface("dark_wooden_planks", {
  scale: 1,
  color: "#6a4630",
  roughness: 0.7,
});
const SPLASH = surface("subway_tiles", {
  scale: 2.2,
  color: "#e4e0d4",
  roughness: 0.3,
});
const PLY = surface("wood_light_floor", {
  scale: 0.9,
  color: "#e8d4aa",
  roughness: 0.6,
});

// a banig weave, framed on the back wall below the flag; the 3 x 2 repeat is
// set on the map `groundMaps` returns, so it applies to every user of it
const WEAVE_RELIEF = groundMaps("bamboo_wall").normalMap;
WEAVE_RELIEF.repeat.set(3, 2);
const WEAVE = canvasTex(
  64,
  64,
  (ctx) => {
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#c89a5a" : "#a8763a";
        ctx.fillRect(x * 8, y * 8, 8, 8);
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(x * 8, y * 8, (x + y) % 2 ? 8 : 2, (x + y) % 2 ? 2 : 8);
      }
  },
  [3, 1.6],
);
const WOVEN = new THREE.MeshStandardMaterial({
  map: WEAVE,
  normalMap: WEAVE_RELIEF,
  roughness: 0.9,
});
/** Philippine flag blue, red, yellow, white, and a pink, for the bunting. */
const BANDERITAS = ["#0038a8", "#ce1126", "#fcd116", "#f4f1ea", "#ff7ac8"];

/** Where the capiz windows hang on the back wall. */
const WINDOW_XS = [-5.4, -2.8];

/** Capiz lattice for every window: a frame plus a 3x2 grid of thin bars. */
const LATTICE = (() => {
  const bar = (w: number, h: number, x: number, y: number) =>
    new THREE.BoxGeometry(w, h, 0.03).translate(x, y, 0);
  const parts = WINDOW_XS.flatMap((x) => [
    bar(1.6, 0.06, x, 0.7),
    bar(1.6, 0.06, x, -0.7),
    bar(0.06, 1.4, x - 0.8, 0),
    bar(0.06, 1.4, x + 0.8, 0),
    bar(1.6, 0.04, x, 0),
    bar(0.04, 1.4, x - 0.27, 0),
    bar(0.04, 1.4, x + 0.27, 0),
  ]);
  return mergeGeometries(parts, false);
})();

/** A five-pointed parol (a ten-point star outline), extruded 8 cm thick and
 * centered, to hang lit from the ceiling. */
function parolGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 ? 0.12 : 0.28;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.08,
    bevelEnabled: false,
  });
  g.translate(0, 0, -0.04);
  return g;
}

/** Ten parols swaying from the ceiling in the festival's colors, one
 * instanced mesh (still under reduced motion). */
function Parols() {
  const calm = useReducedMotion();
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(parolGeometry, []);
  useEffect(() => () => geo.dispose(), [geo]);
  const spots = useMemo(
    () =>
      [-5.2, -2.6, 0, 2.6, 5.2].flatMap((x, i) => [
        [x, 3.05, TABLE.z - 2.0, i * 2],
        [x + 1.2, 3.1, TABLE.z + 1.4, i * 2 + 1],
      ]),
    [],
  );
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const t = calm ? 0 : clock.elapsedTime;
    const { m: mat, q, p, s } = scratch;
    spots.forEach(([x, y, z, k], i) => {
      q.setFromAxisAngle(UPV, Math.sin(t * 0.6 + k) * 0.5);
      mat.compose(p.set(x, y + Math.sin(t + k) * 0.03, z), q, s.set(1, 1, 1));
      m.setMatrixAt(i, mat);
    });
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={(m) => {
        ref.current = m;
        if (!m) return;
        spots.forEach((_, i) =>
          m.setColorAt(i, hdr(PAROL_COLORS[i % PAROL_COLORS.length], 1.8)),
        );
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }}
      args={[geo, undefined, spots.length]}
      frustumCulled={false}
    >
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** One Meshy boodle table (public/models/meshy/food/boodle.glb) is 2.3 times
 * as long as it is wide: scaled to the 1.2 m table it is 2.83 m, so three of
 * them, the middle one turned round, make the whole feast (about 8.5 m of the
 * 9 m table). */
const BOODLE_LEN = 2.83;
const BOODLE_AT: readonly (readonly [number, number, number, number])[] = [
  [-BOODLE_LEN, 0, TABLE.z, 0],
  [0, 0, TABLE.z, Math.PI],
  [BOODLE_LEN, 0, TABLE.z, 0],
];

/** The sawsawan bowls (calamansi, vinegar, soy): twelve, in pairs down both
 * edges of the leaf, as [x, y, z, yaw]. */
const BOWLS: readonly (readonly [number, number, number, number])[] =
  Array.from(
    { length: 12 },
    (_, i) =>
      [
        TABLE.x0 + 0.6 + Math.floor(i / 2) * 1.45,
        0.8,
        TABLE.z + (i % 2 ? 0.44 : -0.44),
        i * 0.9,
      ] as const,
  );

/** A hand of bananas at each end of the table. */
const BANANAS: readonly (readonly [number, number, number, number])[] = [
  [TABLE.x0 + 0.25, 0.8, TABLE.z - 0.1, 0.6],
  [TABLE.x1 - 0.25, 0.8, TABLE.z + 0.12, -0.5],
];

/** The whole static fit-out: everything not animated, merged per material.
 * (`Kit.cyl` takes a diameter; sizes below are diameters.) Pickable: none,
 * the floor takes the clicks. */
function buildKit(): THREE.Group {
  const kit = new Kit();
  const rnd = seeded(41);
  const cx = (TABLE.x0 + TABLE.x1) / 2;
  const len = TABLE.x1 - TABLE.x0;

  // ceiling: troffers between the chandeliers
  for (const x of [-5.4, -2.7, 2.7, 5.4])
    for (const z of [-3.9, 0.9, 3.9])
      troffer(kit, [x, H, z], [1.2, 0.6], "#f3eed8");
  // smoke detector and a sprinkler head or two
  kit.cyl("matte", "#e8e6df", [-1.4, H - 0.02, 4.6], 0.12, 0.04);
  kit.cyl("metal", "#c9a24a", [1.4, H - 0.03, 0.6], 0.05, 0.06);

  // the benches: oak boards on trestle legs, the length of the table
  for (const side of [-1, 1]) {
    const z = TABLE.z + side * (TABLE.half + 0.45);
    kit.mat(BENCH, BOX, [cx, 0.43, z], [len + 0.3, 0.04, 0.34]);
    for (const x of [TABLE.x0 + 0.1, cx, TABLE.x1 - 0.1])
      kit.box("matte", "#4a3220", [x, 0.205, z], [0.05, 0.41, 0.3]);
    kit.box("matte", "#4a3220", [cx, 0.3, z], [len, 0.04, 0.03]);
  }
  // napkin boxes and a roll of paper towel down the leaf, a water pitcher
  // (clear, with its cups) at each end
  for (const x of [-3.4, -0.2, 3.1])
    napkinBox(kit, [x, 0.8, TABLE.z + 0.03], 0.3);
  for (const x of [TABLE.x0 + 0.9, TABLE.x1 - 0.9]) {
    kit.piece(
      "gloss",
      BOX,
      "#cfe6e8",
      [x, 0.93, TABLE.z - 0.2],
      [0.12, 0.26, 0.12],
    );
    for (let i = 0; i < 4; i++)
      kit.cyl(
        "gloss",
        "#e7eef0",
        [x + 0.2 + i * 0.07, 0.84, TABLE.z - 0.28],
        0.06,
        0.09,
      );
  }

  // round banquet tables: a floor-length ivory cloth, a runner, six place
  // settings (plate, folded napkin, glass) and a centerpiece (the chairs are
  // a separate FoodSet)
  const SPOTS: [number, number][] = ROUND_TABLES.map(([x, z]) => [x, z]);
  for (const [x, z] of SPOTS) {
    kit.cyl("matte", "#e9e2d0", [x, 0.37, z], 1.46, 0.74);
    kit.cyl("matte", "#efe8d8", [x, 0.745, z], 1.56, 0.014);
    kit.cyl("matte", "#8a1c2c", [x, 0.755, z], 0.54, 0.006);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      kit.cyl(
        "gloss",
        "#f5f2ea",
        [x + Math.cos(a) * 0.52, 0.76, z + Math.sin(a) * 0.52],
        0.24,
        0.012,
      );
      kit.piece(
        "matte",
        CONE,
        "#f1ece0",
        [x + Math.cos(a) * 0.6, 0.83, z + Math.sin(a) * 0.6],
        [0.07, 0.14, 0.07],
      );
      kit.cyl(
        "gloss",
        "#dfeaec",
        [x + Math.cos(a + 0.3) * 0.45, 0.8, z + Math.sin(a + 0.3) * 0.45],
        0.06,
        0.09,
      );
    }
    // centerpiece: a low arrangement of orchids in a brass bowl
    kit.cyl("metal", "#c9a24a", [x, 0.8, z], 0.18, 0.08);
    for (let i = 0; i < 5; i++)
      kit.sphere(
        "matte",
        i % 2 ? "#f4e8f0" : "#d88ab8",
        [
          x + (rnd() - 0.5) * 0.14,
          0.9 + rnd() * 0.06,
          z + (rnd() - 0.5) * 0.14,
        ],
        [0.1, 0.07, 0.1],
      );
    kit.cyl("matte", "#2f6a3a", [x, 0.86, z], 0.16, 0.04);
  }
  contactShadows(kit, [
    [cx, TABLE.z, len + 1.2, 3.1],
    ...SPOTS.map(([x, z]) => [x, z, 3.0, 3.0] as const),
    [-6.45, -2, 2.1, 5.8],
  ]);

  // back wall, kitchen end: tile splash and a stainless hood over each range
  kit.mat(SPLASH, BOX, [2.6, 1.3, z0 - 0.015], [4.0, 1.5, 0.03]);
  for (const sx of [1.4, 3.8]) {
    kit.box("metal", "#bfc3c7", [sx, 2.1, z0 + 0.36], [1.3, 0.34, 0.72]);
    kit.box("metal", "#aeb2b6", [sx, 2.85, z0 + 0.22], [0.5, 1.5, 0.4]);
    kit.box("glow", "#ffe2b0", [sx, 1.92, z0 + 0.4], [1.1, 0.01, 0.5]);
  }
  // the flag, framed in wood, and a banig weave panel beside it
  kit.box("matte", "#5a3d28", [-0.55, 2.3, z0 + 0.02], [1.5, 0.84, 0.04]);
  kit.mat(
    sign("kamayan-flag", 256, 128, drawFlag),
    FACE,
    [-0.55, 2.3, z0 + 0.045],
    [1.4, 0.74, 1],
  );
  kit.mat(WOVEN, BOX, [-0.55, 1.45, z0 + 0.02], [1.5, 0.4, 0.04]);
  // the lit price board above the east end of the back wall
  kit.box("matte", "#2a1a12", [5.85, 2.3, z0 + 0.02], [2.4, 1.6, 0.04]);
  kit.mat(
    sign(
      "kamayan-board",
      512,
      340,
      drawBoard(
        "KAMAYAN MENU",
        [
          { name: "Small boodle", note: "serves 4 to 6", price: "$89" },
          { name: "Large boodle", note: "serves 8 to 10", price: "$165" },
          { name: "Whole lechon", note: "25 lb, order ahead", price: "$310" },
          { name: "Lechon by the pound", price: "$16" },
          { name: "Sinigang na baboy", price: "$19" },
          { name: "Halo-halo", price: "$8" },
        ],
        "Cash or card. Videoke after 7!",
        PRINTED,
      ),
      0.6,
    ),
    FACE,
    [5.85, 2.3, z0 + 0.045],
    [2.3, 1.5, 1],
  );

  // the lechon carving station: a dark-wood cabinet under a steel top, tile
  // splash and a hood of heat lamps, chafing trays, the board and cleaver
  const sx = (CARVING.x0 + CARVING.x1) / 2;
  const sz = (CARVING.z0 + CARVING.z1) / 2;
  const sd = CARVING.z1 - CARVING.z0;
  kit.mat(STATION, BOX, [sx, 0.5, sz], [CARVING.x1 - CARVING.x0, 1, sd]);
  kit.box("metal", "#c4c8cc", [sx + 0.05, 1.025, sz], [1.2, 0.05, sd + 0.1]);
  kit.mat(SPLASH, BOX, [x0 + 0.02, 1.55, sz], [0.04, 1.0, sd]);
  kit.box("metal", "#b4b8bc", [x0 + 0.5, 2.28, sz], [0.9, 0.16, sd - 0.4]);
  for (const lz of [-4.1, -3.25, -2.4, -1.55, -0.7]) {
    kit.piece(
      "gloss",
      CONE,
      "#7a1e18",
      [x0 + 0.62, 2.12, lz],
      [0.3, 0.16, 0.3],
    );
    kit.piece(
      "glow",
      DISC_DOWN,
      hdr("#ff7a3a", 1.6),
      [x0 + 0.62, 2.04, lz],
      [0.22, 1, 0.22],
    );
  }
  // chafing trays: steel pans with the food showing under a half lid
  const TRAYS: readonly (readonly [number, string])[] = [
    [-4.05, "#c58a3a"],
    [-3.45, "#e8dcc0"],
    [-2.85, "#b8452a"],
  ];
  for (const [tz, food] of TRAYS) {
    kit.box("metal", "#cfd2d6", [sx + 0.02, 1.1, tz], [0.5, 0.08, 0.5]);
    kit.box("matte", food, [sx + 0.02, 1.145, tz], [0.44, 0.02, 0.44]);
    kit.box("metal", "#dfe2e6", [sx - 0.1, 1.18, tz], [0.26, 0.05, 0.5]);
  }
  kit.box("matte", "#8a5a34", [sx + 0.05, 1.065, -0.55], [0.5, 0.04, 0.8]);
  kit.box(
    "metal",
    "#dfe2e6",
    [sx + 0.08, 1.1, -0.8],
    [0.04, 0.02, 0.26],
    [0, 0.5, 0],
  );
  // the hand-lettered price board over the station
  kit.box("matte", "#4a3220", [x0 + 0.03, 3.0, sz], [0.05, 0.84, 2.7]);
  kit.mat(
    sign(
      "kamayan-lechon",
      512,
      160,
      drawBoard(
        "LECHON",
        [{ name: "by the pound, crackling skin", price: "$16" }],
        "Whole pigs for parties: ask Tess",
        CHALKBOARD,
      ),
    ),
    FACE,
    [x0 + 0.062, 3.0, sz],
    [2.6, 0.78, 1],
    [0, Math.PI / 2, 0],
  );

  // the pasalubong shelf on the east wall: gift boxes, jars and tins
  const PZ = -3.9;
  kit.mat(PLY, BOX, [x1 - 0.14, 1.1, PZ], [0.04, 2.2, 2.6]);
  for (const y of [0.45, 0.95, 1.45, 1.95]) {
    kit.mat(PLY, BOX, [x1 - 0.27, y, PZ], [0.28, 0.03, 2.6]);
    for (let i = 0; i < 9; i++) {
      const col = [
        "#e8c25a",
        "#7a2a5a",
        "#d8d2c0",
        "#3a7a4a",
        "#c8452a",
        "#4a6ab0",
      ][Math.floor(rnd() * 6)];
      const hgt = 0.12 + rnd() * 0.1;
      if (rnd() > 0.45)
        kit.box(
          "matte",
          col ?? "#ccc",
          [x1 - 0.27, y + 0.015 + hgt / 2, PZ - 1.15 + i * 0.28 + rnd() * 0.05],
          [0.18, hgt, 0.2],
        );
      else {
        kit.cyl(
          "gloss",
          col ?? "#ccc",
          [x1 - 0.27, y + 0.015 + hgt / 2, PZ - 1.15 + i * 0.28],
          0.13,
          hgt,
        );
        kit.cyl(
          "metal",
          "#c9a24a",
          [x1 - 0.27, y + 0.02 + hgt, PZ - 1.15 + i * 0.28],
          0.135,
          0.02,
        );
      }
    }
  }
  kit.box("matte", "#2a1a12", [x1 - 0.04, 2.55, PZ], [0.05, 0.36, 2.3]);
  kit.mat(
    sign(
      "kamayan-pasalubong",
      384,
      64,
      (ctx, w, h) => {
        ctx.fillStyle = "#26302a";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#f6c523";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = `800 ${h * 0.7}px ${HAND}`;
        ctx.fillText("PASALUBONG", w / 2, h * 0.52, w * 0.92);
      },
      0.4,
    ),
    FACE,
    [x1 - 0.068, 2.55, PZ],
    [2.2, 0.34, 1],
    [0, -Math.PI / 2, 0],
  );

  // the videoke speakers on stands, a mic in a stand between them
  for (const spx of [3.7, 6.7]) {
    kit.cyl("metal", "#1a1a1e", [spx, 0.65, 5.2], 0.035, 1.3);
    kit.box("matte", "#17171b", [spx, 1.5, 5.2], [0.36, 0.56, 0.3]);
    kit.cyl("matte", "#3a3a40", [spx, 1.62, 5.05], 0.2, 0.02, [
      Math.PI / 2,
      0,
      0,
    ]);
    kit.cyl("matte", "#3a3a40", [spx, 1.38, 5.05], 0.12, 0.02, [
      Math.PI / 2,
      0,
      0,
    ]);
  }

  // door notices and the fire extinguisher by the front corner
  kit.mat(
    sign(
      "kamayan-hours",
      256,
      160,
      drawNotice("OPEN DAILY", [
        "11 AM to 11 PM",
        "Parties: book a table",
        "Pasalubong to go",
        "No outside lechon!",
      ]),
    ),
    FACE,
    [x1 - 0.015, 1.5, 4.5],
    [0.5, 0.32, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.mat(
    sign("kamayan-exit", 96, 48, drawExit, 1.2),
    FACE,
    [x1 - 0.02, 2.75, 5.1],
    [0.36, 0.18, 1],
    [0, -Math.PI / 2, 0],
  );
  kit.cyl("gloss", "#b3261e", [x0 + 0.12, 0.7, 5.0], 0.14, 0.42);
  kit.cyl("matte", "#17171b", [x0 + 0.12, 0.96, 5.0], 0.05, 0.1);
  kit.box("matte", "#f0ede4", [x0 + 0.03, 1.2, 5.0], [0.02, 0.26, 0.2]);

  // soy and vinegar bottles for the table
  bottle(kit, [TABLE.x0 + 1.9, 0.8, TABLE.z - 0.5], "#3a2418", "#c8452a", 0.2);
  bottle(kit, [TABLE.x1 - 1.9, 0.8, TABLE.z + 0.5], "#c9a24a", "#e8e4d6", 0.2);

  // the videoke sofa: the base, back and two arms in magenta vinyl
  const fx = (SOFA.x0 + SOFA.x1) / 2;
  const fw = SOFA.x1 - SOFA.x0;
  kit.box("gloss", "#9a2450", [fx, 0.24, SOFA.z1 - 0.3], [fw, 0.48, 0.62]);
  kit.box("gloss", "#9a2450", [fx, 0.72, SOFA.z0 + 0.14], [fw, 0.72, 0.22]);
  for (const side of [-1, 1])
    kit.box(
      "gloss",
      "#8a1f46",
      [fx + side * (fw / 2 - 0.1), 0.42, SOFA.z1 - 0.3],
      [0.2, 0.62, 0.62],
    );

  const group = kit.build();
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.raycast = () => {};
  });
  return group;
}

/** The videoke: a screen on the front (south) wall facing north into the
 * hall, with its bouncing ball hopping across the lyrics (held still under
 * reduced motion). */
function Videoke(): JSX.Element {
  const calm = useReducedMotion();
  const ball = useRef<THREE.Mesh>(null);
  const tex = useMemo(
    () =>
      canvasTex(256, 160, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, 0, 160);
        g.addColorStop(0, "#1a3a8a");
        g.addColorStop(1, "#ff4fb3");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 160);
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 22px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("♪ VIDEOKE ♪", 128, 34);
        ctx.font = "700 40px serif";
        ["♪", "♫", "♪", "♩", "♫"].forEach((n, i) =>
          ctx.fillText(n, 40 + i * 44, 100 + (i % 2) * 18),
        );
      }),
    [],
  );
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame(({ clock }) => {
    if (!ball.current || calm) return;
    const t = (clock.elapsedTime * 1.4) % 5;
    ball.current.position.x = -0.6 + Math.floor(t) * 0.3 + (t % 1) * 0.3;
    ball.current.position.y = 0.05 + Math.sin((t % 1) * Math.PI) * 0.12;
  });
  return (
    <group position={[VIDEOKE[0], 1.7, VIDEOKE[1] - 0.06]} rotation-y={Math.PI}>
      <mesh position-z={-0.03}>
        <boxGeometry args={[1.7, 1.1, 0.06]} />
        <meshStandardMaterial color="#0a0a10" />
      </mesh>
      <mesh>
        <planeGeometry args={[1.56, 0.96]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <mesh ref={ball} position-z={0.02}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshBasicMaterial color={hdr("#ffe28a", 2.4)} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Capiz-shell windows on the back wall: the lattice and a pane that glows
 * with the sky outside at the city hour (re-rendered as the daylight
 * changes). */
function Windows(): JSX.Element {
  const pane = new THREE.Color().setRGB(...windowSky(useDaylight()));
  return (
    <>
      <mesh geometry={LATTICE} position={[0, 2.0, z0 + 0.04]}>
        <meshBasicMaterial color={hdr("#fff0d8", 0.9)} toneMapped={false} />
      </mesh>
      {WINDOW_XS.map((x) => (
        <mesh key={x} position={[x, 2.0, z0 + 0.012]}>
          <planeGeometry args={[1.6, 1.4]} />
          <meshBasicMaterial color={pane} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}

/** Dishes on the carving station (the roast lechon on its tray). */
const LECHON: readonly DishAt[] = [
  {
    dish: "lechon",
    x: (CARVING.x0 + CARVING.x1) / 2 + 0.05,
    y: 1.05,
    z: -1.45,
    yaw: Math.PI / 2,
  },
];

/** Meshy's finishes are metallic, which goes black without an environment
 * map in a room, so they are drawn mostly matte. */
const DECOR_METAL = 0.1;
/** Their baked colors were graded for a lit metal, so the room's warm light
 * needs a lift to bring the brass and pandan green back. */
const DECOR_SHADE = hdr("#ffffff", 1.3);

/**
 * The Meshy decor: the bamboo proscenium across the table's east head, the
 * pandan centerpiece on the leaf, and the cook-off's Golden Leaf trophy on a
 * lit plinth east of the stoves. Each is its own AssetSlot, so a model that
 * fails to load leaves the room (and the trophy's plinth, which is solid)
 * standing.
 */
function MeshyDecor(): JSX.Element {
  return (
    <>
      <AssetSlot>
        <PropSet
          model="kamayan-hall-bamboo-proscenium"
          dir={meshyDir("kamayan-hall-bamboo-proscenium")}
          width={PROSCENIUM.reach * 2}
          depth={0.5}
          height={PROSCENIUM.height}
          // the span runs along z, its front toward the table
          at={[[PROSCENIUM.x, 0, PROSCENIUM.z, -Math.PI / 2]]}
          allParts
          metalness={DECOR_METAL}
          shade={DECOR_SHADE}
        />
      </AssetSlot>
      <AssetSlot>
        <PropSet
          model="kamayan-hall-feast-centerpiece"
          dir={meshyDir("kamayan-hall-feast-centerpiece")}
          width={0.7}
          depth={0.5}
          height={0.77}
          at={[[CENTERPIECE.x, 0.8, CENTERPIECE.z, 0]]}
          allParts
          metalness={DECOR_METAL}
          shade={DECOR_SHADE}
        />
      </AssetSlot>
      <TrophyPlinth
        at={[COOKOFF_TROPHY.x, COOKOFF_TROPHY.z]}
        half={COOKOFF_TROPHY.half}
        body="#3a2418"
        band="#ffd84f"
        trim="#ff8f45"
        pool
      >
        <PropSet
          model="daydaze-cookoff-golden-leaf"
          dir={meshyDir("daydaze-cookoff-golden-leaf")}
          width={0.45}
          depth={0.4}
          height={0.55}
          at={[[0, 0, 0, 0]]}
          allParts
          metalness={DECOR_METAL}
          shade={DECOR_SHADE}
        />
      </TrophyPlinth>
    </>
  );
}

/** Everything the hall adds to the shell: the static kit, windows, parols,
 * videoke, Meshy decor, the boodle table and its bowls, round-table chairs,
 * chandeliers, a framed painting and the cutting board. */
function Fitout(): JSX.Element {
  const group = useMemo(buildKit, []);
  useEffect(() => () => disposeGroup(group), [group]);
  // six monobloc chairs 1 m from each round table's center, turned to face it
  const chairs = useMemo(
    () =>
      ROUND_TABLES.flatMap(([x, z]) =>
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2 + 0.3;
          return [
            x + Math.cos(a) * 1.0,
            0,
            z + Math.sin(a) * 1.0,
            -a - Math.PI / 2,
          ] as const;
        }),
      ),
    [],
  );
  return (
    <>
      <primitive object={group} />
      <Windows />
      <Parols />
      <Videoke />
      <MeshyDecor />
      {/* the boodle table: the Meshy feast, and the sawsawan and bananas on it */}
      <AssetBoundary>
        <Suspense fallback={null}>
          <PropSet
            model="boodle"
            dir={meshyDir("boodle")}
            width={BOODLE_LEN}
            depth={TABLE.half * 2 + 0.05}
            height={0.8}
            at={BOODLE_AT}
          />
        </Suspense>
      </AssetBoundary>
      <ModelSet
        model="wooden_bowl_01"
        width={0.14}
        depth={0.14}
        height={0.05}
        at={BOWLS}
      />
      <ModelSet
        model="bananas"
        width={0.34}
        depth={0.14}
        height={0.1}
        at={BANANAS}
      />
      <FoodSet
        model="plastic_monobloc_chair_01"
        width={0.46}
        depth={0.5}
        height={0.82}
        paint="#e9e4d4"
        at={chairs}
      />
      <FoodSet
        model="Chandelier_01"
        width={0.95}
        depth={0.95}
        height={0.9}
        at={[-3.4, 0, 3.4].map((x) => [x, H - 1.0, TABLE.z, 0] as const)}
      />
      <FoodSet
        model="WetFloorSign_01"
        width={0.3}
        depth={0.2}
        height={0.6}
        at={[[-4.1, 0, -4.7, 0.5]]}
      />
      <Dishes items={LECHON} />
      <AssetBoundary>
        <Suspense fallback={null}>
          <ImagePiece
            art="dd-boodle-night"
            at={[x1 - 0.04, 2.35, 1.0]}
            ry={-Math.PI / 2}
            maxW={1.1}
            maxH={1.5}
            frame={GOLD}
          />
        </Suspense>
      </AssetBoundary>
      <ModelSet
        model="wooden_cutting_board"
        width={0.5}
        depth={0.3}
        height={0.05}
        at={[[(CARVING.x0 + CARVING.x1) / 2 + 0.05, 1.05, -0.6, Math.PI / 2]]}
      />
    </>
  );
}

/** The bunting over the table, on its own so the shell stays plain. */
function Banderitas(): JSX.Element {
  const group = useMemo(() => {
    const kit = new Kit();
    for (const z of [-3.7, 1.9])
      bunting(
        kit.batch,
        [x0 + 0.1, 3.3, z],
        [x1 - 0.1, 3.3, z],
        36,
        BANDERITAS,
        0.35,
        0.16,
      );
    const g = kit.build();
    g.traverse((o) => {
      if (o instanceof THREE.Mesh) o.raycast = () => {};
    });
    return g;
  }, []);
  useEffect(() => () => disposeGroup(group), [group]);
  return <primitive object={group} />;
}

/**
 * Lechon and Kamayan Hall, Little Manila's sit-down Filipino restaurant:
 * a banquet hall with a drop ceiling with chandeliers and parols, a nine-meter
 * boodle table under banana leaves, round banquet tables, the carving
 * station and the cook-off kitchen, a pasalubong shelf and a videoke corner.
 * Tap Tess at the station for the next dish. `onPick` is the floor-click
 * handler; `player` is passed to the cook-off kitchen.
 */
export function KamayanHall({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}): JSX.Element {
  if (!VENUE)
    throw new Error("Lechon and Kamayan Hall is missing from the venues");
  return (
    <Hall spec={SHELL} onPick={onPick}>
      <Fitout />
      <Banderitas />
      <Kitchen player={player} />
      <NeonText
        text="KAIN NA!"
        color="#ffd84f"
        font={MARQUEE}
        width={2.4}
        k={3.2}
        flicker
        position={[-4.1, 3.2, z0 + 0.06]}
      />
      <KamayanNpcs venue={VENUE} />
    </Hall>
  );
}
