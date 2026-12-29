// Museo ng Little Manila's gallery fit-out beyond the exhibits: a black grid
// ceiling with a track-light rail and warm spots over each wall of work, the
// Philippine-blue accent wall at the back, capiz-shell pendant lamps, a
// bilingual wall label beside every exhibit at reading height, a donor wall,
// and four wall cases lit from inside. The three downloaded objects in the
// cases are placed by `../Museum.tsx` from `caseItems()`. Built once in
// `useMemo`, as one merged Kit group (see `../../shops/food/real/kit.ts`) to
// keep draw calls low. Hall coordinates: the floor runs x -8..8 (+x east) and
// z -6..6 (+z south, toward the door; the back wall is at z -6).

import * as THREE from "three";
import {
  EXHIBITS,
  FLOOR_BOUNDS,
  VITRINES,
  type ExhibitKind,
} from "../../../../game/venues/outdoors/museum.ts";
import {
  BOX,
  DOWN,
  FACE,
  GLASS,
  HAND,
  Kit,
  PRINT,
  SPHERE,
  sign,
} from "../../shops/food/real/kit.ts";
import { hdr } from "../../shared/materials.ts";

const { x0, x1, z0, z1 } = FLOOR_BOUNDS;
/** Hall width (x) and depth (z) in meters; the ceiling planes span them. */
const W = x1 - x0;
const D = z1 - z0;
/** Ceiling height in meters (4.2), under walls that run a little higher
 * (the accent wall tops out at 4.4). */
export const CEILING = 4.2;
/** The Philippine-blue accent wall. */
const BLUE = "#1c4a9a";
/** 3000 K track spots (HDR color, intensity 2.6 so the lens blooms). */
const SPOT_LENS = hdr("#ffd9a8", 2.6);
/** Warm LED strip inside each wall case. */
const CASE_LED = hdr("#ffe6c0", 1.8);
/** Near-black for rails, spot cans and label text. */
const INK = "#16161a";
/** Wall labels are centered 1.5 m above the floor. */
const LABEL_Y = 1.5;

/** Per exhibit: [Filipino name, English line, Filipino line]. The English
 * title on the label comes from the exhibit itself. */
const CAPTIONS: Record<ExhibitKind, readonly [string, string, string]> = {
  "bahay-kubo": [
    "Bahay Kubo",
    "A house of bamboo and nipa palm.",
    "Bahay na yari sa kawayan at nipa.",
  ],
  jeepney: [
    "Dyipni",
    "Built from leftover army jeeps.",
    "Gawa sa mga lumang dyip ng hukbo.",
  ],
  parol: [
    "Parol",
    "A star lantern for Christmas.",
    "Parol na bituin tuwing Pasko.",
  ],
  baybayin: [
    "Baybayin",
    "A script from before Spanish rule.",
    "Sulat bago dumating ang mga Kastila.",
  ],
  banig: [
    "Banig",
    "A mat woven from pandan leaves.",
    "Banig na hinabi mula sa dahon ng pandan.",
  ],
  islands: [
    "Pitong Libong Pulo",
    "More than seven thousand islands.",
    "Mahigit pitong libong pulo.",
  ],
  barong: [
    "Barong at Terno",
    "A sheer shirt and a butterfly-sleeve gown.",
    "Barong na manipis, terno na may manggas na paruparo.",
  ],
  "sari-sari": [
    "Tindahang Sari-sari",
    "The corner shop with a little of everything.",
    "Tindahan sa kanto, may kaunti ng lahat.",
  ],
};

/** A bilingual wall label texture: off-white card with a blue edge, the
 * English title in bold, then the Filipino name, the English line and the
 * Filipino line. */
function label(kind: ExhibitKind, title: string) {
  const [fil, en, tl] = CAPTIONS[kind];
  return sign(`museum-label-${kind}`, 512, 240, (ctx, w, h) => {
    ctx.fillStyle = "#f7f3ea";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = BLUE;
    ctx.fillRect(0, 0, 10, h);
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = `bold 38px ${PRINT}`;
    ctx.fillText(title, 32, 54);
    ctx.fillStyle = BLUE;
    ctx.font = `italic 30px ${PRINT}`;
    ctx.fillText(fil, 32, 94);
    ctx.fillStyle = "#3a3a42";
    ctx.font = `24px ${PRINT}`;
    ctx.fillText(en, 32, 146);
    ctx.fillStyle = "#6a6a74";
    ctx.font = `italic 22px ${PRINT}`;
    ctx.fillText(tl, 32, 184);
  });
}

/** The donor wall: a thank-you in both languages over a list of names. */
function donors() {
  return sign("museum-donors", 512, 330, (ctx, w, h) => {
    ctx.fillStyle = "#14234a";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#d9b45a";
    ctx.lineWidth = 4;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.textAlign = "center";
    ctx.fillStyle = "#d9b45a";
    ctx.font = `bold 40px ${PRINT}`;
    ctx.fillText("MARAMING SALAMAT", w / 2, 64);
    ctx.fillStyle = "#dfe6f6";
    ctx.font = `22px ${PRINT}`;
    ctx.fillText("With thanks to the families and", w / 2, 100);
    ctx.fillText("neighbors who gave to the museo", w / 2, 128);
    ctx.font = `26px ${HAND}`;
    ctx.fillStyle = "#ffffff";
    const left = [
      "The Santos Family",
      "Lola Corazon's Kitchen",
      "Tala Beauty Salon",
      "Kababayan Dental",
    ];
    const right = [
      "The Dimaculangan Family",
      "Manila Bay Printing",
      "Friends of the Museo",
      "Anonymous",
    ];
    left.forEach((n, i) => ctx.fillText(n, 140, 184 + i * 34));
    right.forEach((n, i) => ctx.fillText(n, 380, 184 + i * 34));
  });
}

/** A capiz shell lampshade texture: a 16 x 8 lattice of pale shell squares
 * with deterministic tone variation, lit from inside (glow 1.1). */
function capiz() {
  return sign(
    "museum-capiz",
    256,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = "#b9a98a";
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 16; x++) {
          const t = 232 + ((x * 7 + y * 13) % 5) * 4;
          ctx.fillStyle = `rgb(${t},${t - 6},${t - 24})`;
          ctx.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
        }
    },
    1.1,
  );
}

/** A track spot: a can hung under the rail at (x, y, z). `lean` is the
 * [x, z] Euler tilt in radians; a negative x tilt aims the beam south (+z),
 * a positive z tilt aims it east (+x), so spots lean into the hall. */
function spot(
  kit: Kit,
  x: number,
  y: number,
  z: number,
  lean: readonly [number, number],
) {
  const rot: readonly [number, number, number] = [lean[0], 0, lean[1]];
  kit.cyl("matte", INK, [x, y - 0.1, z], 0.09, 0.18, rot);
  kit.piece("glow", DOWN, SPOT_LENS, [x, y - 0.2, z], [0.07, 1, 0.07], rot);
  kit.box("matte", INK, [x, y - 0.01, z], [0.05, 0.06, 0.05]);
}

/** Maps a point in a case's own frame (lx along its front, lz out of the
 * wall into the hall) to hall x/z, given the case center `at` and its yaw
 * (a rotation about +y, as three.js applies it). */
function local(
  at: readonly [number, number],
  yaw: number,
  lx: number,
  lz: number,
): readonly [number, number] {
  return [
    at[0] + lx * Math.cos(yaw) + lz * Math.sin(yaw),
    at[1] - lx * Math.sin(yaw) + lz * Math.cos(yaw),
  ];
}

type Item = [x: number, y: number, z: number, yaw: number];

/** The downloaded objects shown in the four wall cases: one [x, y, z, yaw]
 * entry per copy, grouped by model so Museum.tsx can instance each. y is the
 * case shelf top (0.78 m). */
export function caseItems() {
  const out: Record<"sungka" | "plate" | "diya", Item[]> = {
    sungka: [],
    plate: [],
    diya: [],
  };
  // The shelf top: just above the 0.755 m base cap.
  const top = 0.78;
  for (const { id, at, yaw } of VITRINES) {
    const put = (list: Item[], lx: number, lz: number, turn = 0) => {
      const [x, z] = local(at, yaw, lx, lz);
      list.push([x, top, z, yaw + turn]);
    };
    if (id === "sungka") put(out.sungka, 0, 0, Math.PI / 2);
    else if (id === "plates") {
      put(out.plate, -0.25, 0);
      put(out.plate, 0.25, 0);
    } else if (id === "diya") {
      put(out.diya, -0.3, 0);
      put(out.diya, 0, 0);
      put(out.diya, 0.3, 0);
    } else {
      put(out.plate, -0.24, 0);
      put(out.diya, 0.2, 0);
    }
  }
  return out;
}

/** Builds the whole fit-out as one merged group. Call once and memoize. */
export function buildMuseumShop(): THREE.Group {
  const kit = new Kit();

  // the ceiling: black, with a lighter grid; flat so the elevated camera
  // sees straight in
  kit.piece("matte", DOWN, "#101012", [0, CEILING - 0.002, 0], [W, 1, D]);
  for (let x = x0 + 1; x < x1; x += 1.6)
    kit.piece("matte", DOWN, "#26262b", [x, CEILING - 0.006, 0], [0.06, 1, D]);
  for (let z = z0 + 1; z < z1; z += 1.6)
    kit.piece("matte", DOWN, "#26262b", [0, CEILING - 0.006, z], [W, 1, 0.06]);

  // track rails: one at z -4.3 and one at z 2.6 across the hall, and one down
  // each side (x +-6.2); spots lean into the hall to wash the exhibits
  const railY = CEILING - 0.12;
  kit.box("matte", INK, [0, railY, -4.3], [W - 1, 0.04, 0.04]);
  kit.box("matte", INK, [0, railY, 2.6], [W - 1, 0.04, 0.04]);
  for (const x of [-6.2, 6.2])
    kit.box("matte", INK, [x, railY, 0], [0.04, 0.04, D - 1]);
  for (let x = x0 + 1.4; x < x1 - 1; x += 1.7) {
    spot(kit, x, railY, -4.3, [-0.45, 0]);
    spot(kit, x, railY, 2.6, [0.45, 0]);
  }
  for (let z = z0 + 1.2; z < z1 - 1; z += 2) {
    spot(kit, -6.2, railY, z, [0, 0.5]);
    spot(kit, 6.2, railY, z, [0, -0.5]);
  }

  // the Philippine-blue accent wall on the back (north) wall, from 1.05 m
  // (above the wainscot) up to 4.4 m; a 24 mm slab flush with the wall plane
  kit.box("matte", BLUE, [0, (1.05 + 4.4) / 2, z0 + 0.012], [W, 3.35, 0.024]);

  // capiz pendants, hung on thin cords
  for (const x of [-4, 0, 4])
    for (const z of [-1.4, 2]) {
      kit.cyl("matte", INK, [x, (CEILING + 3.7) / 2, z], 0.012, CEILING - 3.7);
      kit.mat(capiz(), SPHERE, [x, 3.45, z], [0.62, 0.5, 0.62]);
    }

  // a bilingual label beside each exhibit, at reading height
  for (const e of EXHIBITS) {
    const [ex, ez] = e.at;
    // a back-wall exhibit labels the wall behind it, the rest the nearest side
    const onBack = ez < -3.5;
    const side = ex < 0 ? -1 : 1;
    const pos: readonly [number, number, number] = onBack
      ? [ex, LABEL_Y, z0 + 0.04]
      : [side < 0 ? x0 + 0.045 : x1 - 0.045, LABEL_Y, ez];
    const rotY = onBack ? 0 : side < 0 ? Math.PI / 2 : -Math.PI / 2;
    kit.mat(label(e.kind, e.title), FACE, pos, [1.1, 0.515, 1], [0, rotY, 0]);
  }

  // the donor wall, east side near the door
  kit.mat(
    donors(),
    FACE,
    [x1 - 0.04, 2.0, 4.9],
    [1.8, 1.16, 1],
    [0, -Math.PI / 2, 0],
  );

  // the wall cases: a dark base, a glass hood, a lit top and a label card
  for (const { at, yaw } of VITRINES) {
    const rot: readonly [number, number, number] = [0, yaw, 0];
    const at3 = (
      lx: number,
      y: number,
      lz: number,
    ): [number, number, number] => {
      const [x, z] = local(at, yaw, lx, lz);
      return [x, y, z];
    };
    kit.box("matte", "#3b2a20", at3(0, 0.37, 0), [1.0, 0.74, 0.6], rot);
    kit.box("matte", "#5a4636", at3(0, 0.755, 0), [1.04, 0.03, 0.64], rot);
    kit.mat(GLASS, BOX, at3(0, 1.1, 0), [0.98, 0.64, 0.58], rot);
    for (const [lx, lz] of [
      [-0.49, -0.29],
      [0.49, -0.29],
      [-0.49, 0.29],
      [0.49, 0.29],
    ] as const)
      kit.box("metal", "#b8bcc2", at3(lx, 1.1, lz), [0.02, 0.64, 0.02], rot);
    kit.box("matte", "#1a1a1e", at3(0, 1.43, 0), [1.0, 0.04, 0.6], rot);
    kit.piece("glow", DOWN, CASE_LED, at3(0, 1.405, 0), [0.8, 1, 0.4], rot);
    kit.box("matte", "#f7f3ea", at3(0, 0.55, 0.305), [0.5, 0.14, 0.01], rot);
  }
  return kit.build();
}
