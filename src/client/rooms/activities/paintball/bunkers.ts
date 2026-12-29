// Splat City's bunkers: real speedball bunkers are inflatable vinyl, so each
// keeps its shape (a snake is a long tube, a can a squat drum, a temple a
// pyramid) and gets a vinyl look: a slightly glossy skin in two-tone panels
// with welded seams, a maker's badge, dirt and old paint marks on the lower
// third, and a flat ground-tie skirt round the base. The panels, seams, dirt
// and marks are painted into one small canvas texture per palette and shape
// (cached, shared by every bunker of that palette). Shapes come from
// `BUNKERS` in game/minigames/paintball.ts, which also holds the collision boxes, so
// only the look lives here. Built once in `useMemo` by Paintball.tsx.

import * as THREE from "three";
import { BUNKERS, type Bunker } from "../../../../game/minigames/paintball.ts";
import { seeded } from "../../shops/food/real/kit.ts";
import { Batch } from "../../shared/batch.ts";
import { canvasTex } from "../../shared/materials.ts";
import { drawSplat } from "./splat.ts";

/** A bunker's two vinyl colors. */
type Palette = { readonly main: string; readonly accent: string };

/** The vinyl colors, in the order the bunkers cycle through them. */
const PALETTES: readonly Palette[] = [
  { main: "#e63946", accent: "#e6e1d4" },
  { main: "#2e7dff", accent: "#ffd84f" },
  { main: "#ffd84f", accent: "#26272c" },
  { main: "#2fbf71", accent: "#e6e1d4" },
];

/** Paint marks on the vinyl: mostly pale orange, yellow and green. */
const MARKS = [
  "#f3b27a",
  "#efd966",
  "#8fcf78",
  "#f3b27a",
  "#efd966",
  "#e9e1c8",
];
/** Texture size in pixels (square). */
const SIZE = 512;
/** Weld-seam and stitch line colors. */
const SEAM = "rgba(18,16,22,0.55)";
const STITCH = "rgba(255,255,255,0.28)";
/** The skirt's dark vinyl. */
const SKIRT = new THREE.MeshStandardMaterial({
  color: "#2b2c32",
  roughness: 0.85,
  metalness: 0,
});

/** Which shape a texture or skin is for. */
type Kind = "can" | "temple" | "snake";
type Ctx = CanvasRenderingContext2D;

/** A welded seam: a dark line with a pale stitch line beside it. */
function seam(ctx: Ctx, x0: number, y0: number, x1: number, y1: number) {
  ctx.lineCap = "butt";
  ctx.strokeStyle = SEAM;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  ctx.strokeStyle = STITCH;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + 3, y0 + 2);
  ctx.lineTo(x1 + 3, y1 + 2);
  ctx.stroke();
}

/** The maker's badge, centered on (x, y), turned by `turn` radians. The maker
 * is made up. */
function badge(ctx: Ctx, x: number, y: number, w: number, turn: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  const h = w * 0.36;
  ctx.fillStyle = "rgba(246,243,234,0.94)";
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, h * 0.3);
  ctx.fill();
  // a drop mark and the name
  ctx.fillStyle = "#c8302e";
  ctx.beginPath();
  ctx.arc(-w * 0.36, h * 0.06, h * 0.22, 0, 7);
  ctx.moveTo(-w * 0.36 - h * 0.2, h * 0.02);
  ctx.lineTo(-w * 0.36, -h * 0.36);
  ctx.lineTo(-w * 0.36 + h * 0.2, h * 0.02);
  ctx.fill();
  ctx.fillStyle = "#26272c";
  ctx.font = `bold ${Math.round(h * 0.5)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("AIRFORM", w * 0.1, h * 0.04);
  ctx.restore();
}

/** Dirt and speckle inside the `area` rectangle, then old paint marks. The
 * dirt gradient runs from the floor up (`axis` "y", strongest at the bottom)
 * or across the area (`axis` "x", strongest down the middle); `place` picks
 * the random spots for grit and marks, biased by the caller toward the dirty
 * part. */
function weather(
  ctx: Ctx,
  rnd: () => number,
  area: { x: number; y: number; w: number; h: number },
  axis: "y" | "x",
  place: () => [number, number],
) {
  const { x, y, w, h } = area;
  const g =
    axis === "y"
      ? ctx.createLinearGradient(0, y + h, 0, y)
      : ctx.createLinearGradient(x, 0, x + w, 0);
  const peak = "rgba(86,62,38,0.8)";
  const mid = "rgba(86,62,38,0.4)";
  const none = "rgba(86,62,38,0)";
  if (axis === "y") {
    // from the floor up: heavy, fading out at the top of the lower third
    g.addColorStop(0, peak);
    g.addColorStop(0.5, mid);
    g.addColorStop(1, none);
  } else {
    // across the underside of the tube, fading toward its sides
    g.addColorStop(0, none);
    g.addColorStop(0.25, mid);
    g.addColorStop(0.5, peak);
    g.addColorStop(0.75, mid);
    g.addColorStop(1, none);
  }
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  // grit, thicker toward the dirty edge
  ctx.fillStyle = "rgba(60,44,28,0.45)";
  for (let k = 0; k < 220; k++) {
    const [px, py] = place();
    ctx.fillRect(px, py, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  // old paint marks
  for (let k = 0; k < 8; k++) {
    const color = MARKS[Math.floor(rnd() * MARKS.length)] ?? "#efd966";
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    const [px, py] = place();
    drawSplat(ctx, px, py, 6 + rnd() * 8, rnd);
  }
}

/** Where the profile's wall starts and its shoulder begins, as fractions of
 * the arc length (the lathe's v), for the can's texture. */
type CanProfile = { points: THREE.Vector2[]; wall: number; shoulder: number };

/** The can's height in meters. */
const CAN_H = 1.6;

/** The can's lathe profile (rolled bottom edge, bulging wall, shoulder, top) for a radius, as spaced points from the bottom rim to the middle of the top. */
function canProfile(radius: number): CanProfile {
  const R = radius;
  const path = new THREE.Path();
  path.moveTo(R * 0.96, 0);
  path.quadraticCurveTo(R, 0.01, R, 0.14); // a rolled bottom edge
  path.quadraticCurveTo(R * 1.07, CAN_H / 2, R, CAN_H - 0.2); // the bulging wall
  path.quadraticCurveTo(R, CAN_H, R * 0.8, CAN_H - 0.02); // the shoulder
  path.lineTo(0, CAN_H); // the top
  const total = path.getLength();
  const [a, b] = path.curves;
  const roll = a ? a.getLength() : 0;
  const wall = b ? b.getLength() : 0;
  return {
    points: path.getSpacedPoints(44),
    wall: roll / total,
    shoulder: (roll + wall) / total,
  };
}

/** The snake tube's radius in meters (0.84 m high). */
const TUBE_R = 0.42;

/** The snake's tube profile (bottom end cap, body, top end cap), with the
 * caps' share of the arc length each. */
function tubeProfile(length: number) {
  const half = (length - 2 * TUBE_R) / 2;
  const path = new THREE.Path();
  path.moveTo(0, -half - TUBE_R);
  path.absarc(0, -half, TUBE_R, -Math.PI / 2, 0, false);
  path.lineTo(TUBE_R, half);
  path.absarc(0, half, TUBE_R, 0, Math.PI / 2, false);
  const total = path.getLength();
  return {
    points: path.getSpacedPoints(56),
    cap: ((Math.PI / 2) * TUBE_R) / total,
  };
}

/** Vinyl textures by shape, color and length, shared by every bunker that uses them (never disposed). */
const textures = new Map<string, THREE.CanvasTexture>();

/** The vinyl texture for one shape in one palette, drawn once. `u` runs round
 * the bunker, `v` up it (the can and temple) or along it (the snake). */
function vinyl(kind: Kind, p: Palette, length: number): THREE.CanvasTexture {
  const key = `${kind}${p.main}${length}`;
  const cached = textures.get(key);
  if (cached) return cached;
  const W = SIZE;
  const H = SIZE;
  const rnd = seeded(kind.length * 977 + p.main.charCodeAt(1) * 31);
  const tex = canvasTex(W, H, (ctx) => {
    if (kind === "can") {
      // every can is 1.2 m wide (radius 0.6), so the texture is laid out for that radius
      const prof = canProfile(0.6);
      const wallTop = H * (1 - prof.shoulder); // canvas y where the wall ends
      const wallBot = H * (1 - prof.wall); // ... and where it starts
      // the cap and shoulder, then six alternating wall panels
      ctx.fillStyle = p.main;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? p.accent : p.main;
        ctx.fillRect((i * W) / 6, wallTop, W / 6 + 1, wallBot - wallTop);
      }
      for (let i = 0; i < 6; i++)
        seam(ctx, (i * W) / 6, wallTop, (i * W) / 6, wallBot);
      seam(ctx, 0, wallTop, W, wallTop);
      seam(ctx, 0, wallBot, W, wallBot);
      seam(ctx, 0, (wallTop + wallBot) / 2, W, (wallTop + wallBot) / 2);
      seam(ctx, 0, wallTop * 0.5, W, wallTop * 0.5); // the top's ring seam
      const low = wallBot - (wallBot - wallTop) * 0.34;
      weather(ctx, rnd, { x: 0, y: low, w: W, h: wallBot - low }, "y", () => [
        rnd() * W,
        wallBot - rnd() * rnd() * (wallBot - low),
      ]);
      badge(ctx, W * 0.5, (wallTop + wallBot) * 0.5 + 40, 120, 0);
    } else if (kind === "temple") {
      // four faces, each a triangle in uv: base corners at the rectangle's
      // bottom, apex at its top middle
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? p.accent : p.main;
        ctx.fillRect((i * W) / 4, 0, W / 4 + 1, H);
      }
      for (let i = 0; i < 4; i++) {
        seam(ctx, (i * W) / 4, H, ((i + 0.5) * W) / 4, 0);
        seam(ctx, ((i + 1) * W) / 4, H, ((i + 0.5) * W) / 4, 0);
      }
      seam(ctx, 0, H * 0.45, W, H * 0.45);
      weather(ctx, rnd, { x: 0, y: H * 0.68, w: W, h: H * 0.32 }, "y", () => {
        const face = Math.floor(rnd() * 4);
        const y = H - rnd() * rnd() * H * 0.3;
        const spread = (1 - (H - y) / H) * 0.5;
        return [((face + 0.5 + (rnd() - 0.5) * spread * 1.6) * W) / 4, y];
      });
      badge(ctx, W * 0.125, H * 0.7, 80, 0);
    } else {
      // the snake: bands along its length (v up the canvas), welded rings
      const prof = tubeProfile(length);
      const bands = [0, prof.cap];
      const body = 1 - 2 * prof.cap;
      for (let k = 1; k <= 5; k++) bands.push(prof.cap + (body * k) / 5);
      bands.push(1);
      for (let k = 0; k + 1 < bands.length; k++) {
        const v0 = bands[k] ?? 0;
        const v1 = bands[k + 1] ?? 1;
        // the two ends and every other body band take the accent color
        ctx.fillStyle = k % 2 === 0 ? p.accent : p.main;
        ctx.fillRect(0, H * (1 - v1), W, H * (v1 - v0) + 1);
        if (k > 0) seam(ctx, 0, H * (1 - v0), W, H * (1 - v0));
      }
      seam(ctx, W * 0.25, 0, W * 0.25, H);
      seam(ctx, W * 0.75, 0, W * 0.75, H);
      weather(ctx, rnd, { x: W * 0.5, y: 0, w: W * 0.5, h: H }, "x", () => [
        W * (0.52 + rnd() * 0.44),
        rnd() * H,
      ]);
      badge(ctx, W * 0.5, H * 0.5, 190, -Math.PI / 2);
    }
  });
  textures.set(key, tex);
  return tex;
}

/** Vinyl materials, cached like the textures. */
const skins = new Map<string, THREE.MeshStandardMaterial>();

/** The vinyl skin of one shape in one palette: slightly glossy. */
function skin(kind: Kind, p: Palette, length = 0) {
  const key = `${kind}${p.main}${length}`;
  const cached = skins.get(key);
  if (cached) return cached;
  const m = new THREE.MeshStandardMaterial({
    map: vinyl(kind, p, length),
    roughness: 0.4,
    metalness: 0,
  });
  skins.set(key, m);
  return m;
}

/** One bunker, posed on the floor from its collision box: `i` picks the palette (cycling) and the temple's turn, `rnd` the can's random turn. */
function bunker(c: Bunker, i: number, rnd: () => number): THREE.Mesh {
  const w = c.x1 - c.x0;
  const d = c.z1 - c.z0;
  const cx = (c.x0 + c.x1) / 2;
  const cz = (c.z0 + c.z1) / 2;
  const p = PALETTES[i % PALETTES.length] ?? PALETTES[0];
  if (!p) throw new Error("bunkers: no palettes");
  if (c.shape === "snake") {
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(tubeProfile(w).points, 28),
      skin("snake", p, w),
    );
    mesh.position.set(cx, TUBE_R, cz);
    // lying along x, its badge turned to face the player (+z)
    mesh.rotation.set(0, Math.PI, Math.PI / 2);
    mesh.scale.set(1, 1, d / (2 * TUBE_R));
    return mesh;
  }
  if (c.shape === "can") {
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(canProfile(w / 2).points, 24),
      skin("can", p),
    );
    mesh.position.set(cx, 0, cz);
    mesh.rotation.y = Math.PI + (rnd() - 0.5) * 1.2;
    return mesh;
  }
  const mesh = new THREE.Mesh(
    new THREE.ConeGeometry(w * 0.7, 1.7, 4, 1, true),
    skin("temple", p),
  );
  mesh.position.set(cx, 0.85, cz);
  mesh.rotation.y = Math.PI / 4 + (i % 2) * Math.PI;
  return mesh;
}

/** All the bunkers and their ground-tie skirts (merged into one batch), as one group. */
export function buildBunkers(): THREE.Group {
  const group = new THREE.Group();
  const rnd = seeded(5521);
  const skirts = new Batch();
  BUNKERS.forEach((c, i) => {
    group.add(bunker(c, i, rnd));
    const w = c.x1 - c.x0;
    const d = c.z1 - c.z0;
    const cx = (c.x0 + c.x1) / 2;
    const cz = (c.z0 + c.z1) / 2;
    // the flat vinyl flap each bunker is tied down by
    if (c.shape === "can")
      skirts.add(
        new THREE.CylinderGeometry(w / 2 + 0.16, w / 2 + 0.16, 0.03, 28),
        SKIRT,
        {
          position: [cx, 0.015, cz],
        },
      );
    else if (c.shape === "snake")
      skirts.add(new THREE.BoxGeometry(w + 0.1, 0.03, d + 0.3), SKIRT, {
        position: [cx, 0.015, cz],
      });
    else
      skirts.add(
        new THREE.BoxGeometry(w * 0.99 + 0.4, 0.03, d * 0.99 + 0.4),
        SKIRT,
        {
          position: [cx, 0.015, cz],
        },
      );
  });
  group.add(skirts.build());
  return group;
}
