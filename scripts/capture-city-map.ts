// Captures an orthographic top-down "satellite" render of the real 3D city
// from a running Vite dev server, stitching streamed tiles into a fast
// overview WebP and high-detail zoom tiles under `public/map/`.
//
// Usage:
//   node --experimental-strip-types scripts/capture-city-map.ts --url http://127.0.0.1:5197 [--only "0,0;1,1"]
//
// Flags: --url is the dev server (default http://127.0.0.1:5197); --only is a
// `;`-separated list of `col,row` tiles to recapture (no overview is rebuilt then).
// Outputs: public/map/tiles/<col>-<row>.webp and public/map/city-sat-overview.webp.
// Needs the dev-only `window.__dd` handle (scene, renderer, THREE, player).

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";
import sharp, { type OverlayOptions } from "sharp";
import { CITY_BOUNDS } from "../src/game/city/layout.ts";

// Minimal structural types for the parts of three.js reached through `window.__dd`;
// the script runs in Node, so it cannot import the page's three.js types.
type VecLike = {
  x: number;
  y: number;
  set: (x: number, y: number, z?: number) => void;
  copy: (other: unknown) => void;
  clone: () => unknown;
};

type ShadowCam = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  near: number;
  far: number;
  updateProjectionMatrix: () => void;
};

type MaterialLike = {
  side?: number;
};

type ObjectLike = {
  visible: boolean;
  name?: string;
  isMesh?: boolean;
  isDirectionalLight?: boolean;
  castShadow?: boolean;
  material?: MaterialLike | MaterialLike[];
  position: VecLike;
  target?: { position: VecLike; updateMatrixWorld: () => void };
  shadow?: { camera?: ShadowCam };
  updateMatrixWorld: () => void;
};

type OrthoCam = {
  up: VecLike;
  position: VecLike;
  lookAt: (x: number, y: number, z: number) => void;
  updateMatrixWorld: () => void;
};

type SceneLike = {
  fog: unknown;
  traverse: (cb: (obj: ObjectLike) => void) => void;
};

type RendererLike = {
  info: { render: { triangles: number; calls: number } };
  domElement: HTMLCanvasElement;
  getSize: (target: VecLike) => void;
  setSize: (w: number, h: number, updateStyle?: boolean) => void;
  render: (scene: SceneLike, camera: OrthoCam) => void;
};

type DdHandle = {
  scene: SceneLike;
  gl: RendererLike;
  THREE: {
    FrontSide: number;
    DoubleSide: number;
    Vector2: new () => VecLike;
    OrthographicCamera: new (
      left: number,
      right: number,
      top: number,
      bottom: number,
      near: number,
      far: number,
    ) => OrthoCam;
  };
  player: {
    pos?: VecLike;
    walk?: { pos?: [number, number] };
    before?: { pos?: [number, number] };
  };
  get?: () => { camera?: OrthoCam };
};

declare global {
  interface Window {
    __dd?: DdHandle;
  }
}

// CLI flag parsing: `--url <base>` and `--only "c,r;c,r"` (tile subset).
const URL_ARG = process.argv.indexOf("--url");
const BASE_URL =
  URL_ARG >= 0 && process.argv[URL_ARG + 1]
    ? process.argv[URL_ARG + 1]
    : "http://127.0.0.1:5197";

const ONLY_ARG = process.argv.indexOf("--only");
const ONLY =
  ONLY_ARG >= 0 && process.argv[ONLY_ARG + 1]
    ? new Set(process.argv[ONLY_ARG + 1].split(";"))
    : null;

/** Start time, so `log` prints elapsed seconds. */
const T0 = Date.now();
const log = (msg: string) => {
  const s = ((Date.now() - T0) / 1000).toFixed(1);
  console.log(`[${s}s] ${msg}`);
};

// The city's world rectangle (meters), split into a COLS x ROWS grid of tiles.
const [X0, Z0] = CITY_BOUNDS[0];
const [X1, Z1] = CITY_BOUNDS[2];
const WORLD_W = X1 - X0; // 896 m
const WORLD_H = Z1 - Z0; // 704 m

const COLS = 4;
const ROWS = 4;
const TILE_W = 640;
const TILE_H = 504; // exact match to 224 / 176 ≈ 1.2727

const OUT_DIR = path.resolve("public/map");
const TILE_DIR = path.join(OUT_DIR, "tiles");

/** Resolves after `count` animation frames, so streamed chunks and shadows settle. */
const waitFrames = async (page: Page, count: number) => {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let left = n;
        const tick = () => {
          if (--left <= 0) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    count,
  );
};

/** Opens the city at a fixed afternoon hour on the low tier and waits until the
 * first frames render and the building chunks have streamed in (triangle count). */
async function loadCityAt(page: Page, cx: number, cz: number) {
  const url = `${BASE_URL}/?room=city&time=13:30&quality=low&at=${cx},${cz}`;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(
    () => {
      const dd = window.__dd;
      const canvas = document.querySelector("canvas");
      const frames = Number(canvas?.getAttribute("data-frames") ?? "0");
      return Boolean(
        dd?.scene && dd.gl && dd.THREE && dd.player && frames >= 3,
      );
    },
    null,
    { timeout: 120000 },
  );
  // Wait for RealBuildings chunks (textured roofs & facades) to finish loading
  await page
    .waitForFunction(
      () => (window.__dd?.gl.info.render.triangles ?? 0) >= 120000,
      null,
      { timeout: 35000 },
    )
    .catch(() => {});
  await waitFrames(page, 2);
}

/** Captures every tile, then stitches the overview. Per tile the page is made
 * map-like (no fog, sky, clouds; double-sided materials; a sun shadow camera
 * fitted to the tile), rendered with an orthographic top-down camera, and
 * everything is restored afterwards. */
async function main() {
  await mkdir(TILE_DIR, { recursive: true });

  console.log(`Launching Chromium to capture ${BASE_URL}...`);
  const browser = await chromium.launch({
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: TILE_W, height: TILE_H },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  let fatalError: string | null = null;
  page.on("pageerror", (err) => {
    console.error("[pageerror]", err.message);
    fatalError = err.message;
  });

  const tileBuffers: Buffer[][] = Array.from({ length: ROWS }, () => []);

  try {
    const tileWorldW = WORLD_W / COLS;
    const tileWorldH = WORLD_H / ROWS;

    let loaded = false;

    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (ONLY && !ONLY.has(`${col},${row}`)) continue;

        const minX = X0 + col * tileWorldW;
        const maxX = minX + tileWorldW;
        const minZ = Z0 + row * tileWorldH;
        const maxZ = minZ + tileWorldH;
        const cx = (minX + maxX) / 2;
        const cz = (minZ + maxZ) / 2;

        // First tile, or after a page error: (re)load the page; later tiles just teleport.
        if (!loaded || fatalError) {
          fatalError = null;
          log(`Loading city at (${cx},${cz})...`);
          await loadCityAt(page, cx, cz);
          loaded = true;
        } else {
          // Teleport player so CityScene streams full detail here
          await page.evaluate(
            ({ cx, cz }) => {
              const dd = window.__dd;
              if (!dd) return;
              const p = dd.player;
              p.pos?.set(cx, 0, cz);
              if (p.walk?.pos) {
                p.walk.pos[0] = cx;
                p.walk.pos[1] = cz;
              }
              if (p.before?.pos) {
                p.before.pos[0] = cx;
                p.before.pos[1] = cz;
              }
              const cam = dd.get?.().camera;
              if (cam) {
                cam.position.set(cx, 12, cz + 18);
                cam.lookAt(cx, 1, cz);
              }
            },
            { cx, cz },
          );
          await waitFrames(page, 2);
          await page
            .waitForFunction(
              () => {
                return (window.__dd?.gl.info.render.triangles ?? 0) >= 80000;
              },
              null,
              { timeout: 10000 },
            )
            .catch(() => {});
        }

        const result = await page.evaluate(
          ({ cx, cz, halfW, halfH, w, h }) => {
            const dd = window.__dd;
            if (!dd) {
              throw new Error("__dd handle missing during satellite capture");
            }
            const { scene, gl, THREE } = dd;

            const prevFog = scene.fog;
            scene.fog = null;

            const matResets: Array<() => void> = [];
            const seenMats = new Set<MaterialLike>();
            const hidden: ObjectLike[] = [];
            scene.traverse((obj) => {
              if (!obj.visible) return;
              const name = (obj.name ?? "").toLowerCase();
              if (
                name === "city-sky" ||
                name === "sky-dome" ||
                name.includes("cloud") ||
                name.includes("dust") ||
                name.includes("rain")
              ) {
                obj.visible = false;
                hidden.push(obj);
                return;
              }
              if (obj.isMesh && obj.material && !Array.isArray(obj.material)) {
                const m = obj.material;
                if (!seenMats.has(m) && m.side === THREE.FrontSide) {
                  seenMats.add(m);
                  const prevSide = m.side;
                  m.side = THREE.DoubleSide;
                  matResets.push(() => {
                    m.side = prevSide;
                  });
                }
              }
            });

            const sunResets: Array<() => void> = [];
            scene.traverse((obj) => {
              const cam = obj.shadow?.camera;
              const target = obj.target;
              if (obj.isDirectionalLight && obj.castShadow && cam && target) {
                const prev = {
                  l: cam.left,
                  r: cam.right,
                  t: cam.top,
                  b: cam.bottom,
                  near: cam.near,
                  far: cam.far,
                  pos: obj.position.clone(),
                  targetPos: target.position.clone(),
                };
                const range = Math.max(halfW, halfH) * 1.35;
                cam.left = -range;
                cam.right = range;
                cam.top = range;
                cam.bottom = -range;
                cam.near = 1;
                cam.far = 420;
                cam.updateProjectionMatrix();
                target.position.set(cx, 0, cz);
                target.updateMatrixWorld();
                obj.position.set(cx - 70, 160, cz - 50);
                obj.updateMatrixWorld();
                sunResets.push(() => {
                  cam.left = prev.l;
                  cam.right = prev.r;
                  cam.top = prev.t;
                  cam.bottom = prev.b;
                  cam.near = prev.near;
                  cam.far = prev.far;
                  cam.updateProjectionMatrix();
                  obj.position.copy(prev.pos);
                  target.position.copy(prev.targetPos);
                  obj.updateMatrixWorld();
                  target.updateMatrixWorld();
                });
              }
            });

            const ortho = new THREE.OrthographicCamera(
              -halfW,
              halfW,
              halfH,
              -halfH,
              20,
              300,
            );
            // Top-down view with north (-z) up the image.
            ortho.up.set(0, 0, -1);
            ortho.position.set(cx, 200, cz);
            ortho.lookAt(cx, 0, cz);
            ortho.updateMatrixWorld();

            const prevSize = new THREE.Vector2();
            gl.getSize(prevSize);
            try {
              gl.setSize(w, h, false);
              gl.render(scene, ortho);
              const tris = gl.info.render.triangles;
              const calls = gl.info.render.calls;
              const url = gl.domElement.toDataURL("image/png");
              return { url, tris, calls };
            } finally {
              gl.setSize(prevSize.x, prevSize.y, false);
              scene.fog = prevFog;
              for (const o of hidden) o.visible = true;
              for (const reset of matResets) reset();
              for (const reset of sunResets) reset();
            }
          },
          {
            cx,
            cz,
            halfW: tileWorldW / 2,
            halfH: tileWorldH / 2,
            w: TILE_W,
            h: TILE_H,
          },
        );

        const base64 = result.url.replace(/^data:image\/png;base64,/, "");
        const buf = Buffer.from(base64, "base64");
        tileBuffers[row][col] = buf;

        const tileOut = path.join(TILE_DIR, `${col}-${row}.webp`);
        const tileWebp = await sharp(buf).webp({ quality: 84 }).toBuffer();
        await writeFile(tileOut, tileWebp);
        log(
          `Tile (${col},${row}) (${cx},${cz}) | tris=${result.tris} calls=${result.calls} → ${(tileWebp.length / 1024).toFixed(1)} KB`,
        );

        // A near-empty WebP means the render came out blank (streaming failed).
        if (tileWebp.length < 3000) {
          throw new Error(
            `Tile (${col},${row}) looks blank (${tileWebp.length} bytes)`,
          );
        }
      }
    }

    // A partial recapture only refreshes tiles; the overview needs all of them.
    if (ONLY) return;

    const fullW = TILE_W * COLS;
    const fullH = TILE_H * ROWS;
    const composites: OverlayOptions[] = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const input = tileBuffers[row]?.[col];
        if (!input) continue;
        composites.push({
          input,
          left: col * TILE_W,
          top: row * TILE_H,
        });
      }
    }

    const fullPng = await sharp({
      create: {
        width: fullW,
        height: fullH,
        channels: 4,
        background: { r: 13, g: 43, b: 71, alpha: 1 },
      },
    })
      .composite(composites)
      .png()
      .toBuffer();

    const overviewBuf = await sharp(fullPng)
      .resize(1280, 1008)
      .webp({ quality: 82 })
      .toBuffer();
    const overviewPath = path.join(OUT_DIR, "city-sat-overview.webp");
    await writeFile(overviewPath, overviewBuf);

    log(
      `Saved overview → ${overviewPath} (${(overviewBuf.length / 1024).toFixed(1)} KB)`,
    );
  } finally {
    await browser.close();
  }
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
