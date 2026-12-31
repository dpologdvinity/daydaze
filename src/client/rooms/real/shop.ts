// Shared building blocks for the four real shop interiors (Petal & Stem,
// Dog-Ear Books, Vinyl Vault, Rewind Video): hand-lettered signs and cards
// drawn once to canvases, atlas quads for covers and genre dividers, an
// instanced row of book or record spines with random color, height, width and
// lean, and the practical light fixtures (track rails, fluorescent tubes).
// Everything static goes through the food rooms' `Kit`, so a shop merges to a
// handful of draw calls. Copy is handwritten; nothing here names a real brand.
// Positions are room-space meters (y up, +z south); yaws are radians about +y,
// where a piece with yaw 0 faces +z and yaw PI / 2 faces +x.

import * as THREE from "three";
import { canvasTex, hdr } from "../shared/materials.ts";
import {
  BOX,
  DOWN,
  HAND,
  Kit,
  PRINT,
  seeded,
  sign,
} from "../shops/food/real/kit.ts";

/** A point or size in meters: [x, y, z]. */
export type V3 = readonly [number, number, number];

/** A `w` by `h` meter plane (facing +z) whose UVs show cell `i` of a `cols` by
 * `rows` atlas. Cell 0 is the top-left; cells run left to right, then down
 * (an index past the last row wraps to the first). */
export function cellQuad(
  cols: number,
  rows: number,
  i: number,
  w: number,
  h: number,
): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute("uv");
  const col = i % cols;
  const row = Math.floor(i / cols) % rows;
  for (let k = 0; k < uv.count; k++)
    uv.setXY(k, (col + uv.getX(k)) / cols, 1 - (row + 1 - uv.getY(k)) / rows);
  return g;
}

/** What one atlas cell draws: its index and the pixel box it owns. */
export type CellDraw = (
  ctx: CanvasRenderingContext2D,
  i: number,
  x: number,
  y: number,
  w: number,
  h: number,
) => void;

/** An atlas of `cols * rows` hand-drawn cells (each `cw` by `ch` pixels, drawn
 * by `draw` and clipped to its cell) as a sign material cached by `key`. `glow`
 * above 0 makes it lit. */
export function atlas(
  key: string,
  cols: number,
  rows: number,
  cw: number,
  ch: number,
  draw: CellDraw,
  glow = 0,
) {
  return sign(
    key,
    cols * cw,
    rows * ch,
    (ctx) => {
      for (let i = 0; i < cols * rows; i++) {
        const x = (i % cols) * cw;
        const y = Math.floor(i / cols) * ch;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cw, ch);
        ctx.clip();
        draw(ctx, i, x, y, cw, ch);
        ctx.restore();
      }
    },
    glow,
  );
}

/** Fits `text` on one line no wider than `maxW`, in `font` at `px` or smaller
 * (in 2 px steps, never below 8 px, so a very long line can still overflow).
 * Leaves `ctx.font` set to the result and returns the size in pixels. */
export function fit(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  px: number,
  maxW: number,
  weight = "",
) {
  let size = px;
  ctx.font = `${weight} ${size}px ${font}`;
  while (size > 8 && ctx.measureText(text).width > maxW) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${font}`;
  }
  return size;
}

/** Slate chalkboard with chalk lines: a price list or a day's special (a
 * `w` by `h` pixel canvas cached by `key`; the title, then `lines`). */
export function chalkboard(
  key: string,
  w: number,
  h: number,
  title: string,
  lines: readonly string[],
) {
  return sign(key, w, h, (ctx) => {
    ctx.fillStyle = "#26302c";
    ctx.fillRect(0, 0, w, h);
    // chalk dust smeared across the slate
    const rnd = seeded(w * 31 + h);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(230,230,220,${0.015 + rnd() * 0.03})`;
      ctx.fillRect(rnd() * w, rnd() * h, 40 + rnd() * 120, 10 + rnd() * 30);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#f2efe4";
    fit(ctx, title, HAND, h * 0.16, w * 0.86, "bold");
    ctx.fillText(title, w / 2, h * 0.17);
    ctx.fillStyle = "rgba(242,239,228,0.85)";
    ctx.fillRect(w * 0.14, h * 0.21, w * 0.72, 2);
    ctx.textAlign = "left";
    const step = (h * 0.74) / Math.max(lines.length, 1);
    lines.forEach((line, i) => {
      ctx.fillStyle = i % 3 === 1 ? "#f5d9a0" : "#eceadf";
      fit(ctx, line, HAND, step * 0.62, w * 0.84);
      ctx.fillText(line, w * 0.08, h * 0.3 + step * (i + 0.55));
    });
  });
}

/** A printed or marker-lettered paper sign: a flyer, a house rule, a card
 * (a `w` by `h` pixel canvas cached by `key`; the first of `lines` is bold and
 * larger; `border` rules a frame in `ink`). */
export function paperSign(
  key: string,
  w: number,
  h: number,
  bg: string,
  ink: string,
  lines: readonly string[],
  { font = HAND, border = false }: { font?: string; border?: boolean } = {},
) {
  return sign(key, w, h, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (border) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = Math.max(3, w * 0.02);
      ctx.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    }
    ctx.textAlign = "center";
    ctx.fillStyle = ink;
    const step = (h * 0.8) / Math.max(lines.length, 1);
    lines.forEach((line, i) => {
      const px = i === 0 ? step * 0.78 : step * 0.6;
      fit(ctx, line, font, px, w * 0.84, i === 0 ? "bold" : "");
      ctx.fillText(line, w / 2, h * 0.1 + step * (i + 0.7));
    });
  });
}

/** The paper-and-photocopy look of a flyer or gig poster, drawn into the
 * pixel box `x, y, w, h` of an atlas: a color block, a big headline, small
 * print. `seed` varies the composition (circle, bar or triangle by `seed % 3`);
 * `palette` is [paper, ink, spot]. Meant as a `CellDraw` body. */
export function flyer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  headline: string,
  small: string,
  seed: number,
  palette: readonly [string, string, string],
) {
  const rnd = seeded(seed);
  const [paper, ink, spot] = palette;
  ctx.fillStyle = paper;
  ctx.fillRect(x, y, w, h);
  // a halftone-ish circle or a bar of color, depending on the seed
  ctx.fillStyle = spot;
  if (seed % 3 === 0) {
    ctx.beginPath();
    ctx.arc(x + w * 0.5, y + h * 0.36, w * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else if (seed % 3 === 1) {
    ctx.fillRect(x, y + h * 0.18, w, h * 0.26);
  } else {
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.5);
    ctx.lineTo(x + w * 0.5, y + h * 0.08);
    ctx.lineTo(x + w, y + h * 0.5);
    ctx.fill();
  }
  ctx.fillStyle = ink;
  for (let k = 0; k < 4; k++)
    ctx.fillRect(
      x + w * (0.1 + rnd() * 0.5),
      y + h * (0.55 + k * 0.05),
      w * (0.2 + rnd() * 0.3),
      Math.max(2, h * 0.012),
    );
  ctx.textAlign = "center";
  fit(ctx, headline, PRINT, h * 0.15, w * 0.88, "bold");
  ctx.fillText(headline, x + w / 2, y + h * 0.82);
  fit(ctx, small, PRINT, h * 0.06, w * 0.86);
  ctx.fillText(small, x + w / 2, y + h * 0.94);
}

// ---- spines -------------------------------------------------------------

/** One book or record standing in a run: base center (`x, y, z`, meters, y the
 * shelf board's top), which way its front faces (`yaw`), and its size and
 * lean. */
export type Spine = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Thickness along the run, height, depth into the shelf (meters). */
  w: number;
  h: number;
  d: number;
  /** Lean about the run's axis, radians (a book tipped against its neighbor). */
  lean: number;
  /** Index into the palette the mesh was built with. */
  color: number;
};

/** The muted colors of real cloth and paper bindings, with a few loud
 * paperbacks, so a shelf reads as many publishers and no one brand. */
export const BOOK_COLORS: readonly string[] = [
  "#5a1f25",
  "#1f3a2e",
  "#23314f",
  "#b08a3c",
  "#3c2340",
  "#d9ceb2",
  "#222120",
  "#9a4a2a",
  "#2c5a62",
  "#7d6a4a",
  "#a54d4d",
  "#6c7d5a",
  "#e2d3a0",
  "#c8602d",
  "#4a4f5c",
  "#b9a98d",
  "#7a3b52",
  "#d9a441",
];

/** A spine's grayscale detail: gilt bands and a title block, multiplied by
 * each book's color so one texture serves every binding. */
export function spineTexture(): THREE.CanvasTexture {
  const W = 32;
  const H = 128;
  return canvasTex(W, H, (ctx) => {
    ctx.fillStyle = "#e9e9e9";
    ctx.fillRect(0, 0, W, H);
    // a top and bottom band, a title label, a small publisher mark
    ctx.fillStyle = "#b8b8b8";
    ctx.fillRect(0, 6, W, 3);
    ctx.fillRect(0, H - 10, W, 3);
    ctx.fillStyle = "#f8f8f8";
    ctx.fillRect(4, 22, W - 8, 52);
    ctx.fillStyle = "#6a6a6a";
    for (let k = 0; k < 5; k++) ctx.fillRect(7, 28 + k * 9, W - 14, 3);
    ctx.fillStyle = "#cfcfcf";
    ctx.beginPath();
    ctx.arc(W / 2, 100, 5, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** Builds a unit book base-centered on y = 0 with its front on +z. Drops
 * hidden bottom and back faces (BoxGeometry groups 3 and 5) when indexed,
 * leaving non-indexed geometry intact. It expects a `BoxGeometry`: an indexed
 * geometry without those groups would come back empty. */
export function buildSpineGeometry(
  source: THREE.BufferGeometry,
): THREE.BufferGeometry {
  const g = source.clone().translate(0, 0.5, 0);
  const index = g.getIndex();
  if (!index) return g;
  // BoxGeometry draws +x, -x, +y, -y, +z, -z as groups 0 to 5; keep 0, 1, 2, 4
  const keep: number[] = [];
  for (const grp of g.groups)
    if (grp.materialIndex !== 3 && grp.materialIndex !== 5)
      for (let k = grp.start; k < grp.start + grp.count; k++)
        keep.push(index.getX(k));
  g.setIndex(keep);
  g.clearGroups();
  return g;
}

/** Unit book, base-centered on y = 0, front on +z. Only the faces a shopper
 * can see are kept: front, top and both sides (8 triangles, not 12). */
const SPINE_GEO = buildSpineGeometry(BOX);

/** One instanced mesh for every book or record in `slots`: a single draw
 * call, each its own size, color and lean. `palette` indexes `Spine.color`
 * (wrapping). `detail` is the grayscale texture the color multiplies (a new
 * `spineTexture()` unless given), `jitter` a lightness spread (0 to 1) so
 * same-colored neighbors differ, and `geometry` the unit book (a record
 * sleeve for the vinyl shop). The mesh is not tappable (raycast is a no-op). */
export function spineMesh(
  slots: readonly Spine[],
  palette: readonly string[] = BOOK_COLORS,
  roughness = 0.72,
  detail: THREE.Texture = spineTexture(),
  jitter = 0,
  geometry: THREE.BufferGeometry = SPINE_GEO,
): THREE.InstancedMesh {
  const mat = new THREE.MeshStandardMaterial({
    map: detail,
    roughness,
  });
  const mesh = new THREE.InstancedMesh(geometry, mat, slots.length);
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  slots.forEach((s, i) => {
    o.position.set(s.x, s.y, s.z);
    o.rotation.set(0, s.yaw, 0);
    // lean about the run's axis: roll about the book's own z after the yaw
    o.rotateZ(s.lean);
    o.scale.set(s.w, s.h, s.d);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    c.set(palette[s.color % palette.length] ?? "#444444");
    // a little lightness noise, so neighbors in one color are not identical
    if (jitter > 0) c.offsetHSL(0, 0, (((i * 37) % 100) / 100 - 0.5) * jitter);
    mesh.setColorAt(i, c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.raycast = () => {};
  return mesh;
}

/** Where a row of books stands: a start and end `[x, z]` on the floor plan,
 * the shelf board's top `y`, the way the books face (`yaw`), and the tallest
 * book (`maxH`, meters) the shelf may hold. */
export type Row = {
  a: readonly [number, number];
  b: readonly [number, number];
  y: number;
  yaw: number;
  maxH: number;
  /** Depth of the books (shelf depth minus a little). */
  d: number;
};

/**
 * Fills `row` with spines from `a` toward `b`: widths 1.5 to 4.8 cm (override
 * with `wMin` and `wMax`, in meters), heights grouped in runs of 3 to 11 books
 * like one genre or one series, and now and then a gap where a book was taken
 * (the book beside it leans, see the finding on this file). `minH` is the
 * shortest book. `colors` is how many palette entries to draw from. `rnd` is
 * a seeded generator, so the shop is the same on every load.
 */
export function fillRow(
  row: Row,
  rnd: () => number,
  colors = BOOK_COLORS.length,
  { minH = 0.17, wMin = 0.015, wMax = 0.048 } = {},
): Spine[] {
  const [ax, az] = row.a;
  const [bx, bz] = row.b;
  const len = Math.hypot(bx - ax, bz - az);
  const ux = (bx - ax) / len;
  const uz = (bz - az) / len;
  const out: Spine[] = [];
  let t = 0.01 + rnd() * 0.03;
  let hBase = minH + rnd() * (row.maxH - minH) * 0.7;
  let runLeft = 0;
  while (t < len - 0.03) {
    if (runLeft-- <= 0) {
      hBase = minH + rnd() * (row.maxH - minH) * 0.75;
      runLeft = 3 + Math.floor(rnd() * 9);
    }
    const w = wMin + rnd() * (wMax - wMin);
    if (t + w > len - 0.01) break;
    // a gap where a book was taken: this book is the one beside it, and it
    // leans (the space is added after it, below)
    const gap = rnd() < 0.035;
    const h = Math.min(row.maxH, Math.max(minH, hBase + (rnd() - 0.5) * 0.06));
    const lean = gap ? 0.2 + rnd() * 0.18 : 0;
    const mid = t + w / 2;
    out.push({
      x: ax + ux * mid,
      y: row.y,
      z: az + uz * mid,
      yaw: row.yaw,
      w,
      h,
      d: row.d * (0.82 + rnd() * 0.18),
      lean,
      color: Math.floor(rnd() * colors),
    });
    t += w + 0.002 + (gap ? 0.06 + rnd() * 0.08 : 0);
  }
  return out;
}

// ---- fixtures -----------------------------------------------------------

/** A thin five-sided rod, unit height along y: stems, cords and wires. */
export const STICK = new THREE.CylinderGeometry(0.5, 0.5, 1, 5);

/** A tungsten-warm lens for a track spot or a pendant, past 1.0 for bloom. */
export const SPOT_WARM = hdr("#ffcf8a", 2.2);
/** The slightly green white of a fluorescent tube, 4000 to 5000 K. */
export const TUBE = hdr("#f1f8e6", 1.5);
/** A cooler's cold light, 6000 K and up. */
export const COLD = hdr("#d8ecff", 1.7);

/** A ceiling track `len` long, centered at `[x, y, z]`, along x (or z when
 * `alongZ`) with `n` spot cans spaced along it, each hung 10 cm below the rail
 * and tipped by `lean` radians about the rail's axis (toward the wall it
 * washes). `glow` is the lens color. */
export function trackLight(
  kit: Kit,
  [x, y, z]: V3,
  len: number,
  n: number,
  { alongZ = false, lean = 0, glow = SPOT_WARM } = {},
) {
  const size: V3 = alongZ ? [0.035, 0.03, len] : [len, 0.03, 0.035];
  kit.box("matte", "#151412", [x, y - 0.015, z], size);
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0 : i / (n - 1) - 0.5;
    const px = alongZ ? x : x + f * (len - 0.3);
    const pz = alongZ ? z + f * (len - 0.3) : z;
    // the can hangs 12 cm below the rail, tilted toward the wall it washes
    const tilt: V3 = alongZ ? [0, 0, lean] : [lean, 0, 0];
    kit.cyl("matte", "#1a1917", [px, y - 0.1, pz], 0.075, 0.13, tilt);
    kit.piece("glow", DOWN, glow, [px, y - 0.168, pz], [0.06, 1, 0.06], tilt);
  }
}

// ---- shelving -----------------------------------------------------------

/** Returns a function that maps a point in a unit's own frame (x along the
 * run, y up, z out of the face) to the room: the unit stands at `cx, cz`, its
 * face turned by `yaw`. */
export function frame(cx: number, cz: number, yaw: number) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return (lx: number, ly: number, lz: number): V3 => [
    cx + lx * c + lz * s,
    ly,
    cz - lx * s + lz * c,
  ];
}

/** A bookcase or rack: where it stands and how it is built. */
export type Unit = {
  /** Center of the unit's back edge on the plan. */
  cx: number;
  cz: number;
  /** Which way the face points: 0 faces +z, PI / 2 faces +x. */
  yaw: number;
  len: number;
  depth: number;
  height: number;
  /** The top surface of each board, in meters above the floor, lowest first. */
  boards: readonly number[];
};

/**
 * Posed boards, end panels, a back and a cornice for `u`, in `wood` and
 * `back` materials. The books are drawn separately (`spineMesh`), standing on
 * `boards`. Returns the unit's local-to-room map for the caller's fittings.
 */
export function shelfUnit(
  kit: Kit,
  wood: THREE.Material,
  back: THREE.Material,
  u: Unit,
) {
  const at = frame(u.cx, u.cz, u.yaw);
  const rot: V3 = [0, u.yaw, 0];
  // the back panel and two end panels
  kit.mat(back, BOX, at(0, u.height / 2, 0.01), [u.len, u.height, 0.02], rot);
  for (const e of [-1, 1])
    kit.mat(
      wood,
      BOX,
      at((e * (u.len - 0.04)) / 2, u.height / 2, u.depth / 2),
      [0.04, u.height, u.depth],
      rot,
    );
  // boards, a recessed toe kick under the lowest, and a cornice on top
  for (const y of u.boards)
    kit.mat(
      wood,
      BOX,
      at(0, y - 0.015, u.depth / 2),
      [u.len - 0.08, 0.03, u.depth - 0.02],
      rot,
    );
  kit.mat(
    wood,
    BOX,
    at(0, 0.05, u.depth / 2 - 0.03),
    [u.len, 0.1, u.depth - 0.06],
    rot,
  );
  kit.mat(
    wood,
    BOX,
    at(0, u.height + 0.03, u.depth / 2 + 0.02),
    [u.len + 0.06, 0.06, u.depth + 0.06],
    rot,
  );
  return at;
}

/** The rows of books for every board of `u`, filled from a seeded generator:
 * each board its own run of spines, facing out of the unit, inset 4.5 cm from
 * the end panels and at most 36 cm tall (less if the next board is closer).
 * `opts` passes `minH`, `wMin` and `wMax` on to `fillRow`. */
export function unitBooks(
  u: Unit,
  rnd: () => number,
  colors = BOOK_COLORS.length,
  opts: { minH?: number; wMin?: number; wMax?: number } = {},
): Spine[] {
  const at = frame(u.cx, u.cz, u.yaw);
  const out: Spine[] = [];
  u.boards.forEach((y, i) => {
    const next = u.boards[i + 1] ?? u.height;
    const maxH = Math.min(0.36, next - y - 0.03);
    const a = at(-u.len / 2 + 0.045, y, u.depth * 0.5);
    const b = at(u.len / 2 - 0.045, y, u.depth * 0.5);
    out.push(
      ...fillRow(
        {
          a: [a[0], a[2]],
          b: [b[0], b[2]],
          y,
          yaw: u.yaw,
          maxH,
          d: u.depth - 0.08,
        },
        rnd,
        colors,
        opts,
      ),
    );
  });
  return out;
}

/** A record sleeve's grayscale detail for its broad face: a ring where the
 * disc has worn the card, a label block and a barcode corner. Multiplied by
 * each sleeve's color. */
export function sleeveTexture(): THREE.CanvasTexture {
  return canvasTex(64, 64, (ctx) => {
    ctx.fillStyle = "#ececec";
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = "#d4d4d4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(32, 32, 27, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(10, 40, 30, 14);
    ctx.fillStyle = "#8a8a8a";
    ctx.fillRect(13, 44, 22, 3);
    ctx.fillRect(13, 49, 14, 2);
    ctx.fillStyle = "#dedede";
    ctx.beginPath();
    ctx.arc(32, 22, 11, 0, Math.PI * 2);
    ctx.fill();
  });
}

/** A low-poly leaf clump, 6 by 4 segments (36 triangles). */
const LEAF = new THREE.SphereGeometry(0.5, 6, 4);

/**
 * A floor plant about `h` meters tall standing at `[x, z]`: a clay pot (in
 * `pot`), a trunk and a loose spiral of 12 broad leaves, built from under a
 * thousand triangles so a shop can stand several.
 */
export function bigPlant(
  kit: Kit,
  [x, z]: readonly [number, number],
  h: number,
  pot = "#b5694a",
) {
  const pd = h * 0.26;
  kit.cyl("matte", pot, [x, pd * 0.4, z], pd, pd * 0.8);
  kit.cyl("matte", "#2f2418", [x, pd * 0.81, z], pd * 0.85, 0.01);
  kit.piece(
    "matte",
    STICK,
    "#5a4630",
    [x, pd * 0.8 + (h - pd * 0.8) / 2, z],
    [0.04, h - pd * 0.8, 0.04],
  );
  const greens = ["#2f6a3c", "#3f7a45", "#4f8a50", "#2a5a38"];
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const a = i * 2.4;
    const r = 0.1 + t * 0.2;
    kit.piece(
      "matte",
      LEAF,
      greens[i % greens.length],
      [
        x + Math.cos(a) * r,
        pd * 0.8 + (h - pd * 0.8) * (0.35 + t * 0.65),
        z + Math.sin(a) * r,
      ],
      [0.26, 0.07, 0.17],
      [0, -a, 0.35],
    );
  }
}

/** A plain woven-fabric detail for garments and shoes: white with a faint
 * weave, multiplied by each piece's color. */
export function fabricTexture(): THREE.CanvasTexture {
  return canvasTex(32, 32, (ctx) => {
    ctx.fillStyle = "#f2f2f2";
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = "#dcdcdc";
    for (let k = 0; k < 32; k += 4) {
      ctx.fillRect(k, 0, 1, 32);
      ctx.fillRect(0, k, 32, 1);
    }
  });
}

/** Hue-sorted garment colors, whites to blacks: the order a thrift rack is
 * hung in. */
export const GARMENT_COLORS: readonly string[] = [
  "#e4dccb",
  "#d8c897",
  "#c9a24a",
  "#b86a38",
  "#9a3a34",
  "#7a3040",
  "#c08a9a",
  "#6a4a7a",
  "#3a4672",
  "#5a7f9a",
  "#4a7f7a",
  "#5f7f4f",
  "#6f6048",
  "#7a7a7a",
  "#2a2a2e",
];

/** Extrudes a silhouette drawn in (z, y) of the unit cell (z -0.5..0.5, y 0..1)
 * one unit along x (centered, x -0.5..0.5), so an instance's x scale is its
 * thickness and its z and y scales stretch the outline. Used for the thrift
 * rack's garments, hangers and trousers. */
function silhouette(
  points: readonly (readonly [number, number])[],
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) =>
    i === 0 ? shape.moveTo(z, y) : shape.lineTo(z, y),
  );
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  // shape x becomes world z, the extrusion becomes x, centered on the origin
  g.rotateY(-Math.PI / 2);
  g.translate(0.5, 0, 0);
  return g;
}

/** A garment hanging from y = 1: a neckline, shoulders, sleeve bumps and a
 * straight body. The outline is traced down the right side to the hem, across,
 * and back up the mirrored left. */
export const GARMENT_GEO = (() => {
  const half: [number, number][] = [
    [0, 0.9],
    [0.1, 0.94],
    [0.3, 0.88],
    [0.5, 0.66],
    [0.47, 0.56],
    [0.34, 0.6],
    [0.33, 0.28],
    [0.36, 0.0],
  ];
  const left = half
    .slice(1)
    .map(([z, y]) => [-z, y] as const)
    .reverse();
  // down the right side to the hem, across, then up the left to the neck
  return silhouette([...half, [-0.36, 0.0], ...left, [0, 0.9]]);
})();

/** The wire hanger over a garment: a shoulder triangle and a hook. */
export const HANGER_GEO = silhouette([
  [-0.45, 0.0],
  [-0.02, 0.8],
  [-0.02, 0.95],
  [0.02, 1.0],
  [0.04, 0.8],
  [0.45, 0.0],
  [0.42, 0.0],
  [0.0, 0.74],
  [-0.42, 0.0],
]);

/** Trousers folded over a rail: one slab, two legs hanging side by side with a
 * notch between them at the hem. Hangs from y = 1. */
export const PANTS_GEO = silhouette([
  [-0.3, 0.0],
  [-0.03, 0.0],
  [0, 0.14],
  [0.03, 0.0],
  [0.3, 0.0],
  [0.3, 1.0],
  [-0.3, 1.0],
]);
