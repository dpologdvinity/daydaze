// The 3D doll's face texture: makeup, brows and beard strokes drawn on a
// canvas along landmarks baked into the model. Also the iris and lash-card
// textures. Used by `HumanDoll.tsx` (`acquireFace`/`acquireIris`/
// `acquireLashes`, each with a `release`) through reference-counted caches, so
// dolls with the same look share one texture. Browser only (canvas, Image).
// Every random-looking placement here is seeded, so the same look paints the
// same face every time. Coordinates are 0..1 across the 1024 px face square
// (y down) unless a name says px.
import * as THREE from "three";
import {
  BLUSHES,
  BRONZERS,
  LASHES,
  LASH_COLORS,
  LINER_COLORS,
  HIGHLIGHTERS,
  LIPS,
  isColor,
  decodeFace,
  makeupOf,
  browTuneOf,
  type Look,
  type Makeup,
  type MeshLashId,
} from "../../../game/avatar/look.ts";
import { beardStrokes } from "../../../game/avatar/beard.ts";
import {
  BROW_DESIGNS,
  browColor,
  tunedBrow,
  browRise,
  type BrowDesign,
} from "../../../game/avatar/brows.ts";
import {
  IRIS_NATURAL_COLOR,
  tintIris,
  type IrisPattern,
} from "../../../game/avatar/irisPatterns.ts";
import { makeCanvas } from "../../canvas.ts";
import { RefCache } from "./refCache.ts";

/**
 * Paints the 3D doll's makeup. The face has a planar UV over the front of the
 * head (see art/doll/blender/build_doll.py), so everything here is drawn in
 * that square, 0..1 with y down, along landmarks Blender baked into the model:
 * lid lines, eye centers, cheeks, mouth corners and the nose tip. Lips and
 * cheeks also get masks (R lips, G cheeks) baked from the sculpt itself.
 */

/** The model's baked landmarks in face UVs (0..1, y down): the left (her left) and right lid lines, inner corner first, then the eye centers, cheeks, mouth corners and nose tip. */
export type Marks = {
  lLidUpper: [number, number][];
  lLidLower: [number, number][];
  rLidUpper: [number, number][];
  rLidLower: [number, number][];
  lEye: [number, number];
  rEye: [number, number];
  lCheek: [number, number];
  rCheek: [number, number];
  mouthL: [number, number];
  mouthR: [number, number];
  noseTip: [number, number];
};

/** A [number, number] of finite numbers. */
const isPair = (v: unknown): v is [number, number] =>
  Array.isArray(v) &&
  v.length === 2 &&
  v.every((n) => typeof n === "number" && Number.isFinite(n));
/** A polyline of at least two points. */
const isLine = (v: unknown): v is [number, number][] =>
  Array.isArray(v) && v.length > 1 && v.every(isPair);

/** The landmarks from the model's extras; null if the model is malformed. */
export function readMarks(json: unknown): Marks | null {
  if (typeof json !== "string") return null;
  let meta: unknown;
  try {
    meta = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof meta !== "object" || meta === null || !("marks" in meta))
    return null;
  const m: unknown = meta.marks;
  if (typeof m !== "object" || m === null) return null;
  const get = (k: string): unknown => (k in m ? Reflect.get(m, k) : null);
  const lines = ["lLidUpper", "lLidLower", "rLidUpper", "rLidLower"] as const;
  const points = [
    "lEye",
    "rEye",
    "lCheek",
    "rCheek",
    "mouthL",
    "mouthR",
    "noseTip",
  ] as const;
  if (!lines.every((k) => isLine(get(k)))) return null;
  if (!points.every((k) => isPair(get(k)))) return null;
  const line = (k: (typeof lines)[number]) => {
    const v = get(k);
    return isLine(v) ? v : [];
  };
  const point = (k: (typeof points)[number]): [number, number] => {
    const v = get(k);
    return isPair(v) ? v : [0, 0];
  };
  return {
    lLidUpper: line("lLidUpper"),
    lLidLower: line("lLidLower"),
    rLidUpper: line("rLidUpper"),
    rLidLower: line("rLidLower"),
    lEye: point("lEye"),
    rEye: point("rEye"),
    lCheek: point("lCheek"),
    rCheek: point("rCheek"),
    mouthL: point("mouthL"),
    mouthR: point("mouthR"),
    noseTip: point("noseTip"),
  };
}

/** Side of the face canvas in pixels. */
const SIZE = 1024;

// how much shine each finish puts on the lips
const GLOSS: Record<Makeup["gloss"], number> = {
  matte: 0,
  satin: 0.35,
  glossy: 0.8,
  glass: 1.25,
  metallic: 0.6,
  glitter: 0.5,
};

/** A lipstick's base color and its deeper liner, from the closet swatch. */
function lipInk(id: Look["lips"], skin: Look["skin"]): [string, string] {
  // Bare balm retains the person's pigmentation instead of painting pink lipstick.
  const swatch =
    id === "lips-bare-balm"
      ? `#${new THREE.Color(skin).multiplyScalar(0.68).lerp(new THREE.Color("#a84f5c"), 0.35).getHexString()}`
      : isColor(id)
        ? id
        : (LIPS.find((l) => l.id === id)?.swatch ?? "#c98f86");
  const liner = `#${new THREE.Color(swatch).multiplyScalar(0.72).getHexString()}`;
  return [swatch, liner];
}

/** "#rrggbb" as 0..255 sRGB bytes (no validation: callers pass checked colors). */
function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** An `rgba()` CSS string from 0..255 channels (floored) and an alpha. */
const rgba = ([r, g, b]: readonly number[], a = 1) =>
  `rgba(${r | 0},${g | 0},${b | 0},${a})`;
/** Linear blend of two channel arrays: `a` at `t` = 0, `b` at 1. */
const mixRgb = (a: readonly number[], b: readonly number[], t: number) =>
  a.map((v, i) => v + (b[i] - v) * t);

// The face's source images (the baked mask and skin detail, per body) are
// decoded once and shared across every avatar; a failed load is dropped so
// the next face retries it.
const images = new Map<string, Promise<HTMLImageElement>>();
/** A deterministic 0..1 stream (Lehmer LCG) so a face paints the same each time. */
export function seededRand(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Memoizes an async `load` by `key` in `cache`, forgetting a rejected load so
 * a transient failure is retried by the next caller. */
export function cachedLoad<T>(
  cache: Map<string, Promise<T>>,
  key: string,
  load: () => Promise<T>,
): Promise<T> {
  let value = cache.get(key);
  if (!value) {
    const pending = load();
    value = pending;
    cache.set(key, pending);
    // only drop our own entry: a retry may already have replaced it
    pending.catch(() => {
      if (cache.get(key) === pending) cache.delete(key);
    });
  }
  return value;
}

/** Disposes a painted face; a face that failed to paint has nothing to free. */
export function disposeFace(texture: Promise<{ dispose(): void }>): void {
  void texture.then(
    (t) => t.dispose(),
    () => undefined,
  );
}

/** Loads an image once by URL. */
function loadFaceImage(url: string) {
  return cachedLoad(
    images,
    url,
    () =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Could not load ${url}`));
        img.src = url;
      }),
  );
}

/** Per mask image and channel: that channel as white with the value in alpha.
 * Read back once (the only getImageData of a face); every tint is then a
 * GPU-side composite, not a 1 M-pixel JS loop per lip and cheek layer. */
const alphaMasks = new WeakMap<
  HTMLImageElement,
  Map<number, HTMLCanvasElement>
>();

/** `img`'s channel `ch` (0 red, 1 green) as a white canvas with that value in its alpha, cached per image. */
function alphaMask(img: HTMLImageElement, ch: 0 | 1) {
  const perImage = alphaMasks.get(img) ?? new Map<number, HTMLCanvasElement>();
  alphaMasks.set(img, perImage);
  let mask = perImage.get(ch);
  if (!mask) {
    const { canvas, ctx } = makeCanvas(SIZE, SIZE);
    ctx.drawImage(img, 0, 0, SIZE, SIZE);
    const data = ctx.getImageData(0, 0, SIZE, SIZE);
    const d = data.data;
    for (let o = 0; o < d.length; o += 4) {
      d[o + 3] = d[o + ch];
      d[o] = d[o + 1] = d[o + 2] = 255;
    }
    ctx.putImageData(data, 0, 0);
    mask = canvas;
    perImage.set(ch, mask);
  }
  return mask;
}

/** One channel of the baked mask as an alpha-only canvas, tinted. */
function channel(img: HTMLImageElement, ch: 0 | 1, color: string) {
  const { canvas, ctx } = makeCanvas(SIZE, SIZE);
  ctx.drawImage(alphaMask(img, ch), 0, 0);
  // keep the mask's alpha, replace its white with the tint
  ctx.globalCompositeOperation = "source-in";
  const [r, g, b] = hexRgb(color);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, SIZE, SIZE);
  return canvas;
}

/** Bindi ink, by BINDIS id; none is absent. */
const BINDI_INK: Record<Makeup["bindi"], string | null> = {
  none: null,
  red: "#c4161c",
  gold: "#d9a93a",
  black: "#15101a",
  plum: "#6b1f55",
};

/** A soft round (or tilted elliptical) spot: a radial gradient of `color` at
 * alpha `a` fading to nothing, centered at (x, y) with radii `rx`, `ry` (face
 * UV units) and rotated by `angle` radians. */
function blob(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: readonly number[],
  a: number,
  angle = 0,
) {
  ctx.save();
  ctx.translate(x * SIZE, y * SIZE);
  // a tilted ellipse (blush follows the cheekbone up toward the temple)
  if (angle) ctx.rotate(angle);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * SIZE);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-rx * SIZE, -rx * SIZE, rx * 2 * SIZE, rx * 2 * SIZE);
  ctx.restore();
}

/** Traces a smooth curve through `pts` (face UVs) as the current path (quadratic curves through midpoints); the caller strokes it. */
function path(ctx: CanvasRenderingContext2D, pts: readonly [number, number][]) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0] * SIZE, pts[0][1] * SIZE);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(
      pts[i][0] * SIZE,
      pts[i][1] * SIZE,
      mx * SIZE,
      my * SIZE,
    );
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0] * SIZE, last[1] * SIZE);
}

/** The lid line, inner corner first, with a wing flicked up and out by `wing` (`lift` scales its rise; negative droops). */
function winged(
  lid: readonly [number, number][],
  wing: number,
  lift = 0.75,
): [number, number][] {
  const a = lid[lid.length - 2];
  const b = lid[lid.length - 1];
  const out = Math.sign(b[0] - a[0]) || 1;
  return [...lid, [b[0] + out * wing, b[1] - wing * lift]];
}

// [lift above the lash line, width, opacity] bands per shadow style
const SHADOW_BANDS: Record<Makeup["shadowStyle"], [number, number, number][]> =
  {
    none: [],
    wash: [
      [0.012, 0.03, 0.3],
      [0.006, 0.016, 0.42],
    ],
    "cut-crease": [
      [0.022, 0.008, 0.85],
      [0.008, 0.018, 0.55],
    ],
    smoky: [
      [0.014, 0.038, 0.6],
      [0.006, 0.022, 0.85],
      [0.002, 0.012, 0.9],
    ],
    halo: [
      [0.012, 0.03, 0.35],
      [0.008, 0.012, 0.0],
    ],
  };

/** A monolid has no crease to cut: the crease styles become a plain wash. */
const creaseless = (style: Makeup["shadowStyle"]): Makeup["shadowStyle"] =>
  style === "cut-crease" ? "wash" : style;

/** A soft-edged, slightly lumpy patch: a few overlapping ellipses, jittered
 * by `rand`, filled flat with a blurred edge (a stain, not a gradient). */
function patch(
  ctx: CanvasRenderingContext2D,
  [x, y]: readonly [number, number],
  rx: number,
  ry: number,
  color: readonly number[],
  alpha: number,
  rand: () => number,
  lumps = 3,
) {
  ctx.save();
  ctx.filter = "blur(1.5px)";
  ctx.fillStyle = rgba(color, alpha);
  for (let i = 0; i < lumps; i++) {
    const cx = x + (rand() - 0.5) * rx * 0.9;
    const cy = y + (rand() - 0.5) * ry * 0.9;
    ctx.beginPath();
    ctx.ellipse(
      cx * SIZE,
      cy * SIZE,
      rx * SIZE * (0.55 + rand() * 0.45),
      ry * SIZE * (0.55 + rand() * 0.45),
      rand() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.restore();
}

/** Under-eye circles or bags, dimples and smile lines: the shadows a real
 * face carries, multiplied into the skin so they read on every tone. */
function paintSkinDetails(
  ctx: CanvasRenderingContext2D,
  marks: Marks,
  skin: readonly number[],
  makeup: Makeup,
) {
  const { lEye, rEye, mouthL, mouthR, noseTip } = marks;
  // the shadow ink: the skin pulled toward a cool violet-brown
  const shade = mixRgb(skin, [90, 55, 80], 0.6);
  const lit = mixRgb(skin, [255, 240, 232], 0.4);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  if (makeup.underEye !== "none") {
    const deepish = makeup.underEye === "deep";
    const bags = makeup.underEye === "bags";
    for (const e of [lEye, rEye]) {
      // circles: a shade in the hollow under the eye, heavier when deep
      blob(
        ctx,
        e[0],
        e[1] + 0.045,
        0.065,
        0.03,
        shade,
        bags ? 0.35 : deepish ? 0.85 : 0.55,
      );
      if (bags) {
        // the crease under the pouch
        ctx.save();
        // soft and short: a drawn arc under the eye reads as a line
        ctx.filter = "blur(7px)";
        ctx.strokeStyle = rgba(shade, 0.4);
        ctx.lineWidth = 0.009 * SIZE;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.ellipse(
          e[0] * SIZE,
          (e[1] + 0.03) * SIZE,
          0.046 * SIZE,
          0.026 * SIZE,
          0,
          0.25 * Math.PI,
          0.75 * Math.PI,
        );
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  if (makeup.dimples === "cheeks" || makeup.dimples === "both") {
    for (const m of [mouthL, mouthR]) {
      const out = m[0] > 0.5 ? 1 : -1;
      blob(ctx, m[0] + out * 0.038, m[1] - 0.004, 0.011, 0.014, shade, 0.6);
    }
  }
  if (makeup.dimples === "chin" || makeup.dimples === "both")
    blob(ctx, 0.5, mouthL[1] + 0.088, 0.009, 0.011, shade, 0.45);
  if (makeup.smileLines !== "none") {
    // the fold from each nose wing down around the mouth's corner
    const defined = makeup.smileLines === "defined";
    ctx.save();
    ctx.filter = `blur(${defined ? 3.5 : 5}px)`;
    ctx.strokeStyle = rgba(shade, defined ? 0.38 : 0.22);
    ctx.lineWidth = (defined ? 0.0065 : 0.0075) * SIZE;
    ctx.lineCap = "round";
    for (const m of [mouthL, mouthR]) {
      const out = m[0] > 0.5 ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo((noseTip[0] + out * 0.03) * SIZE, (noseTip[1] + 0.005) * SIZE);
      ctx.quadraticCurveTo(
        (m[0] + out * 0.045) * SIZE,
        (m[1] - 0.045) * SIZE,
        (m[0] + out * 0.02) * SIZE,
        (m[1] + 0.025) * SIZE,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  if (makeup.blemishes !== "none") {
    // reddened spots, the same scatter for the same face; bigger ones have
    // a paler head
    const red = mixRgb(skin, [205, 70, 70], 0.6);
    const head = mixRgb(skin, [250, 215, 200], 0.5);
    let b = 1717;
    const rand = () => {
      b = (b * 16807) % 2147483647;
      return b / 2147483647;
    };
    const count = { few: 4, some: 9, breakout: 18 }[makeup.blemishes];
    const zones: [number, number, number, number][] = [
      [0.5, 0.25, 0.14, 0.05],
      [0.5, mouthL[1] + 0.085, 0.05, 0.03],
      [lEye[0] + 0.02, lEye[1] + 0.14, 0.06, 0.04],
      [rEye[0] - 0.02, rEye[1] + 0.14, 0.06, 0.04],
    ];
    for (let i = 0; i < count; i++) {
      const [zx, zy, zw, zh] = zones[i % zones.length];
      const x = zx + (rand() * 2 - 1) * zw;
      const y = zy + (rand() * 2 - 1) * zh;
      const r = 0.0035 + rand() * 0.0035;
      blob(ctx, x, y, r * 1.6, r * 1.6, red, 0.5);
      if (r > 0.005) blob(ctx, x, y, r * 0.5, r * 0.5, head, 0.6);
    }
  }
  ctx.restore();
  // the lit ridge of an eye bag sits above the crease, over the skin
  if (makeup.underEye === "bags")
    for (const e of [lEye, rEye])
      blob(ctx, e[0], e[1] + 0.022, 0.04, 0.012, lit, 0.35);
  // a dimple catches light on its lower lip
  if (makeup.dimples === "cheeks" || makeup.dimples === "both")
    for (const m of [mouthL, mouthR]) {
      const out = m[0] > 0.5 ? 1 : -1;
      blob(ctx, m[0] + out * 0.038, m[1] + 0.012, 0.009, 0.006, lit, 0.3);
    }
}

/** A healed scar: a thin pale line with a faint shadow along one side,
 * painted after the brows so a brow scar interrupts the hair. */
function paintScar(
  ctx: CanvasRenderingContext2D,
  marks: Marks,
  skin: readonly number[],
  makeup: Makeup,
  brow: BrowDesign,
) {
  const { mouthL } = marks;
  if (makeup.scar === "none") return;
  {
    // healed scar tissue: no hair, no pigment marks, lighter than the skin
    // around it and pinkish on fair skin (where plain cream would vanish);
    // the darker edge is the small step where the skin dips
    const deep = Math.max(0, Math.min(1, (200 - skin[0]) / 110));
    const pale = mixRgb(
      mixRgb(skin, [255, 236, 226], 0.55),
      [238, 168, 160],
      0.3 * (1 - deep),
    );
    const edge = skin.map((v) => v * 0.72);
    const [bx, by] = browPoint(marks.lLidUpper, brow, 0.62);
    const lines: Record<
      Exclude<Makeup["scar"], "none">,
      [number, number, number, number]
    > = {
      // through the brow's center line a little past its arch, long enough
      // to clear the hairs on both sides whatever the brow's thickness
      brow: [
        bx - 0.002,
        by - brow.thickness * 0.7 - 0.004,
        bx + 0.004,
        by + brow.thickness * 0.7 + 0.004,
      ],
      cheek: [
        marks.lCheek[0] - 0.035,
        marks.lCheek[1] + 0.005,
        marks.lCheek[0] - 0.01,
        marks.lCheek[1] + 0.035,
      ],
      chin: [0.505, mouthL[1] + 0.092, 0.525, mouthL[1] + 0.098],
      lip: [0.512, mouthL[1] - 0.026, 0.514, mouthL[1] - 0.008],
    };
    const [x0, y0, x1, y1] = lines[makeup.scar];
    const line = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo((x0 + dx) * SIZE, (y0 + dy) * SIZE);
      ctx.lineTo((x1 + dx) * SIZE, (y1 + dy) * SIZE);
      ctx.stroke();
    };
    ctx.save();
    ctx.lineCap = "round";
    // bare skin first: a scar through the brow has no hairs on it
    ctx.filter = "blur(0.6px)";
    ctx.strokeStyle = rgba(skin, 1);
    ctx.lineWidth = 0.007 * SIZE;
    line(0, 0);
    ctx.filter = "blur(0.8px)";
    ctx.strokeStyle = rgba(edge, 0.6);
    ctx.lineWidth = 0.0045 * SIZE;
    line(0.0015, 0.0012);
    ctx.strokeStyle = rgba(pale, 0.85);
    ctx.lineWidth = 0.0035 * SIZE;
    line(0, 0);
    ctx.restore();
  }
}

/** Skin color variation that is not makeup (#1682): persistent redness,
 * darker pigment patches and tan lines. Redness and pigment multiply into the
 * skin so they follow its tone, and fade before the side of the face like the
 * cheek products; tan lines screen a paler band where the sun did not reach.
 * Every placement is deterministic (seeded) so a saved look repaints alike. */
function paintPigment(
  ctx: CanvasRenderingContext2D,
  marks: Marks,
  skin: readonly number[],
  makeup: Makeup,
) {
  if (
    makeup.redness === "none" &&
    makeup.pigment === "none" &&
    makeup.tanLines === "none"
  )
    return;
  const { lEye, rEye, lCheek, rCheek, noseTip, mouthL } = marks;
  // 0 on fair skin, 1 on the deepest tones
  const deep = Math.max(0, Math.min(1, (200 - skin[0]) / 110));
  const rand = seededRand(4242);
  const layer = (
    mode: GlobalCompositeOperation,
    alpha: number,
    paint: (c: CanvasRenderingContext2D) => void,
  ) => {
    ctx.save();
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.drawImage(sideFaded(paint), 0, 0);
    ctx.restore();
  };

  if (makeup.redness !== "none") {
    // flushed capillary red; on deep skin redness reads darker and more
    // violet than pink, so the ink shifts with the tone
    const red = mixRgb([225, 95, 95], [120, 40, 60], deep * 0.6);
    const kind = makeup.redness;
    const paintRed = (c: CanvasRenderingContext2D) => {
      // fresh stream per pass: the multiply and overlay passes must paint the
      // same blotches and capillaries
      const rand = seededRand(4242);
      if (kind === "butterfly") {
        // across the nose bridge and onto the upper cheeks
        blob(c, 0.5, lEye[1] + 0.02, 0.04, 0.06, red, 0.5);
        for (const ch of [lCheek, rCheek])
          blob(c, ch[0], ch[1] - 0.02, 0.075, 0.045, red, 0.5);
        return;
      }
      const rosacea = kind === "rosacea";
      // the flush sits on the cheek's front, between the cheek mark and the
      // nose, where real rosacea and rosy cheeks show (blush sits further out)
      for (const ch of [lCheek, rCheek]) {
        const x = ch[0] + (0.5 - ch[0]) * 0.3;
        blob(
          c,
          x,
          ch[1] + 0.01,
          rosacea ? 0.1 : 0.08,
          rosacea ? 0.08 : 0.06,
          red,
          0.6,
        );
      }
      blob(
        c,
        noseTip[0],
        noseTip[1] - 0.015,
        0.04,
        0.04,
        red,
        rosacea ? 0.7 : 0.45,
      );
      if (!rosacea) return;
      // rosacea: the chin too, blotches, and fine broken capillaries
      blob(c, 0.5, mouthL[1] + 0.075, 0.04, 0.03, red, 0.4);
      for (let i = 0; i < 16; i++) {
        const ch = i % 2 ? lCheek : rCheek;
        const r = 0.01 + rand() * 0.012;
        blob(
          c,
          ch[0] + (rand() - 0.5) * 0.12,
          ch[1] + (rand() - 0.5) * 0.09,
          r,
          r * 0.8,
          red,
          0.45,
        );
      }
      c.lineCap = "round";
      c.lineWidth = 0.8;
      c.strokeStyle = rgba(mixRgb(red, [160, 30, 50], 0.5), 0.55);
      for (let i = 0; i < 28; i++) {
        const ch = i % 2 ? lCheek : rCheek;
        // near the nose side of each cheek, where capillaries show first
        const x = ch[0] + (0.5 - ch[0]) * 0.35 + (rand() - 0.5) * 0.08;
        const y = ch[1] + (rand() - 0.5) * 0.07;
        const ang = rand() * Math.PI;
        const len = 0.005 + rand() * 0.008;
        c.beginPath();
        c.moveTo(x * SIZE, y * SIZE);
        c.lineTo(
          (x + Math.cos(ang) * len) * SIZE,
          (y + Math.sin(ang) * len) * SIZE,
        );
        c.stroke();
      }
    };
    layer("multiply", 0.6 + deep * 0.15, paintRed);
    // on deep skin a multiplied red sinks into the tone and vanishes; real
    // redness there reads as a warmer, slightly lifted patch, so an overlay
    // pass grows with depth
    if (deep > 0.3) layer("overlay", (deep - 0.3) * 1.1, paintRed);
  }

  if (makeup.pigment !== "none") {
    // the skin's own brown, deepened: hyperpigmentation is more melanin
    // tan on fair skin, a deeper brown on deep skin: never gray
    const brown = mixRgb([172, 112, 62], [55, 30, 22], deep);
    const kind = makeup.pigment;
    layer("multiply", 0.55 + deep * 0.15, (c) => {
      if (kind === "melasma") {
        // soft symmetric patches: cheekbones, upper lip and the forehead,
        // each built from a few overlapping blobs so the edge is irregular
        for (const ch of [lCheek, rCheek])
          for (let i = 0; i < 4; i++)
            blob(
              c,
              ch[0] + (rand() - 0.5) * 0.03,
              ch[1] - 0.01 + (rand() - 0.5) * 0.012,
              0.05 + rand() * 0.025,
              0.03 + rand() * 0.012,
              brown,
              0.45,
            );
        for (let i = 0; i < 3; i++)
          blob(
            c,
            0.5 + (rand() - 0.5) * 0.08,
            lEye[1] - 0.16 + (rand() - 0.5) * 0.03,
            0.06 + rand() * 0.03,
            0.03,
            brown,
            0.4,
          );
        blob(c, 0.5, mouthL[1] - 0.02, 0.06, 0.012, brown, 0.45);
        return;
      }
      if (kind === "lip-shadow") {
        // a darker, taller band than the melasma patches: it has to read
        // from the portrait distance, not only up close
        const shadow = mixRgb(brown, [40, 22, 16], 0.35);
        blob(c, 0.5, mouthL[1] - 0.022, 0.075, 0.028, shadow, 1);
        blob(c, 0.5, mouthL[1] - 0.016, 0.055, 0.014, shadow, 0.8);
        return;
      }
      // sun spots: small specks on the cheekbones, nose bridge and forehead
      const spots = mixRgb(brown, [60, 35, 25], 0.3);
      for (let i = 0; i < 44; i++) {
        const where = i % 3;
        const ch = i % 2 ? lCheek : rCheek;
        const x =
          where === 0
            ? ch[0] + (rand() - 0.5) * 0.14
            : where === 1
              ? 0.5 + (rand() - 0.5) * 0.3
              : 0.5 + (rand() - 0.5) * 0.08;
        const y =
          where === 0
            ? ch[1] - 0.02 + (rand() - 0.5) * 0.08
            : where === 1
              ? lEye[1] - 0.17 + (rand() - 0.5) * 0.07
              : lEye[1] + 0.03 + (rand() - 0.5) * 0.08;
        const r = 0.0025 + rand() * 0.0045;
        blob(c, x, y, r, r * (0.8 + rand() * 0.4), spots, 0.75);
      }
    });
  }

  if (makeup.tanLines !== "none") {
    // the covered skin stayed paler than the tanned face around it; a tan
    // line is an edge, so these are solid shapes with a small blur rather
    // than soft gradients
    // deep skin tans less visibly, so the contrast eases with the tone
    const pale = mixRgb(skin, [255, 245, 235], 0.55 - deep * 0.25);
    const kind = makeup.tanLines;
    const oval = (
      c: CanvasRenderingContext2D,
      x: number,
      y: number,
      rx: number,
      ry: number,
    ) => {
      c.beginPath();
      c.ellipse(x * SIZE, y * SIZE, rx * SIZE, ry * SIZE, 0, 0, Math.PI * 2);
      c.fill();
    };
    layer("screen", 0.42 - deep * 0.17, (c) => {
      c.filter = "blur(9px)";
      c.fillStyle = rgba(pale, 0.75);
      if (kind === "cap") {
        // the brim shaded the forehead down to a little above the brows; the
        // face texture ends before the crown, so the shade fades out toward
        // the hairline instead of stopping at a second edge there (hair
        // covers that stretch on every look but a bald one)
        oval(c, 0.5, lEye[1] - 0.4, 0.34, 0.3);
        c.fillRect(0.16 * SIZE, 0, 0.68 * SIZE, (lEye[1] - 0.4) * SIZE);
        c.filter = "none";
        c.globalCompositeOperation = "destination-in";
        const fade = c.createLinearGradient(
          0,
          (lEye[1] - 0.34) * SIZE,
          0,
          (lEye[1] - 0.16) * SIZE,
        );
        fade.addColorStop(0, "rgba(0,0,0,0)");
        fade.addColorStop(1, "rgba(0,0,0,1)");
        c.fillStyle = fade;
        c.fillRect(0, 0, SIZE, SIZE);
        return;
      }
      // sunglasses: a lens over each eye and the bridge between them
      for (const e of [lEye, rEye]) oval(c, e[0], e[1] + 0.005, 0.082, 0.056);
      oval(c, 0.5, lEye[1] + 0.012, 0.06, 0.02);
    });
  }
}

/** Vitiligo and birthmarks, in the same places for the same face. Vitiligo
 * favors the mouth, eyes, cheeks and brow (as it often does); each patch is
 * the skin with its pigment gone, so it reads on every tone. */
function paintSkinMarks(
  ctx: CanvasRenderingContext2D,
  marks: Marks,
  skin: readonly number[],
  makeup: Makeup,
) {
  if (makeup.vitiligo === "none" && makeup.birthmark === "none") return;
  let seed = 777;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const { lEye, rEye, lCheek, rCheek, mouthL, mouthR, noseTip } = marks;
  const side = (c: readonly [number, number]) => (c[0] > 0.5 ? 1 : -1);
  if (makeup.vitiligo !== "none") {
    // pigment gone: ivory-pink. On fair skin that is barely lighter than the
    // skin, so the patch is pinker and gets a faint darker rim to read at all
    const fair = (skin[0] + skin[1] + skin[2]) / 3 > 190;
    const bare = fair
      ? mixRgb(skin, [255, 218, 214], 0.75)
      : mixRgb(skin, [250, 232, 222], 0.7);
    // [center, rx, ry]; "light" takes the first three
    const spots: [[number, number], number, number][] = [
      [[mouthR[0] + 0.012, mouthR[1] + 0.012], 0.03, 0.022],
      [[lCheek[0] - side(lCheek) * 0.03, lCheek[1] + 0.02], 0.035, 0.028],
      [[0.5, mouthL[1] + 0.075], 0.03, 0.02],
      [[lEye[0], lEye[1] + 0.045], 0.032, 0.014],
      [[rEye[0], rEye[1] + 0.045], 0.032, 0.014],
      [[0.5, lEye[1] - 0.1], 0.045, 0.025],
      [[rCheek[0] - side(rCheek) * 0.03, rCheek[1] + 0.03], 0.03, 0.025],
      [[mouthL[0] - 0.012, mouthL[1] + 0.01], 0.026, 0.02],
      [[noseTip[0] + 0.03, noseTip[1] - 0.04], 0.012, 0.03],
    ];
    const rim = skin.map((v) => v * 0.9);
    const count = makeup.vitiligo === "patchy" ? spots.length : 3;
    for (const [at, rx, ry] of spots.slice(0, count)) {
      if (fair) patch(ctx, at, rx * 1.65, ry * 1.65, rim, 0.3, rand, 5);
      patch(ctx, at, rx * 1.5, ry * 1.5, bare, 0.92, rand, 5);
    }
  }
  if (makeup.birthmark === "port-wine") {
    // a flat, irregular rose-red stain over one cheek and toward the temple
    const wine = mixRgb(skin, [150, 38, 70], 0.55);
    patch(
      ctx,
      [rCheek[0] + side(rCheek) * 0.01, rCheek[1] - 0.01],
      0.045,
      0.06,
      wine,
      0.55,
      rand,
      5,
    );
  } else if (makeup.birthmark === "cafe-au-lait") {
    // a smooth, even tan patch on the jaw
    const tan = mixRgb(skin, [120, 78, 46], 0.4);
    patch(
      ctx,
      [lCheek[0] - side(lCheek) * 0.02, lCheek[1] + 0.1],
      0.04,
      0.028,
      tan,
      0.6,
      rand,
      2,
    );
  } else if (makeup.birthmark !== "none") {
    const dot = mixRgb(skin, [60, 34, 26], 0.75);
    // the beauty-mark set, or one mole where it is placed
    const moles: Record<
      Exclude<Makeup["birthmark"], "none" | "port-wine" | "cafe-au-lait">,
      readonly (readonly [number, number, number])[]
    > = {
      moles: [
        [lCheek[0] - side(lCheek) * 0.01, lCheek[1] - 0.02, 0.0042],
        [rEye[0] + side(rEye) * 0.05, rEye[1] + 0.02, 0.0032],
        [0.5 + 0.03, lEye[1] - 0.06, 0.0034],
        [mouthL[0] + 0.01, mouthL[1] + 0.05, 0.0036],
      ],
      "mole-lip-l": [[mouthL[0] - 0.014, mouthL[1] - 0.022, 0.0046]],
      "mole-lip-r": [[mouthR[0] + 0.014, mouthR[1] - 0.022, 0.0046]],
      "mole-eye": [[rEye[0] + side(rEye) * 0.03, rEye[1] + 0.05, 0.0038]],
      "mole-cheek": [
        [lCheek[0] + side(lCheek) * 0.02, lCheek[1] + 0.03, 0.0046],
      ],
      "mole-chin": [[0.52, mouthL[1] + 0.09, 0.004]],
      "mole-brow": [[rEye[0] + side(rEye) * 0.01, rEye[1] - 0.075, 0.0036]],
    };
    for (const [x, y, r] of moles[makeup.birthmark]) {
      blob(ctx, x, y, r, r, dot, 0.9);
      // a raised mole is darkest at its center
      blob(
        ctx,
        x,
        y,
        r * 0.5,
        r * 0.5,
        dot.map((v) => v * 0.8),
        0.9,
      );
    }
  }
}

/** Eyeshadow along an upper lid in `color` (a "#rrggbb") and `style`, as stacked blurred bands, plus a shimmer on the brow bone. */
function paintShadow(
  ctx: CanvasRenderingContext2D,
  lid: readonly [number, number][],
  color: string,
  style: Makeup["shadowStyle"],
) {
  if (style === "none") return;
  const c = hexRgb(color);
  ctx.save();
  ctx.filter = style === "cut-crease" ? "blur(4px)" : "blur(10px)";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // smoky goes deeper near the lashes
  const ink = style === "smoky" ? c.map((v) => v * 0.55) : c;
  for (const [lift, width, alpha] of SHADOW_BANDS[style]) {
    const raised = winged(lid, 0.018).map(([x, y]): [number, number] => [
      x,
      y - lift,
    ]);
    ctx.strokeStyle = rgba(lift < 0.005 ? ink : c, alpha);
    ctx.lineWidth = width * SIZE;
    path(ctx, raised);
    ctx.stroke();
  }
  ctx.restore();
  // halo: a bright spot in the middle of the lid
  if (style === "halo") {
    const mid = lid[Math.floor(lid.length / 2)];
    blob(ctx, mid[0], mid[1] - 0.01, 0.018, 0.01, [255, 240, 250], 0.7);
  }
  // shimmer on the brow bone
  const mid = lid[Math.floor(lid.length / 2)];
  blob(ctx, mid[0], mid[1] - 0.04, 0.03, 0.012, [255, 236, 246], 0.35);
}

// [width, wing length, blur px] per liner style
const LINER: Record<
  Exclude<Makeup["liner"], "none">,
  [number, number, number]
> = {
  thin: [0.004, 0.006, 1],
  winged: [0.0055, 0.022, 1.5],
  smoky: [0.011, 0.012, 5],
  graphic: [0.012, 0.045, 0.5],
  bold: [0.011, 0, 1],
  cat: [0.007, 0.042, 1],
  puppy: [0.006, 0.02, 1],
  rimmed: [0.005, 0.008, 1],
  floating: [0.005, 0.03, 0.5],
};

/** Eyeliner along the upper lid (and per style the lower lid or a line above the crease) in `ink`. */
function paintLiner(
  ctx: CanvasRenderingContext2D,
  lid: readonly [number, number][],
  lower: readonly [number, number][],
  style: Makeup["liner"],
  ink: readonly number[],
) {
  if (style === "none") return;
  const [width, wing, blur] = LINER[style];
  ctx.save();
  ctx.strokeStyle = rgba(ink, 0.95);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.filter = `blur(${blur}px)`;
  ctx.lineWidth = width * SIZE;
  // puppy liner's wing follows the lower lid down instead of flicking up;
  // the floating line has no lash-line stroke at all
  if (style !== "floating") {
    path(ctx, winged(lid, wing, style === "puppy" ? -0.9 : 0.75));
    ctx.stroke();
  }
  // rimmed: the lower lash line too, meeting the upper at the outer corner
  if (style === "rimmed") {
    path(ctx, lower);
    ctx.stroke();
  }
  // graphic and floating: a line above the crease, echoing the wing
  if (style === "graphic" || style === "floating") {
    ctx.lineWidth = (style === "graphic" ? 0.004 : width) * SIZE;
    path(
      ctx,
      winged(lid, wing).map(([x, y]): [number, number] => [x, y - 0.03]),
    );
    ctx.stroke();
  }
  ctx.restore();
}

// [strand count, length, width px] per lower lash style
const LOWER_LASH: Record<
  Exclude<Makeup["lowerLashes"], "none">,
  [number, number, number]
> = {
  soft: [12, 0.009, 1.2],
  doll: [16, 0.014, 1.5],
  spiky: [8, 0.016, 2],
};

/** Lower lashes: short strands fanning down from the lower lid, longer
 * toward the outer corner, the same fan for the same face. */
function paintLowerLashes(
  ctx: CanvasRenderingContext2D,
  lower: readonly [number, number][],
  style: Makeup["lowerLashes"],
  ink: readonly number[],
) {
  if (style === "none") return;
  const [count, length, width] = LOWER_LASH[style];
  const n = lower.length;
  const out = Math.sign(lower[n - 1][0] - lower[0][0]) || 1;
  let seed = 515;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = width;
  for (let i = 0; i < count; i++) {
    // along the lid, skipping the inner corner where lashes are sparse
    const t = 0.2 + (i + rand() * 0.6) / count;
    const at = lower[Math.min(n - 1, Math.floor(t * (n - 1)))];
    const len = length * (0.6 + 0.4 * t) * (0.8 + rand() * 0.4);
    ctx.strokeStyle = rgba(ink, 0.55 + rand() * 0.35);
    ctx.beginPath();
    ctx.moveTo(at[0] * SIZE, (at[1] + 0.001) * SIZE);
    ctx.lineTo(
      (at[0] + out * len * (0.15 + 0.45 * t)) * SIZE,
      (at[1] + 0.001 + len) * SIZE,
    );
    ctx.stroke();
  }
  ctx.restore();
}

/** Lower-lid liner: along the waterline, into the inner corner, or both. */
function paintLowerLiner(
  ctx: CanvasRenderingContext2D,
  upper: readonly [number, number][],
  lower: readonly [number, number][],
  style: Makeup["lowerLiner"],
  ink: readonly number[],
) {
  if (style === "none") return;
  const [ix, iy] = upper[0];
  // inward is toward the face's center
  const inward = Math.sign(0.5 - ix) || 1;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (style !== "inner-corner" && style !== "inner-wing") {
    // tightlined: a crisp line right at the lower lid's edge, in the liner's
    // ink, or pale to widen the eye
    // drawn just below the lid's edge: above it is the eye opening, where
    // the eyeball hides the skin texture
    const pale = style === "white-waterline";
    ctx.filter = "blur(0.8px)";
    ctx.strokeStyle = pale ? "rgba(244,234,232,0.9)" : rgba(ink, 0.92);
    ctx.lineWidth = (pale ? 0.005 : 0.0045) * SIZE;
    path(
      ctx,
      lower.map(([x, y]): [number, number] => [x, y + 0.0025]),
    );
    ctx.stroke();
  }
  if (style !== "waterline" && style !== "white-waterline") {
    // the inner corner: the lash line carried past the corner toward the
    // nose, dipping down; the wing carries it farther
    const reach = style === "inner-wing" ? 0.022 : 0.011;
    ctx.filter = "blur(0.8px)";
    ctx.strokeStyle = rgba(ink, 0.92);
    ctx.lineWidth = 0.004 * SIZE;
    path(ctx, [upper[1], [ix, iy], [ix + inward * reach, iy + reach * 0.55]]);
    ctx.stroke();
  }
  ctx.restore();
}

/** A point on the brow's center line, `t` from the inner end (0) to the tail
 * (1): from just above the inner corner, arching, past the outer end. Shared
 * by the brow painter and the scar that cuts through the brow. */
function browPoint(
  lid: readonly [number, number][],
  shape: BrowDesign,
  t: number,
): [number, number] {
  const inner = lid[0];
  const outer = lid[lid.length - 1];
  const out = Math.sign(outer[0] - inner[0]) || 1;
  const reach = shape.reach ?? 1;
  const x =
    inner[0] - out * 0.012 + (outer[0] - inner[0] + out * 0.03) * reach * t;
  const lidY = inner[1] + (outer[1] - inner[1]) * t;
  return [x, lidY - browRise(shape, t)];
}

/** One brow: a soft tapered ribbon of fill plus hundreds of fine hairs, in the
 * design's ink (or `colorOverride`, a "#rrggbb"), pushed darker on deep skin so
 * it reads. `lid` is that eye's upper lid line; `rand` is a shared seeded source. */
function paintBrow(
  ctx: CanvasRenderingContext2D,
  lid: readonly [number, number][],
  shape: BrowDesign,
  rand: () => number,
  skin: readonly number[],
  colorOverride?: string,
) {
  const { thickness: thick, color } = shape;
  // the designs' inks are dark browns picked against fair skin; on deep skin
  // they sit within a few values of it and the brow vanishes, so the ink is
  // pushed toward black until it clears the skin by a margin, and the hairs'
  // highlight comes up so the hair still has grain
  const lum = (c: readonly number[]) => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  const chosen = hexRgb(colorOverride ?? color);
  const short = Math.max(0, lum(chosen) - (lum(skin) - 70));
  const ink = mixRgb(chosen, [8, 5, 6], Math.min(0.85, short / 70));
  // 0 on fair skin, 1 on the deepest tones: drives how much the brow relies
  // on hair sheen instead of darkness to read against the skin
  const deep = Math.min(1, Math.max(0, (110 - lum(skin)) / 80));
  const n = lid.length;
  const inner = lid[0];
  const outer = lid[n - 1];
  const out = Math.sign(outer[0] - inner[0]) || 1;
  // brow line: from just above the inner corner, arching, past the outer end
  const pt = (t: number) => browPoint(lid, shape, t);
  ctx.save();
  ctx.lineCap = "round";
  // soft fill under the hairs: one ribbon polygon per pass (overlapping round
  // strokes would stack their alpha into a solid bar). A wide faint pass
  // gives the body, a narrower denser one the core; both thin toward the tail.
  const fill = (blur: number, widthScale: number, alpha: number) => {
    ctx.filter = `blur(${blur}px)`;
    ctx.fillStyle = rgba(ink, alpha);
    const top: [number, number][] = [];
    const bottom: [number, number][] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const [x, y] = pt(t);
      const [x2, y2] = pt(Math.min(1, t + 0.04));
      const [x1, y1] = pt(Math.max(0, t - 0.04));
      // unit normal of the brow line at t
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      // the tail tapers to a point
      const half = (thick * widthScale * (1 - 0.9 * t ** 2) * SIZE) / 2;
      top.push([x * SIZE + nx * half, y * SIZE + ny * half]);
      bottom.push([x * SIZE - nx * half, y * SIZE - ny * half]);
    }
    ctx.beginPath();
    top.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    for (let i = bottom.length - 1; i >= 0; i--)
      ctx.lineTo(bottom[i][0], bottom[i][1]);
    ctx.closePath();
    ctx.fill();
  };
  fill(2.5, 1.05, 0.3 + deep * 0.15);
  fill(1.4, 0.65, 0.2 + deep * 0.12);
  ctx.filter = "none";
  // fine hairs, each a tapered sliver: upward at the front, sweeping outward
  // along the tail. Hairs near the top edge are lighter and the strand color
  // drifts a little around the brow ink so the brow reads as hair, not pen.
  const light = mixRgb(ink, [255, 245, 235], 0.25 + deep * 0.4);
  // hair count follows the brow's area, so a bushy brow is not solid and a
  // thin one is not bare
  const hairs = Math.min(480, Math.max(260, Math.round((thick / 0.014) * 260)));
  for (let i = 0; i < hairs; i++) {
    const t = rand();
    const [x, y] = pt(t);
    const w = thick * (1 - 0.6 * t);
    const v = rand(); // 0 = bottom edge of the brow, 1 = top edge
    const sx = x + (rand() - 0.5) * 0.004;
    const sy = y + (0.5 - v) * w * 1.15;
    const ang =
      (-Math.PI / 2) * (1 - t) + (t * Math.PI) / 12 + (rand() - 0.5) * 0.35;
    // the tail thins to a point: hairs there are shorter and finer
    const len = (0.008 + rand() * 0.007) * (1 - 0.35 * t);
    const dx = out * Math.cos(ang) * len * (t < 0.2 ? 0.3 : 1) * SIZE;
    const dy = Math.sin(ang) * len * SIZE;
    // darker than the fill so each hair shows; the top edge goes lighter, and
    // on deep skin the sheen reaches further down and stays opaque, since
    // the light catching the hair is all that separates brow from skin
    const tint = mixRgb(
      mixRgb(ink, [0, 0, 0], 0.25 * (1 - v)),
      light,
      Math.min(1, v * v * 0.9 + deep * v * 0.5),
    );
    const alpha =
      (0.22 + rand() * 0.33) * (1 - (0.45 - deep * 0.3) * v) * (1 - 0.3 * t);
    const wid = (0.65 + rand() * 0.3) * (1 - 0.3 * t);
    ctx.strokeStyle = rgba(tint, alpha);
    ctx.lineWidth = wid;
    // taper: a base segment, then a finer tip segment
    ctx.beginPath();
    ctx.moveTo(sx * SIZE, sy * SIZE);
    ctx.lineTo(sx * SIZE + dx * 0.6, sy * SIZE + dy * 0.6);
    ctx.stroke();
    ctx.lineWidth = wid * 0.5;
    ctx.beginPath();
    ctx.moveTo(sx * SIZE + dx * 0.6, sy * SIZE + dy * 0.6);
    ctx.lineTo(sx * SIZE + dx, sy * SIZE + dy);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws `paint` on a fresh canvas, faded out toward the sides of the face:
 * the face texture is planar-projected, so toward the ears each texel
 * stretches over the cheek's side and soft paint there turns into streaks
 * and patches. Cheek products stop before that. */
function sideFaded(paint: (ctx: CanvasRenderingContext2D) => void) {
  const { canvas, ctx } = makeCanvas(SIZE, SIZE);
  paint(ctx);
  ctx.globalCompositeOperation = "destination-in";
  const g = ctx.createLinearGradient(0, 0, SIZE, 0);
  // the cheek marks sit near x 0.23 and 0.77; the stretch starts past 0.85
  g.addColorStop(0.03, "rgba(0,0,0,0)");
  g.addColorStop(0.15, "rgba(0,0,0,1)");
  g.addColorStop(0.85, "rgba(0,0,0,1)");
  g.addColorStop(0.97, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SIZE, SIZE);
  return canvas;
}

/** Draws `paint` on a fresh canvas and keeps only what falls on the lips. */
function onLips(
  img: HTMLImageElement,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const { canvas, ctx } = makeCanvas(SIZE, SIZE);
  paint(ctx);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(alphaMask(img, 0), 0, 0);
  return canvas;
}

/** Scales drawing about the mouth's center: <1 tucks inside the lip line,
 * >1 paints past it (overlining). */
function aboutMouth(
  ctx: CanvasRenderingContext2D,
  [mx, my]: readonly [number, number],
  sx: number,
  sy: number,
) {
  ctx.translate(mx * SIZE, my * SIZE);
  ctx.scale(sx, sy);
  ctx.translate(-mx * SIZE, -my * SIZE);
}

// [opacity, blur px, scale about the mouth] per lip liner; soft is the
// gentle edge every look wore before the liner choice
const LIP_LINER: Record<
  Exclude<Makeup["lipLiner"], "none">,
  [number, number, number]
> = {
  soft: [0.35, 2, 1],
  defined: [0.75, 1, 1],
  overlined: [0.7, 1.5, 1.05],
  contrast: [0.8, 1.5, 1.01],
};

/** Lips: color through the sculpted lip mask in the chosen style, the liner
 * edge, then the finish (shine, a metal sheen or glitter). */
function paintLips(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  look: FaceFields,
  makeup: Makeup,
  { mouthL, mouthR }: Marks,
) {
  const [base, deeper] = lipInk(look.lips, look.skin);
  const bare = look.lips === "lips-bare-balm";
  const mouth: [number, number] = [
    (mouthL[0] + mouthR[0]) / 2,
    (mouthL[1] + mouthR[1]) / 2,
  ];
  const [mx, my] = mouth;
  const width = Math.abs(mouthR[0] - mouthL[0]);
  const overlined = makeup.lipLiner === "overlined";
  // the liner is a deepening at the lip's edge, not a drawn outline
  if (makeup.lipLiner !== "none") {
    const [alpha, blur, scale] = LIP_LINER[makeup.lipLiner];
    const ink = makeup.lipLiner === "contrast" ? "#5a3024" : deeper;
    ctx.save();
    ctx.globalAlpha = bare && makeup.lipLiner === "soft" ? 0.08 : alpha;
    ctx.filter = `blur(${blur}px)`;
    aboutMouth(ctx, mouth, scale, scale);
    ctx.drawImage(channel(img, 0, ink), 0, 0);
    ctx.restore();
  }
  ctx.save();
  ctx.filter = "blur(2px)";
  const fill = channel(img, 0, base);
  const style = makeup.lipStyle;
  if (style === "blurred" || style === "gradient") {
    // a stain: thin all over, full color pressed into the middle; the
    // gradient lip fades out to bare skin at the edge and deepens inside
    const gradient = style === "gradient";
    ctx.globalAlpha = bare ? 0.3 : gradient ? 0.18 : 0.35;
    aboutMouth(ctx, mouth, gradient ? 0.8 : 0.9, gradient ? 0.75 : 0.85);
    ctx.drawImage(fill, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(
      onLips(img, (c) => {
        const r = gradient ? 0.36 : 0.3;
        blob(c, mx, my, width * r, gradient ? 0.026 : 0.02, hexRgb(base), 0.9);
        if (gradient) blob(c, mx, my, width * 0.2, 0.012, hexRgb(deeper), 0.7);
      }),
      0,
      0,
    );
  } else {
    // overlined lipstick follows the liner past the natural edge
    ctx.globalAlpha = bare ? 0.6 : 0.85;
    if (overlined) aboutMouth(ctx, mouth, 1.04, 1.04);
    else aboutMouth(ctx, mouth, 0.97, 0.94);
    // dark edge: the deeper shade everywhere, the lipstick itself inside
    ctx.drawImage(style === "dark-edge" ? channel(img, 0, deeper) : fill, 0, 0);
    if (style === "ombre" || style === "dark-edge") {
      // the center lifts toward a lighter shade of the same color
      const light =
        style === "ombre"
          ? mixRgb(hexRgb(base), [255, 226, 220], 0.45)
          : hexRgb(base);
      const r = style === "ombre" ? 0.32 : 0.3;
      ctx.globalAlpha = 1;
      ctx.drawImage(
        onLips(img, (c) => blob(c, mx, my, width * r, 0.018, light, 0.85)),
        0,
        0,
      );
    } else if (style === "two-tone") {
      // the upper lip in the deeper shade, the lower in the lipstick
      ctx.globalAlpha = 0.8;
      ctx.drawImage(
        onLips(img, (c) => {
          c.fillStyle = deeper;
          c.fillRect(0, 0, SIZE, my * SIZE);
        }),
        0,
        0,
      );
    }
  }
  ctx.restore();
  const shine = GLOSS[makeup.gloss];
  blob(ctx, mx - 0.004, my + 0.022, 0.03, 0.007, [255, 255, 255], 0.45 * shine);
  blob(ctx, mx - 0.012, my + 0.018, 0.007, 0.003, [255, 255, 255], 0.9 * shine);
  if (makeup.gloss === "metallic") {
    // foil: a bright band across the fullest part of each lip, in the
    // lipstick's own color, and a darker valley where they meet
    const sheen = mixRgb(hexRgb(base), [255, 255, 255], 0.55);
    const valley = hexRgb(base).map((v) => v * 0.5);
    ctx.drawImage(
      onLips(img, (c) => {
        blob(c, mx, my - 0.016, width * 0.35, 0.006, sheen, 0.7);
        blob(c, mx, my + 0.02, width * 0.38, 0.008, sheen, 0.75);
        blob(c, mx, my, width * 0.45, 0.004, valley, 0.5);
      }),
      0,
      0,
    );
  } else if (makeup.gloss === "glitter") {
    // fine flecks, the same scatter every time for the same mouth
    let g = 31337;
    const rand = () => {
      g = (g * 16807) % 2147483647;
      return g / 2147483647;
    };
    const fleck = mixRgb(hexRgb(base), [255, 255, 255], 0.7);
    ctx.drawImage(
      onLips(img, (c) => {
        for (let i = 0; i < 260; i++) {
          const x = mx + (rand() - 0.5) * width * 1.1;
          const y = my + (rand() - 0.5) * 0.07;
          c.fillStyle = rgba(rand() < 0.3 ? [255, 255, 255] : fleck, 0.95);
          c.fillRect(x * SIZE, y * SIZE, 3, 3);
        }
      }),
      0,
      0,
    );
  }
}

/** The look fields a face is painted from; an optional one may be passed as
 * `undefined` (a look that never set it). */
type FaceFields = Pick<
  Look,
  "skin" | "lips" | "brows" | "shadow" | "hairColor"
> & {
  browColor?: Look["browColor"] | undefined;
  browTune?: Look["browTune"] | undefined;
  makeup?: Look["makeup"] | undefined;
  beard?: Look["beard"] | undefined;
  body?: Look["body"] | undefined;
  face?: Look["face"] | undefined;
};

/** The look parts a face is painted from, and the key two dolls share a face by. */
type FaceLook = FaceFields;

// painted faces by "<body key>|<look json>"; idle ones are kept for 16 entries
const faces = new RefCache<
  Promise<THREE.Texture>,
  { look: FaceLook; marks: Marks }
>(
  (_key, { look, marks }) => paintFace(look, marks),
  disposeFace,
  // idle faces kept for a walker who returns (1024 px, ~5 MB each on the GPU)
  16,
);

/**
 * The painted face for this look, shared with every doll wearing the same one
 * and kept a while after the last lets go (painting a face is the biggest
 * main-thread job when a doll arrives). Call `releaseFace` with the returned
 * key when done; never dispose the texture yourself.
 */
export function acquireFace(
  look: FaceLook,
  marks: Marks,
  bodyKey: string,
): { key: string; texture: Promise<THREE.Texture> } {
  const key = `${bodyKey}|${JSON.stringify(look)}`;
  return { key, texture: faces.acquire(key, { look, marks }) };
}

/** Gives back one `acquireFace` (pass the `key` it returned). */
export function releaseFace(key: string): void {
  faces.release(key);
}

// [count, spread across the face, spread down the face, size] per freckle
// style; the band between the cheeks is 1 across, 0.07 tall
const FRECKLE_SPREAD: Record<
  Exclude<Makeup["freckles"], "none">,
  [number, number, number, number]
> = {
  light: [45, 1.1, 0.07, 1],
  lots: [120, 1.1, 0.07, 1],
  // just the nose bridge and under the eyes
  bridge: [60, 0.55, 0.04, 1],
  // sparse over the whole face, forehead to chin
  scattered: [90, 1.5, 0.4, 1],
  dense: [240, 1.3, 0.12, 1.3],
};

// [shadow opacity, hollow height] per contour depth; a sharper contour is a
// shorter, darker hollow under the cheekbone
const CONTOUR: Record<Makeup["contour"], [number, number]> = {
  none: [0, 0.08],
  soft: [0.2, 0.08],
  sculpted: [0.4, 0.055],
  chiseled: [0.55, 0.045],
};

// blush, per style: [outward x, y, rx, ry, share of full strength, tilt]
// soft ellipses about each cheek, the tilt rising toward the temple (sunburn,
// igari and flush add spots off the cheeks in paintFace). The cheek mark is
// the apple's outer edge, so apples sit a little inward of it.
const BLUSH_SPOTS: Record<
  Makeup["blushStyle"],
  [number, number, number, number, number, number][]
> = {
  // the apples of the cheeks, a diffuse flush along the cheekbone
  apples: [[-0.02, 0, 0.105, 0.065, 1, 0.35]],
  // swept from the apple up the cheekbone toward the temple
  draped: [
    [-0.02, 0, 0.1, 0.06, 1, 0.45],
    [0.03, -0.06, 0.08, 0.05, 0.8, 0.5],
  ],
  // high on the cheekbone, out toward the ear
  lifted: [[0.01, -0.035, 0.12, 0.045, 1, 0.4]],
  // the tops of the cheeks, joined across the nose below
  sunburn: [[-0.03, -0.02, 0.1, 0.055, 1, 0.1]],
  // round, right on the apple
  doll: [[-0.02, 0.01, 0.07, 0.07, 1, 0]],
  // igari: high under the eye, a hangover flush, joined over the nose
  igari: [[-0.02, -0.06, 0.1, 0.045, 1, 0.15]],
  // a C from the apple up around the eye's outer corner to the brow bone
  "c-shape": [
    [-0.02, 0, 0.09, 0.06, 0.9, 0.4],
    [0.05, -0.08, 0.07, 0.055, 0.8, 0.9],
    [0.04, -0.15, 0.06, 0.04, 0.6, 1.2],
  ],
  // the whole face flushed: cheeks here, nose, chin and lids in paintFace
  flush: [[-0.02, -0.01, 0.13, 0.085, 0.8, 0.3]],
  // an 80s stripe: one narrow diagonal from the apple to the temple
  stripe: [[0.0, -0.03, 0.11, 0.03, 1, 0.5]],
  // a small, bright pop right on the apple
  pop: [[-0.02, 0, 0.05, 0.045, 1, 0]],
  // blush worn as contour: a sweep under the cheekbone
  sculpt: [[0.02, 0.04, 0.12, 0.04, 1, 0.35]],
};

// the pore grain per body and strength: thousands of specks painted once,
// then multiplied into every face that wants them (the marks differ per body)
const grains = new Map<string, HTMLCanvasElement>();

/** A fine grain of darker specks on the nose, the cheeks beside it, the
 * forehead and the chin: gray on white, so multiplying it in darkens any
 * skin tone the same way. Painted once per body and strength. */
function poreGrain(marks: Marks, body: string, strong: boolean) {
  const key = `${body}|${strong ? "pores" : "soft"}`;
  const hit = grains.get(key);
  if (hit) return hit;
  const { canvas, ctx } = makeCanvas(SIZE, SIZE);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, SIZE, SIZE);
  let g = 2024;
  const grain = () => {
    g = (g * 16807) % 2147483647;
    return g / 2147483647;
  };
  const zones: [number, number, number, number][] = [
    [marks.noseTip[0], marks.noseTip[1] - 0.04, 0.06, 0.09],
    [marks.lCheek[0] - 0.06, marks.lCheek[1], 0.09, 0.07],
    [marks.rCheek[0] + 0.06, marks.rCheek[1], 0.09, 0.07],
    [0.5, 0.24, 0.13, 0.07],
    [0.5, marks.mouthL[1] + 0.085, 0.06, 0.04],
  ];
  const count = strong ? 700 : 350;
  for (const [zx, zy, zw, zh] of zones)
    for (let i = 0; i < count; i++) {
      const x = zx + (grain() * 2 - 1) * zw;
      const y = zy + (grain() * 2 - 1) * zh;
      const r = 0.001 + grain() * (strong ? 0.0012 : 0.0008);
      // an 18% darkening at most: the speck is a gray dot over white
      blob(ctx, x, y, r, r, [210, 210, 210], 0.5 + grain() * 0.5);
    }
  grains.set(key, canvas);
  return canvas;
}

/** The face texture for a look and the model's landmarks: skin and detail maps,
 * mottling, skin details and pigment, contour, blush, bronzer, freckles, bindi,
 * highlighter, shadow, liner, lashes, brows, scar, vitiligo and birthmarks,
 * lips, and any beard. Resolves to an sRGB canvas texture the caller (via the
 * cache) owns. Rejects if the source images cannot load. */
export async function paintFace(look: FaceFields, marks: Marks) {
  const suffix = look.body === "masculine" ? "-m" : "";
  const [img, detail] = await Promise.all([
    loadFaceImage(`/models/doll/textures/doll-face${suffix}.png`),
    loadFaceImage(`/models/doll/textures/doll-skin-detail${suffix}.png`),
  ]);
  const makeup = makeupOf(look);
  const skin = hexRgb(look.skin);
  const { canvas, ctx } = makeCanvas(SIZE, SIZE);
  ctx.fillStyle = rgba(skin);
  ctx.fillRect(0, 0, SIZE, SIZE);

  // CC0 skin pigmentation and pores, baked from the original body UVs.
  // Soft light keeps the selected complexion and leaves makeup independent.
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = 0.8;
  ctx.drawImage(detail, 0, 0, SIZE, SIZE);
  ctx.restore();
  if (makeup.skinTexture !== "smooth") {
    // more of the baked pores, and a fine grain where pores show most,
    // multiplied in so it takes the skin's own color
    const strong = makeup.skinTexture === "pores";
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = strong ? 0.9 : 0.5;
    ctx.drawImage(detail, 0, 0, SIZE, SIZE);
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = 1;
    ctx.drawImage(poreGrain(marks, suffix, strong), 0, 0);
    ctx.restore();
  }

  // living skin is never one flat color: faint mottling everywhere, warmer
  // where blood sits close (nose, cheeks, chin, lips' edge), a cool soft
  // shadow under the eyes
  let grain = 99;
  const noise = () => {
    grain = (grain * 16807) % 2147483647;
    return grain / 2147483647;
  };
  const warm = mixRgb(skin, [205, 92, 86], 0.5);
  for (let i = 0; i < 260; i++) {
    const tint = noise() < 0.5 ? warm : skin.map((v) => v * 0.9);
    const r = 0.01 + noise() * 0.03;
    blob(ctx, noise(), noise(), r, r * (0.6 + noise() * 0.8), tint, 0.07);
  }
  const { noseTip: nose, lCheek: lc, rCheek: rc, lEye: le, rEye: re } = marks;
  blob(ctx, nose[0], nose[1] - 0.01, 0.035, 0.028, warm, 0.22);
  for (const c of [lc, rc])
    blob(ctx, c[0], c[1] + 0.005, 0.07, 0.05, warm, 0.16);
  blob(ctx, 0.5, marks.mouthL[1] + 0.07, 0.05, 0.03, warm, 0.12);
  const under = mixRgb(skin, [110, 80, 100], 0.2);
  for (const e of [le, re])
    blob(ctx, e[0], e[1] + 0.035, 0.045, 0.02, under, 0.12);
  paintSkinDetails(ctx, marks, skin, makeup);
  paintPigment(ctx, marks, skin, makeup);

  // contour and highlight, faded well before the edge of the square so the
  // face meets the unpainted body skin without a seam
  const dark = skin.map((v) => v * 0.88);
  const light = mixRgb(skin, [255, 244, 236], 0.3);
  const { lCheek, rCheek, noseTip, mouthL, mouthR, lEye, rEye } = marks;
  blob(ctx, 0.5, 0.18, 0.16, 0.08, light, 0.12);
  blob(ctx, noseTip[0], noseTip[1] - 0.08, 0.012, 0.07, light, 0.12);
  blob(
    ctx,
    noseTip[0],
    noseTip[1] - 0.005,
    0.012,
    0.008,
    [255, 255, 255],
    0.08,
  );
  blob(ctx, 0.5, 0.74, 0.03, 0.02, light, 0.12);
  const [depth, hollow] = CONTOUR[makeup.contour];
  const shade = makeup.contour === "soft" ? dark : skin.map((v) => v * 0.8);
  for (const c of [lCheek, rCheek]) {
    const out = c[0] > 0.5 ? 1 : -1;
    blob(ctx, c[0] + out * 0.04, c[1] + 0.05, 0.05, hollow, shade, depth);
    blob(ctx, c[0] - out * 0.01, c[1] - 0.045, 0.04, 0.018, light, 0.12);
    if (makeup.contour === "chiseled") {
      // the jaw's edge and the sides of the nose too
      blob(ctx, c[0] + out * 0.03, c[1] + 0.15, 0.05, 0.025, shade, 0.3);
      blob(
        ctx,
        noseTip[0] - out * 0.022,
        noseTip[1] - 0.06,
        0.008,
        0.05,
        shade,
        0.3,
      );
    }
  }

  // blush in the chosen color, a touch deeper on deeper skin
  const deep = Math.max(0, Math.min(1, (200 - skin[0]) / 110));
  const blushSwatch = isColor(makeup.blush)
    ? makeup.blush
    : BLUSHES.find((b) => b.id === makeup.blush)?.swatch;
  if (makeup.blush !== "none" && blushSwatch) {
    // a flush, not paint: the swatch pulled toward the skin, deepened a
    // little on deep skin
    // (deep skin keeps more of the swatch: a faint flush vanishes on it)
    const tone = mixRgb(
      mixRgb(hexRgb(blushSwatch), skin, 0.3 - deep * 0.2),
      [150, 30, 70],
      deep * 0.3,
    );
    const strength = { soft: 0.09, medium: 0.16, bold: 0.25 }[
      makeup.blushStrength
    ];
    const style = makeup.blushStyle;
    // the pigment at full strength in its placement, faded off the sides
    const layer = sideFaded((c) => {
      for (const ch of [lCheek, rCheek]) {
        const out = ch[0] > 0.5 ? 1 : -1;
        for (const [dx, dy, rx, ry, k, tilt] of BLUSH_SPOTS[style])
          blob(c, ch[0] + out * dx, ch[1] + dy, rx, ry, tone, k, -out * tilt);
      }
      // the washes off the cheeks
      if (style === "sunburn" || style === "igari")
        blob(c, noseTip[0], noseTip[1] - 0.05, 0.11, 0.03, tone, 0.9);
      if (style === "flush") {
        blob(c, noseTip[0], noseTip[1] - 0.01, 0.045, 0.04, tone, 0.7);
        blob(c, 0.5, mouthL[1] + 0.095, 0.07, 0.04, tone, 0.6);
        for (const e of [lEye, rEye])
          blob(c, e[0], e[1] - 0.03, 0.06, 0.025, tone, 0.6);
      }
    });
    // blush is pigment: on every tone it deepens the skin first (multiply),
    // more so on deep skin where a translucent pink alone would only lift
    // the cheek to an ashy haze (#762), then a little of its own color on
    // top gives the lift fair skin shows
    ctx.save();
    ctx.globalCompositeOperation = "multiply";
    ctx.globalAlpha = Math.min(1, strength * (1.2 + deep * 0.8));
    ctx.drawImage(layer, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    // the lift of the pigment's own color shows most on deep skin, where
    // the multiply alone only darkens
    ctx.globalAlpha = strength * 0.35 * (1 + deep * 0.9);
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  // bronzer: where the sun would hit, warmed into the skin
  const bronze = BRONZERS.find((b) => b.id === makeup.bronzer)?.swatch;
  if (makeup.bronzer !== "none" && bronze) {
    const tone = mixRgb(hexRgb(bronze), skin, 0.3);
    for (const c of [lCheek, rCheek]) {
      const out = c[0] > 0.5 ? 1 : -1;
      blob(ctx, c[0] + out * 0.06, c[1] - 0.12, 0.05, 0.06, tone, 0.3); // temple
      blob(ctx, c[0] + out * 0.045, c[1] + 0.04, 0.055, 0.035, tone, 0.3); // under the cheekbone
      blob(ctx, c[0] + out * 0.03, c[1] + 0.14, 0.05, 0.03, tone, 0.24); // jaw
    }
    blob(ctx, 0.5, 0.2, 0.14, 0.05, tone, 0.18); // hairline
  }

  // freckles: a sprinkle across the nose bridge and the tops of the cheeks,
  // the same pattern every time for the same face
  if (makeup.freckles !== "none") {
    const fleck = mixRgb(skin, [110, 55, 35], 0.5);
    let f = 4242;
    const rand = () => {
      f = (f * 16807) % 2147483647;
      return f / 2147483647;
    };
    const [count, across, tall, size] = FRECKLE_SPREAD[makeup.freckles];
    for (let i = 0; i < count; i++) {
      // spread across the band between the cheeks, thickest over the nose
      const t = rand() * 2 - 1;
      const x = noseTip[0] + t * (Math.abs(lCheek[0] - rCheek[0]) / 2) * across;
      const y = noseTip[1] - 0.05 + (rand() - 0.5) * tall + Math.abs(t) * 0.02;
      const r = (0.0022 + rand() * 0.0028) * size;
      blob(ctx, x, y, r, r * (0.8 + rand() * 0.4), fleck, 0.35 + rand() * 0.3);
    }
  }

  // a bindi: a crisp dot on the brow midline, a little above the eyes
  const bindi = BINDI_INK[makeup.bindi];
  if (bindi) {
    const x = (lEye[0] + rEye[0]) / 2;
    const y = (lEye[1] + rEye[1]) / 2 - 0.06;
    ctx.fillStyle = bindi;
    ctx.beginPath();
    ctx.arc(x * SIZE, y * SIZE, 0.0085 * SIZE, 0, Math.PI * 2);
    ctx.fill();
  }

  // highlighter: cheekbone tops, nose bridge, cupid's bow and brow bone
  const glow = isColor(makeup.highlight)
    ? makeup.highlight
    : HIGHLIGHTERS.find((h) => h.id === makeup.highlight)?.swatch;
  if (makeup.highlight !== "none" && glow) {
    const g = hexRgb(glow);
    const hs = makeup.highlightStyle;
    // glazed: everything brighter and broader, a wet sheen over the whole face
    const k = hs === "glazed" ? 1.4 : 1;
    // the glow shapes, broad and soft-edged (a thin or flat streak reads as
    // a scratch or a band), faded off the sides of the face
    const layer = sideFaded((c) => {
      for (const ch of [lCheek, rCheek]) {
        const out = ch[0] > 0.5 ? 1 : -1;
        if (hs === "beam")
          blob(
            c,
            ch[0] + out * 0.01,
            ch[1] - 0.05,
            0.13,
            0.05,
            g,
            0.7,
            -out * 0.3,
          );
        else
          blob(
            c,
            ch[0] - out * 0.01,
            ch[1] - 0.05,
            0.11,
            0.055,
            g,
            0.7 * k,
            -out * 0.3,
          );
        // inner glow: a lit inner eye corner
        if (hs === "inner-glow") {
          const [ix, iy] = out > 0 ? marks.rLidUpper[0] : marks.lLidUpper[0];
          blob(c, ix - out * 0.004, iy + 0.004, 0.018, 0.014, g, 1);
        }
      }
      if (hs !== "beam") {
        blob(c, noseTip[0], noseTip[1] - 0.085, 0.024, 0.09, g, 0.65 * k);
        const mx = (mouthL[0] + mouthR[0]) / 2;
        blob(c, mx, mouthL[1] - 0.035, 0.014, 0.007, g, 0.9);
      }
      if (hs === "glazed") {
        blob(c, 0.5, 0.2, 0.17, 0.08, g, 0.65);
        blob(c, 0.5, 0.73, 0.05, 0.03, g, 0.75);
      }
    });
    // highlighter is light, not paint: screen it on so it glows on every
    // tone, then a touch of the pearl's own color for its tint
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.32;
    ctx.drawImage(layer, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.08;
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  // aegyo sal: the soft puff under the eye lit up, with its crease below
  if (makeup.aegyoSal !== "none") {
    const defined = makeup.aegyoSal === "defined";
    const puff = mixRgb(skin, [255, 240, 232], defined ? 0.5 : 0.35);
    const crease = skin.map((v) => v * (defined ? 0.78 : 0.86));
    ctx.save();
    ctx.lineCap = "round";
    for (const lid of [marks.lLidLower, marks.rLidLower]) {
      const below = (d: number) =>
        lid.map(([x, y]): [number, number] => [x, y + d]);
      ctx.filter = "blur(4px)";
      ctx.strokeStyle = rgba(puff, defined ? 0.8 : 0.6);
      ctx.lineWidth = (defined ? 0.016 : 0.013) * SIZE;
      path(ctx, below(0.012));
      ctx.stroke();
      ctx.filter = "blur(2px)";
      ctx.strokeStyle = rgba(crease, defined ? 0.45 : 0.3);
      ctx.lineWidth = 0.004 * SIZE;
      path(ctx, below(0.024));
      ctx.stroke();
    }
    ctx.restore();
  }

  const shadowStyle =
    decodeFace(look.face)?.eyeShape === "monolid"
      ? creaseless(makeup.shadowStyle)
      : makeup.shadowStyle;
  paintShadow(ctx, marks.lLidUpper, look.shadow, shadowStyle);
  paintShadow(ctx, marks.rLidUpper, look.shadow, shadowStyle);
  if (shadowStyle !== "none") {
    // lower lash line smudge
    ctx.save();
    ctx.filter = "blur(2px)";
    ctx.strokeStyle = rgba(
      hexRgb(look.shadow).map((v) => v * 0.7),
      0.25,
    );
    ctx.lineWidth = 0.004 * SIZE;
    for (const lid of [marks.lLidLower, marks.rLidLower]) {
      path(ctx, lid);
      ctx.stroke();
    }
    ctx.restore();
  }
  // the lash line on every face: dense lash roots darken the upper lid's
  // edge, which the lash card, foreshortened from the front, can't show
  const lashInk = hexRgb(
    isColor(makeup.lashColor)
      ? makeup.lashColor
      : (LASH_COLORS.find((c) => c.id === makeup.lashColor)?.swatch ??
          "#0d0609"),
  );
  const linerInk = hexRgb(
    isColor(makeup.linerColor)
      ? makeup.linerColor
      : (LINER_COLORS.find((c) => c.id === makeup.linerColor)?.swatch ??
          "#0e060a"),
  );
  // (lighter with no liner, so a bare eye does not read as lined)
  ctx.save();
  ctx.filter = "blur(1.5px)";
  ctx.strokeStyle = rgba(lashInk, makeup.liner === "none" ? 0.3 : 0.55);
  ctx.lineWidth = (makeup.liner === "none" ? 0.0025 : 0.0035) * SIZE;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const lid of [marks.lLidUpper, marks.rLidUpper]) {
    path(ctx, lid);
    ctx.stroke();
  }
  ctx.restore();
  paintLiner(ctx, marks.lLidUpper, marks.lLidLower, makeup.liner, linerInk);
  paintLiner(ctx, marks.rLidUpper, marks.rLidLower, makeup.liner, linerInk);
  const { lowerLiner } = makeup;
  paintLowerLiner(ctx, marks.lLidUpper, marks.lLidLower, lowerLiner, linerInk);
  paintLowerLiner(ctx, marks.rLidUpper, marks.rLidLower, lowerLiner, linerInk);
  paintLowerLashes(ctx, marks.lLidLower, makeup.lowerLashes, lashInk);
  paintLowerLashes(ctx, marks.rLidLower, makeup.lowerLashes, lashInk);

  let seed = 1234;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const browInk = browColor(look);
  const brow = tunedBrow(BROW_DESIGNS[look.brows], browTuneOf(look));
  paintBrow(ctx, marks.lLidUpper, brow, rand, skin, browInk);
  paintBrow(ctx, marks.rLidUpper, brow, rand, skin, browInk);
  paintScar(ctx, marks, skin, makeup, brow);

  paintSkinMarks(ctx, marks, skin, makeup);

  paintLips(ctx, img, look, makeup, marks);
  // facial hair: short strokes in the hair color, a shade deeper
  const hairs = beardStrokes(look.beard ?? "none", marks);
  if (hairs.length) {
    const ink = hexRgb(look.hairColor).map((v) => v * 0.8);
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineWidth = 1.3;
    for (const h of hairs) {
      ctx.strokeStyle = rgba(ink, h.alpha);
      ctx.beginPath();
      ctx.moveTo(h.x * SIZE, h.y * SIZE);
      ctx.lineTo(
        (h.x + Math.cos(h.angle) * h.len) * SIZE,
        (h.y + Math.sin(h.angle) * h.len) * SIZE,
      );
      ctx.stroke();
    }
    ctx.restore();
  }
  // lEye and rEye are read above; these no-ops only mark them used here (no
  // paint is held back from the eye openings: the eyeballs sit in front of them)
  void lEye;
  void rEye;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.anisotropy = 8;
  return tex;
}

/** An iris texture's key: its pattern and eye color. */
const irisKey = (color: string, pattern: IrisPattern) => `${pattern}|${color}`;

/** Textured irises still loading their image, by texture: see `irisReady`. */
const irisLoads = new WeakMap<THREE.Texture, Promise<void>>();

// iris textures by "<pattern>|<color>"; 12 idle ones are kept
const irises = new RefCache<
  THREE.Texture,
  { color: string; pattern: IrisPattern }
>(
  (_key, { color, pattern }) =>
    pattern === "painted" ? paintIris(color) : texturedIris(pattern, color),
  (t) => t.dispose(),
  12,
);

/** The iris texture for an eye color and pattern, shared; pair with
 * `releaseIris`. A textured one starts as the painted iris and swaps in its
 * image once loaded: await `irisReady` to redraw then. */
export function acquireIris(
  color: string,
  pattern: IrisPattern = "painted",
): THREE.Texture {
  return irises.acquire(irisKey(color, pattern), { color, pattern });
}

/** Gives back one `acquireIris` (same color and pattern). */
export function releaseIris(
  color: string,
  pattern: IrisPattern = "painted",
): void {
  irises.release(irisKey(color, pattern));
}

/** Resolves when an iris texture shows its final pixels (at once for the
 * painted iris, or once a textured one's image has loaded and been tinted). */
export function irisReady(texture: THREE.Texture): Promise<void> {
  return irisLoads.get(texture) ?? Promise.resolve();
}

/** A MakeHuman iris pattern (public/models/doll/textures/iris/<id>.webp, built
 * by scripts/assets/mh-irises.mjs) in an eye color: the painted iris as a
 * placeholder, the image drawn over it on load, then tinted toward the color
 * (`tintIris`; the natural color leaves it as shipped). A failed load keeps
 * the painted iris. */
function texturedIris(pattern: IrisPattern, color: string): THREE.Texture {
  const tex = paintIris(color);
  const canvas = tex.image;
  if (!(canvas instanceof HTMLCanvasElement)) return tex;
  irisLoads.set(
    tex,
    new Promise<void>((resolve) => {
      const img = new Image();
      img.onload = () => {
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          if (color.toLowerCase() !== IRIS_NATURAL_COLOR) {
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
            tintIris(pixels.data, canvas.width, hexRgb(color), IRIS_R, PUPIL_R);
            ctx.putImageData(pixels, 0, 0);
          }
          tex.needsUpdate = true;
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = `/models/doll/textures/iris/${pattern}.webp`;
    }),
  );
  return tex;
}

/** The lash looks painted on the card (the mesh looks have no texture). */
type CardLash = Exclude<Makeup["lashes"], MeshLashId>;

// lash card textures by style (all of them are kept)
const lashTextures = new RefCache<THREE.Texture, CardLash>(
  (_key, style) => paintLashes(style),
  (t) => t.dispose(),
  LASHES.length,
);

/** The lash card texture for a lash style, shared by every doll wearing it;
 * pair with `releaseLashes`. */
export function acquireLashes(style: CardLash): THREE.Texture {
  return lashTextures.acquire(style, style);
}

/** Gives back one `acquireLashes`. */
export function releaseLashes(style: CardLash): void {
  lashTextures.release(style);
}

/** The painted iris's and pupil's radii, in UVs from the texture's center
 * (the doll's eye shader widens the pupil by remapping inside the iris). */
export const IRIS_R = 0.27;
export const PUPIL_R = 0.085;

/** A 512 px sclera, iris (radial fibers, limbal darkening) and pupil for the
 * eyeballs' front planar UV, in `color`, with two small catchlights. */
function paintIris(color: string) {
  const S = 512;
  const { canvas, ctx } = makeCanvas(S, S);
  ctx.fillStyle = "#f4ece8";
  ctx.fillRect(0, 0, S, S);
  const c = S / 2;
  const iris = hexRgb(color);
  const g = ctx.createRadialGradient(c, c, 0, c, c, S * IRIS_R);
  g.addColorStop(0, rgba(mixRgb(iris, [255, 210, 120], 0.35)));
  g.addColorStop(0.55, rgba(iris));
  g.addColorStop(0.9, rgba(iris.map((v) => v * 0.55)));
  g.addColorStop(1, "rgba(20,10,8,1)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, S * IRIS_R, 0, Math.PI * 2);
  ctx.fill();
  // Irregular radial fibers and crypts rather than a flat colored disk.
  let seed = 37;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 420; i++) {
    const a = ((i + random() * 0.7) / 420) * Math.PI * 2;
    const inner = S * (0.085 + random() * 0.045);
    const outer = S * (0.19 + random() * 0.07);
    const bend = (random() - 0.5) * 0.08;
    ctx.strokeStyle = rgba(
      random() < 0.5
        ? mixRgb(iris, [222, 186, 120], 0.35)
        : iris.map((v) => v * 0.45),
      0.25 + random() * 0.35,
    );
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * inner, c + Math.sin(a) * inner);
    ctx.quadraticCurveTo(
      c + Math.cos(a + bend) * (inner + outer) * 0.5,
      c + Math.sin(a + bend) * (inner + outer) * 0.5,
      c + Math.cos(a) * outer,
      c + Math.sin(a) * outer,
    );
    ctx.stroke();
  }
  ctx.fillStyle = "#070304";
  ctx.beginPath();
  ctx.arc(c, c, S * PUPIL_R, 0, Math.PI * 2);
  ctx.fill();
  // A soft upper shadow seats the iris under the lid. The cornea adds the
  // actual environment reflection; keep painted catchlights small.
  const shade = ctx.createLinearGradient(0, S * 0.2, 0, S * 0.6);
  shade.addColorStop(0, "rgba(45,25,28,0.38)");
  shade.addColorStop(1, "rgba(45,25,28,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.arc(c - S * 0.06, c - S * 0.07, S * 0.018, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.beginPath();
  ctx.arc(c + S * 0.07, c + S * 0.06, S * 0.008, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  return tex;
}

// [strand count, length share of the card, root width px, strands a clump,
// extra length toward the outer corner] per lash style
const LASH: Record<CardLash, [number, number, number, number, number]> = {
  natural: [120, 0.62, 2.0, 4, 0],
  wispy: [70, 0.7, 1.6, 3, 0.1],
  full: [200, 0.7, 2.6, 5, 0],
  doll: [150, 0.85, 2.4, 4, 0],
  cat: [130, 0.58, 2.0, 4, 0.55],
  spiky: [60, 0.8, 3.0, 6, 0],
};

/** Lash strands: roots at the bottom of the card, tips at the top. */
function paintLashes(style: CardLash) {
  const W = 512,
    H = 64;
  const [count, share, rootWidth, perClump, flick] = LASH[style];
  const { canvas, ctx } = makeCanvas(W, H);
  ctx.clearRect(0, 0, W, H);
  // white strands: the lash material's color is the mascara
  ctx.fillStyle = "#ffffff";
  let seed = 77;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // real lashes: dense at the root, tapering to fine tips, gathered into
  // little clumps rather than combed evenly. The card itself (build_doll.py's
  // add_lashes) is short at the inner corner and long at the outer, so the
  // strands only vary a little around most of the card's length; two cards,
  // offset half a strand, fill each other's gaps (x grows to the outer corner)
  for (let i = 0; i < count; i++) {
    const u = (i + rand() * 0.8) / count;
    const x = u * W;
    const len = Math.min(H, H * (share + 0.33 * rand()) * (1 + flick * u));
    // the clump's middle strand: 1.5 for natural, as before lash styles
    const clump = Math.floor(i / perClump) * perClump + (perClump - 1) / 2;
    const tipX = x + (clump * (W / count) - x) * 0.6 + (u - 0.25) * 26;
    const tipY = H - len * (0.85 + rand() * 0.15);
    // far wider than a real lash: on screen the card shrinks about 2x, and a
    // strand under a texel wide averages away below the alpha test
    const root = rootWidth + rand() * 1.0;
    // a tapered curve: the root's width narrowing to a point at the tip
    ctx.beginPath();
    ctx.moveTo(x - root, H);
    ctx.quadraticCurveTo(
      x - root * 0.8 + (tipX - x) * 0.2,
      H - len * 0.55,
      tipX,
      tipY,
    );
    ctx.quadraticCurveTo(
      x + root * 0.8 + (tipX - x) * 0.25,
      H - len * 0.5,
      x + root,
      H,
    );
    ctx.closePath();
    ctx.fill();
  }
  // the lash line itself: a solid 3 px band at the roots (white like the
  // strands; the material's mascara color tints it)
  ctx.fillRect(0, H - 3, W, 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  // the curled cards are mostly seen at a slant: without anisotropy the
  // strands blur along the card into a gray smear
  tex.anisotropy = 8;
  return tex;
}
