// The Velvet Room's bar along the north wall, built like a hotel lounge's:
// a paneled walnut counter under a dark marble top with a leather armrest and
// a brass foot rail, and a three-tier back bar of bottles in front of an
// antique mirror, lit by warm LED tape under each shelf. The counter, mirror
// and fittings go into the room's Kit; the bottles, stools and till are
// models and instanced bottles that need their own components.

import { Suspense } from "react";
import * as THREE from "three";
import { surface } from "../../city/worldTexture.ts";
import { BOX, GLASS, Kit } from "../food/real/kit.ts";
import {
  BRASS,
  candle,
  coupe,
  ledStrip,
  napkin,
  pendant,
  tumbler,
} from "../real/bar.ts";
import { Bottles } from "../shared/Bottles.tsx";
import { Prop, PropSet } from "../shared/Prop.tsx";
import { BAR_CX, BAR_LEN, BAR_Z, HEIGHT, STOOL_XS } from "./layout.ts";
import { MIRROR } from "./materials.ts";

const SHELVES = [1.4, 1.95, 2.5] as const;
const BACK_Z = -6;
const WALNUT = surface("wood_veneer", {
  scale: 1.2,
  color: "#4a2c20",
  roughness: 0.5,
});
const WALNUT_PANEL = surface("wood_veneer", {
  scale: 0.9,
  color: "#3a2218",
  roughness: 0.45,
});
// a black-veined marble top, polished where drinks slide
const TOP = surface("marble_01", {
  scale: 0.8,
  color: "#2b2624",
  roughness: 0.3,
});
const PLANE = new THREE.PlaneGeometry(1, 1);

const ROWS = SHELVES.map((y) => ({
  x0: BAR_CX - BAR_LEN / 2 + 0.1,
  x1: BAR_CX + BAR_LEN / 2 - 0.1,
  y,
  z: -5.86,
  count: 26,
}));

/** The bar's counter, back bar, mirror, fittings and what stands on them. */
export function buildBar(kit: Kit) {
  const L = BAR_LEN;
  const f = BAR_Z + 0.31; // the counter's front face

  // counter: walnut body, raised panels on the front, a black kick
  kit.mat(WALNUT, BOX, [BAR_CX, 0.5, BAR_Z], [L, 1.0, 0.62]);
  for (let x = BAR_CX - L / 2 + 0.5; x < BAR_CX + L / 2 - 0.3; x += 0.9)
    kit.mat(WALNUT_PANEL, BOX, [x, 0.5, f + 0.006], [0.74, 0.7, 0.014]);
  kit.box("matte", "#120a06", [BAR_CX, 0.05, f - 0.03], [L, 0.1, 0.1]);
  // the marble top overhangs the front, with a quilted leather armrest
  kit.mat(TOP, BOX, [BAR_CX, 1.045, BAR_Z + 0.04], [L + 0.2, 0.05, 0.8]);
  kit.cyl("matte", "#3a0f17", [BAR_CX, 1.1, f + 0.12], 0.075, L + 0.1, [
    0,
    0,
    Math.PI / 2,
  ]);
  // brass foot rail on posts
  kit.cyl("metal", BRASS, [BAR_CX, 0.2, f + 0.2], 0.05, L - 0.2, [
    0,
    0,
    Math.PI / 2,
  ]);
  for (let i = 0; i <= 4; i++) {
    const x = BAR_CX - L / 2 + 0.4 + (i * (L - 0.8)) / 4;
    kit.cyl("metal", BRASS, [x, 0.1, f + 0.2], 0.03, 0.2);
    kit.box("metal", BRASS, [x, 0.01, f + 0.2], [0.1, 0.01, 0.1]);
  }
  // the work side: a rubber mat, an ice well, a speed rail with its bottles
  kit.box(
    "matte",
    "#17120f",
    [BAR_CX - 0.4, 1.075, BAR_Z - 0.18],
    [2.6, 0.012, 0.28],
  );
  kit.box(
    "metal",
    "#aeb0b0",
    [BAR_CX + 1.7, 1.08, BAR_Z - 0.12],
    [0.5, 0.02, 0.3],
  );
  kit.box(
    "metal",
    "#8c8f90",
    [BAR_CX - 2.4, 1.15, BAR_Z - 0.26],
    [1.1, 0.025, 0.06],
  );
  for (let i = 0; i < 6; i++)
    kit.cyl(
      "gloss",
      ["#6a3a14", "#2a4a2a", "#a8a8a0", "#7a1a14", "#3a2a1a", "#8a6a20"][i] ??
        "#6a3a14",
      [BAR_CX - 2.8 + i * 0.18, 1.26, BAR_Z - 0.26],
      0.05,
      0.2,
    );

  // back bar: a low walnut cabinet with a marble top, then the mirror
  kit.mat(WALNUT, BOX, [BAR_CX, 0.5, -5.76], [L, 1.0, 0.36]);
  for (let x = BAR_CX - L / 2 + 0.5; x < BAR_CX + L / 2 - 0.3; x += 1.0)
    kit.mat(WALNUT_PANEL, BOX, [x, 0.5, -5.575], [0.84, 0.72, 0.014]);
  kit.mat(TOP, BOX, [BAR_CX, 1.025, -5.74], [L + 0.1, 0.05, 0.42]);
  // three mirror panels with brass dividers, and a walnut cornice
  for (let i = 0; i < 3; i++)
    kit.mat(
      MIRROR,
      PLANE,
      [BAR_CX + (i - 1) * (L / 3), 2.15, BACK_Z + 0.012],
      [L / 3 - 0.04, 2.1, 1],
    );
  for (let i = 0; i <= 3; i++)
    kit.box(
      "metal",
      BRASS,
      [BAR_CX - L / 2 + (i * L) / 3, 2.15, BACK_Z + 0.02],
      [0.05, 2.1, 0.03],
    );
  kit.box(
    "matte",
    "#2c1b12",
    [BAR_CX, 3.3, BACK_Z + 0.14],
    [L + 0.4, 0.3, 0.28],
  );
  kit.box(
    "metal",
    BRASS,
    [BAR_CX, 3.14, BACK_Z + 0.29],
    [L + 0.4, 0.015, 0.015],
  );
  // shelves: glass planks on walnut uprights, an LED strip under each
  for (const y of SHELVES) {
    kit.mat(GLASS, BOX, [BAR_CX, y - 0.02, -5.8], [L, 0.025, 0.3]);
    ledStrip(kit, [BAR_CX, y - 0.045, -5.67], [L - 0.1, 0.012, 0.012]);
  }
  for (let i = 0; i <= 3; i++)
    kit.box(
      "matte",
      "#2c1b12",
      [BAR_CX - L / 2 + 0.03 + (i * (L - 0.06)) / 3, 2.1, -5.8],
      [0.05, 2.2, 0.3],
    );

  // on the counter: candles, glasses, napkins, a menu card and an ice bucket
  for (const x of [-3.0, -1.4, 0.2, 1.6]) {
    candle(kit, [x, 1.07, BAR_Z + 0.0]);
    napkin(kit, [x + 0.3, 1.07, BAR_Z + 0.22], 0.3);
  }
  tumbler(kit, [-3.2, 1.07, BAR_Z + 0.2], "#9a5a1c");
  tumbler(kit, [-2.35, 1.07, BAR_Z + 0.24]);
  coupe(kit, [-0.5, 1.07, BAR_Z + 0.2], "#e8d38a");
  coupe(kit, [0.5, 1.07, BAR_Z + 0.26]);
  tumbler(kit, [1.4, 1.07, BAR_Z + 0.2], "#7a2a1a");
  kit.cyl("metal", "#b9bbb8", [-1.0, 1.15, BAR_Z - 0.1], 0.2, 0.2);
  kit.cyl("gloss", "#2a3a22", [-1.0, 1.3, BAR_Z - 0.1], 0.08, 0.26);
  // a tip jar by the till
  kit.mat(GLASS, BOX, [BAR_CX + 1.5, 1.14, BAR_Z - 0.2], [0.13, 0.13, 0.13]);
  kit.box(
    "matte",
    "#5a7a4a",
    [BAR_CX + 1.5, 1.11, BAR_Z - 0.2],
    [0.1, 0.07, 0.1],
  );

  // pendants over the stools
  for (const x of [-2.6, -0.8, 1.0])
    pendant(kit, [x, HEIGHT, BAR_Z + 0.1], 1.1, { shade: "#2a2118" });
}

/** The models on and around the bar: stools, a till and the bottles. */
export function BarModels() {
  return (
    <>
      <Bottles rows={ROWS} seed={3} />
      <Suspense fallback={null}>
        <PropSet
          model="bar_chair_round_01"
          dir="food"
          width={0.45}
          depth={0.45}
          height={1.0}
          allParts
          at={STOOL_XS.map((x) => [x, 0, -4.05, Math.PI] as const)}
        />
        <Prop
          model="CashRegister_01"
          dir="food"
          width={0.34}
          depth={0.34}
          height={0.3}
          yaw={0.2}
          position={[BAR_CX + 2.15, 1.07, BAR_Z - 0.12]}
        />
      </Suspense>
    </>
  );
}
