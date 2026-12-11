// The closet's fabrics as three.js textures (catalog: src/game/fabrics.ts).
// File fabrics load their grey color map and normal map from
// public/textures/fabrics/; the rest are painted here on a canvas, in greys
// so the garment's dye sets the hue. Each fabric is built once and shared by
// every doll; materials never dispose them.
import * as THREE from "three";
import { fabric } from "../../../game/fabrics.ts";

/** What a cloth material needs from a fabric. */
export interface FabricMaps {
  readonly map: THREE.Texture;
  readonly normalMap: THREE.Texture | null;
  readonly feel: { roughness: number; metalness?: number } | null;
}

const SIZE = 256;
const cache = new Map<string, FabricMaps>();
const loader = new THREE.TextureLoader();

/** A tiling texture; flipY off to match glTF's UVs, like the garments' own. */
function tiled(texture: THREE.Texture, repeat: number, srgb: boolean) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.flipY = false;
  texture.anisotropy = 4;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Runs `draw` at the nine wrapped offsets, so what crosses an edge tiles. */
function wrapped(draw: (dx: number, dy: number) => void) {
  for (const dx of [-SIZE, 0, SIZE])
    for (const dy of [-SIZE, 0, SIZE]) draw(dx, dy);
}

/** A tiny deterministic random source, so a pattern is the same everywhere. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const grey = (v: number) => `rgb(${v},${v},${v})`;

/** Paints one drawn fabric: pale cloth with its pattern in darker grey. */
function paint(id: string, ctx: CanvasRenderingContext2D) {
  const n = SIZE;
  ctx.fillStyle = grey(235);
  ctx.fillRect(0, 0, n, n);
  const rand = rng(id.length * 7919 + id.charCodeAt(0));
  switch (id) {
    case "satin":
      // a fine diagonal twill and a soft sheen band
      ctx.strokeStyle = grey(222);
      ctx.lineWidth = 1;
      for (let i = -n; i < n * 2; i += 3) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + n, n);
        ctx.stroke();
      }
      break;
    case "corduroy":
      for (let x = 0; x < n; x += 16) {
        ctx.fillStyle = grey(250);
        ctx.fillRect(x, 0, 11, n);
        ctx.fillStyle = grey(170);
        ctx.fillRect(x + 11, 0, 5, n);
      }
      break;
    case "lace":
      // scalloped rings in a net
      ctx.fillStyle = grey(120);
      ctx.fillRect(0, 0, n, n);
      ctx.strokeStyle = grey(250);
      ctx.lineWidth = 5;
      for (let y = 0; y <= n; y += 32)
        for (let x = 0; x <= n; x += 32) {
          ctx.beginPath();
          ctx.arc(x + ((y / 32) % 2) * 16, y, 13, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = grey(250);
          ctx.fillRect(x + ((y / 32) % 2) * 16 - 3, y - 3, 6, 6);
        }
      break;
    case "plaid":
      // wide soft bands both ways, thin dark lines between: a tartan check
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = grey(70);
      for (const [at, w] of [
        [0, 56],
        [96, 24],
        [160, 8],
      ] as const) {
        ctx.fillRect(at, 0, w, n);
        ctx.fillRect(0, at, n, w);
      }
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = grey(60);
      for (const at of [84, 150, 176]) {
        ctx.fillRect(at, 0, 2, n);
        ctx.fillRect(0, at, n, 2);
      }
      ctx.globalAlpha = 1;
      break;
    case "stripes":
      ctx.fillStyle = grey(110);
      for (let y = 0; y < n; y += 32) ctx.fillRect(0, y, n, 14);
      break;
    case "polka":
      ctx.fillStyle = grey(105);
      for (let y = 0; y < n; y += 64)
        for (let x = 0; x < n; x += 64) {
          ctx.beginPath();
          ctx.arc(x + 16 + ((y / 64) % 2) * 32, y + 16, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    case "gingham":
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = grey(60);
      for (let i = 0; i < n; i += 64) {
        ctx.fillRect(i, 0, 32, n);
        ctx.fillRect(0, i, n, 32);
      }
      ctx.globalAlpha = 1;
      break;
    case "camo":
      ctx.fillStyle = grey(235);
      ctx.fillRect(0, 0, n, n);
      for (const tone of [175, 125, 70])
        for (let i = 0; i < 9; i++) {
          const cx = rand() * n;
          const cy = rand() * n;
          const r = 22 + rand() * 30;
          const sx = 0.6 + rand() * 1.1;
          ctx.fillStyle = grey(tone);
          wrapped((dx, dy) => {
            ctx.beginPath();
            ctx.ellipse(
              cx + dx,
              cy + dy,
              r * sx,
              r,
              rand() * 3,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          });
        }
      break;
    case "tiedye":
      // rings spreading from a few knots
      for (let k = 0; k < 3; k++) {
        const cx = rand() * n;
        const cy = rand() * n;
        wrapped((dx, dy) => {
          for (let r = 150; r > 0; r -= 12) {
            ctx.fillStyle = grey(r % 24 === 0 ? 235 : 110 + (r % 60));
            ctx.beginPath();
            ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }
      break;
    case "houndstooth":
      // dark and light twill squares, each with its pointed teeth
      ctx.fillStyle = grey(95);
      for (let y = 0; y < n; y += 32)
        for (let x = 0; x < n; x += 32) {
          if ((x / 32 + y / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
          ctx.fillStyle = (x / 32 + y / 32) % 2 === 0 ? grey(235) : grey(95);
          ctx.beginPath();
          ctx.moveTo(x + 32, y + 16);
          ctx.lineTo(x + 48, y + 8);
          ctx.lineTo(x + 32, y + 32);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = grey(95);
        }
      break;
    case "floral":
      for (let i = 0; i < 6; i++) {
        const cx = rand() * n;
        const cy = rand() * n;
        wrapped((dx, dy) => {
          ctx.fillStyle = grey(120);
          for (let p = 0; p < 6; p++) {
            ctx.beginPath();
            ctx.ellipse(
              cx + dx + Math.cos((p * Math.PI) / 3) * 13,
              cy + dy + Math.sin((p * Math.PI) / 3) * 13,
              12,
              8,
              (p * Math.PI) / 3,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
          ctx.fillStyle = grey(250);
          ctx.beginPath();
          ctx.arc(cx + dx, cy + dy, 6, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      break;
  }
}

/** The textures for a fabric id, or null for an unknown id. */
export function fabricMaps(id: string | undefined): FabricMaps | null {
  const entry = fabric(id);
  if (!entry) return null;
  const hit = cache.get(entry.id);
  if (hit) return hit;
  let map: THREE.Texture;
  let normalMap: THREE.Texture | null = null;
  if (entry.kind === "file") {
    const base = `/textures/fabrics/${entry.id}`;
    map = tiled(loader.load(`${base}.webp`), entry.repeat, true);
    normalMap = tiled(loader.load(`${base}_n.webp`), entry.repeat, false);
  } else {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext("2d");
    if (ctx) paint(entry.id, ctx);
    map = tiled(new THREE.CanvasTexture(canvas), entry.repeat, true);
  }
  const made = { map, normalMap, feel: entry.feel ?? null };
  cache.set(entry.id, made);
  return made;
}
