// The real city's buildings: realFacade.ts geometry (this folder) merged per
// 64 m chunk, drawn with six materials (walls, glass, metal, paint, shop signs
// and poster/graffiti decals). Walls sample scanned brick, stone, plaster and
// roofing from one texture array by world position (the layer and repeat ride
// in the `aTex` attribute), so a chunk of twenty buildings in a dozen
// materials is still one draw call. Glass reflects the city panorama and
// lights up window by window after dark; metal and paint are plain tinted
// standard materials. Chunks are built lazily as the player nears them and
// stay built (hidden) once left behind; on the low tier a far stand-in draws
// each unbuilt building's massing (crowd/farStandIn.ts).
// cspell:words aomap
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { BUILDINGS, type Building } from "../../../game/city/layout.ts";
import { FACADE_RADIUS } from "../../../game/city/crowd/standIn.ts";
import type { Vec2 } from "../../../game/core/walk.ts";
import { createStore } from "../../rooms/shared/store.ts";
import { useDetail, useQuality } from "../../world/quality.ts";
import { useCityPower, useDaylight } from "../weather/daylight.ts";
import { createFarStandIn } from "../crowd/farStandIn.ts";
import { useIndoorWalkIn } from "../here.ts";
import {
  type Attach,
  type Attachments,
  chunkGeometry,
  chunkKey,
  GROUPS,
  POSTERS,
  SIGN_ATLAS,
  SIGN_CELL,
  SIGN_ROWS,
  signCell,
  TAGS,
  WALL_SETS,
} from "./realFacade.ts";

/** The player's position (x, z) as of the last city plan reload; chunks are chosen from it. */
export const cityReal = createStore<{ at: Vec2 }>({ at: [0, 0] });
/** Where the built chunks hang their Meshy air conditioners and fire escape
 * landings (MeshyStreet.tsx draws them); grows as chunks build. */
export const facadeProps = createStore<{
  ac: readonly Attach[];
  escape: readonly Attach[];
}>({ ac: [], escape: [] });

/** Chunks within this distance of the player are built and drawn (the low
 * tier's smaller radius is explained at FACADE_RADIUS; past it the far
 * stand-in draws each building's massing). */
const RADIUS = FACADE_RADIUS;
// Wall array layer sizes in px: color layers are sharper than the detail
// (normal, roughness, AO) layers, which are tiled and viewed close up.
const DIFF_SIZE = 1024;
const DETAIL_SIZE = 512;

// Every building grouped by chunkKey (64 m cells), built once at load.
const CHUNKS = (() => {
  const map = new Map<string, Building[]>();
  for (const b of BUILDINGS) {
    const key = chunkKey(b);
    const list = map.get(key) ?? [];
    list.push(b);
    map.set(key, list);
  }
  return map;
})();

/** Loads one map of every wall set into a texture array; a missing file leaves
 * its layer mid-gray so the city still draws. */
async function loadArray(
  name: "diff" | "nor" | "rough" | "ao",
  size: number,
  srgb: boolean,
): Promise<THREE.DataArrayTexture> {
  const layers = WALL_SETS.length;
  const data = new Uint8Array(size * size * 4 * layers);
  data.fill(name === "nor" ? 128 : name === "ao" ? 255 : 160);
  if (name === "nor") for (let i = 2; i < data.length; i += 4) data[i] = 255;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d", { willReadFrequently: true });
  const ext = name === "ao" ? "jpg" : "webp";
  await Promise.all(
    WALL_SETS.map(async ([id], layer) => {
      try {
        const res = await fetch(`/textures/${id}/${name}.${ext}`);
        if (!res.ok || !g) return;
        const bitmap = await createImageBitmap(await res.blob());
        g.drawImage(bitmap, 0, 0, size, size);
        bitmap.close();
        data.set(
          g.getImageData(0, 0, size, size).data,
          layer * size * size * 4,
        );
      } catch {
        // leave the gray stand-in
      }
    }),
  );
  const texture = new THREE.DataArrayTexture(data, size, size, layers);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// The wall texture arrays, one layer per WALL_SETS entry (diffuse, normal, roughness).
type Arrays = {
  diff: THREE.DataArrayTexture;
  nor: THREE.DataArrayTexture;
  rough: THREE.DataArrayTexture;
};

// Memoized: the arrays load once and every chunk shares them.
let arraysPromise: Promise<Arrays> | null = null;
function wallArrays(): Promise<Arrays> {
  arraysPromise ??= Promise.all([
    loadArray("diff", DIFF_SIZE, true),
    loadArray("nor", DETAIL_SIZE, false),
    loadArray("rough", DETAIL_SIZE, false),
  ]).then(([diff, nor, rough]) => ({ diff, nor, rough }));
  return arraysPromise;
}

// Memoized like arraysPromise; AO loads separately (realistic tier only).
let aoPromise: Promise<THREE.DataArrayTexture> | null = null;
function wallAoArray(): Promise<THREE.DataArrayTexture> {
  aoPromise ??= loadArray("ao", DETAIL_SIZE, false);
  return aoPromise;
}

// A 1x1 texture of one RGBA pixel, drawn until the real array arrives.
function standIn(pixel: readonly number[]) {
  const t = new THREE.DataTexture(new Uint8Array(pixel), 1, 1);
  t.needsUpdate = true;
  return t;
}

// White (no occlusion) one-layer array used until the AO array loads.
const aoStandIn = (() => {
  const t = new THREE.DataArrayTexture(
    new Uint8Array([255, 255, 255, 255]),
    1,
    1,
    1,
  );
  t.needsUpdate = true;
  return t;
})();

// Shared AO uniforms: the texture array and 0/1 for whether it applies.
const aoUniforms = {
  uAo: { value: aoStandIn },
  uAoActive: { value: 0 },
};

/** Walls: a standard material whose map, normal and roughness samples come
 * from the arrays, box-projected by world position. The one-pixel stand-ins
 * only switch three's USE_MAP, USE_NORMALMAP and USE_ROUGHNESSMAP paths on. */
function wallMaterial(arrays: Arrays): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: standIn([255, 255, 255, 255]),
    normalMap: standIn([128, 128, 255, 255]),
    roughnessMap: standIn([255, 255, 255, 255]),
    vertexColors: true,
    roughness: 1,
    metalness: 0,
    normalScale: new THREE.Vector2(0.9, 0.9),
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uDiff = { value: arrays.diff };
    shader.uniforms.uNor = { value: arrays.nor };
    shader.uniforms.uRough = { value: arrays.rough };
    shader.uniforms.uAo = aoUniforms.uAo;
    shader.uniforms.uAoActive = aoUniforms.uAoActive;
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute vec3 aTex;\nvarying vec3 vTexUv;\nvarying vec3 vBoxP;\nvarying float vTop;\nvoid main() {",
      )
      .replace(
        "#include <worldpos_vertex>",
        [
          "#include <worldpos_vertex>",
          "vec3 boxP = (modelMatrix * vec4(transformed, 1.0)).xyz;",
          "vBoxP = boxP;",
          "vTop = aTex.z;",
          "vec3 boxA = abs(normalize(mat3(modelMatrix) * objectNormal));",
          "vec2 boxUv = boxA.y >= max(boxA.x, boxA.z) ? boxP.xz : boxA.x >= boxA.z ? boxP.zy : boxP.xy;",
          "vec2 turnedUv = aTex.y < 0.0 ? boxUv.yx : boxUv;",
          "vTexUv = vec3(turnedUv * abs(aTex.y), aTex.x);",
          "vMapUv = vTexUv.xy;",
          "vNormalMapUv = vTexUv.xy;",
          "vRoughnessMapUv = vTexUv.xy;",
        ].join("\n"),
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        [
          "precision highp sampler2DArray;",
          "uniform sampler2DArray uDiff;",
          "uniform sampler2DArray uNor;",
          "uniform sampler2DArray uRough;",
          "uniform sampler2DArray uAo;",
          "uniform float uAoActive;",
          "varying vec3 vTexUv;",
          "varying vec3 vBoxP;",
          "varying float vTop;",
          "float rcHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }",
          "float rcNoise(vec2 p) {",
          "  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);",
          "  return mix(mix(rcHash(i), rcHash(i + vec2(1.0, 0.0)), f.x), mix(rcHash(i + vec2(0.0, 1.0)), rcHash(i + vec2(1.0, 1.0)), f.x), f.y);",
          "}",
          "void main() {",
        ].join("\n"),
      )
      .replace(
        "#include <map_fragment>",
        [
          // the scan, with a broad mottle, a darker foot and faint rain streaks
          "vec4 sampledDiffuseColor = texture(uDiff, vTexUv);",
          "float rcMacro = rcNoise(vBoxP.xz * 0.05 + vBoxP.y * 0.03) * 0.65 + rcNoise(vBoxP.xz * 0.16 + vBoxP.y * 0.11) * 0.35;",
          "sampledDiffuseColor.rgb *= mix(0.84, 1.1, rcMacro);",
          "sampledDiffuseColor.rgb *= vec3(1.0 + 0.06 * (rcMacro - 0.5), 1.0, 1.0 - 0.06 * (rcMacro - 0.5));",
          // grime: a dark foot where the sidewalk splashes, soot under the
          // roofline, rain streaks strongest just below the top, and
          // blotches of old dirt at a mid scale
          "float rcFoot = smoothstep(0.0, 3.0, vBoxP.y);",
          "float rcUnder = vTop - vBoxP.y;",
          "float rcSoot = 1.0 - 0.22 * (1.0 - smoothstep(0.0, 2.2, rcUnder));",
          "float rcStreak = rcNoise(vec2((vBoxP.x + vBoxP.z) * 2.1, vBoxP.y * 0.1));",
          "float rcStreakW = mix(0.84, 0.66, 1.0 - smoothstep(0.0, 6.0, rcUnder));",
          "float rcBlotch = rcNoise(vBoxP.xz * 0.45 + vBoxP.y * 0.3) * rcNoise(vBoxP.xz * 1.3 - vBoxP.y * 0.7);",
          "sampledDiffuseColor.rgb *= mix(0.58, 1.0, rcFoot) * rcSoot * mix(rcStreakW, 1.0, smoothstep(0.3, 0.8, rcStreak)) * mix(0.8, 1.0, smoothstep(0.18, 0.34, rcBlotch));",
          "diffuseColor *= sampledDiffuseColor;",
        ].join("\n"),
      )
      .replace(
        "vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;",
        "vec3 mapN = texture(uNor, vTexUv).xyz * 2.0 - 1.0;",
      )
      .replace(
        "vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );",
        "vec4 texelRoughness = texture(uRough, vTexUv);",
      )
      .replace(
        "#include <aomap_fragment>",
        [
          "#include <aomap_fragment>",
          "if (uAoActive > 0.5) {",
          "  float rcAo = mix(1.0, texture(uAo, vTexUv).r, 0.65);",
          "  reflectedLight.indirectDiffuse *= rcAo;",
          "  reflectedLight.indirectSpecular *= rcAo;",
          "}",
        ].join("\n"),
      );
  };
  m.customProgramCacheKey = () => "real-city-wall";
  return m;
}

/** The shop-sign atlas (layout in realFacade.ts): 512x64 cells, four to a
 * row. Trades come as dark lettering in a font picked by the cell on
 * white, so the vertex color tints the board, then as white lettering on
 * black, so the color tints the letters; venue names come once, dark on
 * white. Lit from inside after dark through the emissive map. */
function signMaterial(): THREE.MeshStandardMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = SIGN_ATLAS.width;
  canvas.height = SIGN_ATLAS.height;
  const g = canvas.getContext("2d");
  const fonts = [
    '700 44px "Helvetica Neue", Arial, sans-serif',
    '900 42px Impact, "Arial Black", sans-serif',
    '700 42px Georgia, "Times New Roman", serif',
    '400 46px "Brush Script MT", "Segoe Script", cursive',
    '700 40px "Trebuchet MS", Verdana, sans-serif',
    '800 40px Futura, "Century Gothic", sans-serif',
  ];
  const inks = ["#111111", "#7a1414", "#13306b", "#1f4d2a", "#222222"];
  if (g) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    SIGN_ROWS.forEach(({ text, dark }, i) => {
      const { x, y } = signCell(i);
      g.fillStyle = dark ? "#000000" : "#ffffff";
      g.fillRect(x, y, SIGN_CELL.w, SIGN_CELL.h);
      g.font = fonts[(i * 7) % fonts.length] ?? fonts[0] ?? "";
      g.fillStyle = dark
        ? "#ffffff"
        : (inks[(i * 3) % inks.length] ?? "#111111");
      // a little margin, so mipmaps never bleed a neighbor's letters in
      g.fillText(
        text,
        x + SIGN_CELL.w / 2,
        y + SIGN_CELL.h / 2 + 2,
        SIGN_CELL.w - 40,
      );
    });
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    roughness: 0.55,
    metalness: 0,
    emissive: "#ffffff",
    emissiveMap: map,
    emissiveIntensity: 0,
  });
}

/** Handwritten flyer copy: a headline and a line under it. */
const FLYERS: readonly (readonly [string, string])[] = [
  ["LIVE", "TONIGHT 9PM"],
  ["LOST CAT", "GRAY TABBY, CALL US"],
  ["ROOM", "FOR RENT"],
  ["SALE", "EVERYTHING MUST GO"],
  ["OPEN MIC", "THURSDAYS"],
  ["DJ SET", "SAT NIGHT"],
  ["GUITAR", "LESSONS"],
  ["MOVING", "SALE SUNDAY"],
];
// Spray-tag words, one per tag cell in the decal atlas.
const TAG_WORDS = ["ZEK", "RUDE", "NOVA", "KIRA", "SOAP", "DUSK", "WREN", "OZ"];

/** The decal atlas: eight 256x384 posters across the top, eight 512x320 spray
 * tags below on a transparent ground (layout: posterUv, tagUv). */
function decalMaterial(): THREE.MeshStandardMaterial {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const g = canvas.getContext("2d");
  if (g) {
    const papers = [
      "#f2ead8",
      "#f6d94c",
      "#e8524a",
      "#2d7fd3",
      "#ffffff",
      "#1b1b1b",
      "#f08a24",
      "#d9c7e8",
    ];
    const inks = [
      "#111111",
      "#111111",
      "#ffffff",
      "#ffffff",
      "#c8322c",
      "#f6d94c",
      "#111111",
      "#2a1a4a",
    ];
    g.textAlign = "center";
    for (let k = 0; k < POSTERS; k++) {
      const x = k * 256;
      g.fillStyle = papers[k] ?? "#ffffff";
      g.fillRect(x, 0, 256, 384);
      g.fillStyle = inks[k] ?? "#111111";
      const [head, line] = FLYERS[k] ?? ["", ""];
      g.font = '900 64px Impact, "Arial Black", sans-serif';
      g.fillText(head, x + 128, 150, 230);
      g.font = '700 26px "Helvetica Neue", Arial, sans-serif';
      g.fillText(line, x + 128, 210, 230);
      // tear strips at the bottom
      g.fillRect(x + 20, 300, 216, 2);
      for (let t = 0; t < 8; t++) g.fillRect(x + 24 + t * 27, 304, 1, 60);
    }
    const sprays = [
      "#ff3b7f",
      "#3bd1ff",
      "#ffe23b",
      "#7dff4a",
      "#ff7a1f",
      "#ffffff",
      "#b06bff",
      "#ff3b3b",
    ];
    for (let j = 0; j < TAGS; j++) {
      const x = (j % 4) * 512 + 256;
      const y = 384 + Math.floor(j / 4) * 320 + 200;
      g.save();
      g.translate(x, y);
      g.rotate((j % 2 ? -1 : 1) * 0.06);
      g.font = `italic 900 ${150 + (j % 3) * 20}px "Arial Black", Impact, sans-serif`;
      g.lineWidth = 22;
      g.strokeStyle = "#141414";
      g.strokeText(TAG_WORDS[j] ?? "", 0, 0, 480);
      g.fillStyle = sprays[j] ?? "#ffffff";
      g.fillText(TAG_WORDS[j] ?? "", 0, 0, 480);
      g.restore();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({
    map,
    vertexColors: true,
    transparent: true,
    alphaTest: 0.3,
    roughness: 0.9,
    metalness: 0,
  });
}

/** Ten photographed shop interiors (Wikimedia Commons, CC0) in a 5x2 atlas,
 * seen through the storefront glass; one cell per bay. */
const shopPhotos = new THREE.TextureLoader().load(
  "/textures/shop-interiors.jpg",
);
shopPhotos.colorSpace = THREE.SRGBColorSpace;
shopPhotos.anisotropy = 8;

/**
 * Window glass: a dark room behind reflective glass by day, with blinds or
 * curtains in some panes, and rooms lit one by one after dark (`night`: 0 day,
 * 1 night, drives the lit windows). The pane's vertex color carries how lit it
 * is (red), which dressing it has (green) and, on a shop front, which
 * photographed interior shows through (blue: the atlas cell, 0-9, as a
 * mid-bucket byte; see paneTint in realFacade.ts); its uvs run 0..1 across the
 * pane.
 */
function glassMaterial(night: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: "#ffffff",
    roughness: 0.06,
    metalness: 0,
    envMapIntensity: 1.5,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = night;
    shader.uniforms.uShops = { value: shopPhotos };
    shader.vertexShader = shader.vertexShader.replace(
      "void main() {",
      "varying vec2 vWin;\nvoid main() {\nvWin = uv;",
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        [
          "uniform float uNight;",
          "uniform sampler2D uShops;",
          "varying vec2 vWin;",
          "void main() {",
        ].join("\n"),
      )
      .replace(
        "#include <color_fragment>",
        [
          // the room behind the glass: dark, a shade lighter toward the ceiling
          "float rcLit = vColor.r;",
          "float rcVar = vColor.g;",
          "vec3 rcRoom = mix(vec3(0.03, 0.035, 0.04), vec3(0.11, 0.10, 0.09), smoothstep(0.1, 1.0, vWin.y));",
          // blinds in a third of the windows, drawn down to a different height each
          "float rcSlatH = 0.35 + 1.8 * rcVar;",
          "float rcBlind = step(rcVar, 0.34) * step(1.0 - rcSlatH, vWin.y) * (0.72 + 0.28 * step(0.5, fract(vWin.y * 26.0)));",
          // curtains at the sides of another third
          "float rcCurtain = step(0.34, rcVar) * step(rcVar, 0.62) * smoothstep(0.22, 0.42, abs(vWin.x - 0.5)) * (0.85 + 0.15 * sin(vWin.x * 60.0));",
          "vec3 rcInterior = mix(rcRoom, vec3(0.72, 0.70, 0.66), rcBlind);",
          "vec3 rcCloth = mix(vec3(0.80, 0.74, 0.66), vec3(0.62, 0.66, 0.70), step(0.5, fract(rcVar * 7.0)));",
          "rcInterior = mix(rcInterior, rcCloth, rcCurtain);",
          // shop fronts (lit 1.0): shelves of goods against a lit back wall
          "float rcShop = step(0.95, rcLit);",
          // the photographed interior behind a shop front: one of ten cells
          // by bay (the glass's blue holds the cell, set in realFacade.ts), a
          // little parallax from the pane's center, dimmer toward the floor
          // where the sill cuts it off
          "float rcCellI = min(9.0, floor(pow(vColor.b, 1.0 / 2.2) * 10.2));",
          "vec2 rcPhotoUv = clamp(vWin * 0.84 + 0.08, 0.0, 1.0);",
          "vec2 rcAtlasUv = vec2((mod(rcCellI, 5.0) + rcPhotoUv.x) / 5.0, 1.0 - (floor(rcCellI / 5.0) + 1.0 - rcPhotoUv.y) / 2.0);",
          "vec3 rcShopWall = texture2D(uShops, rcAtlasUv).rgb * (0.55 + 0.45 * smoothstep(0.0, 0.25, vWin.y));",
          "rcInterior = mix(rcInterior, rcShopWall, rcShop);",
          "diffuseColor.rgb = rcInterior * vec3(0.82, 0.88, 0.95) * mix(0.25, 0.14, rcShop);",
        ].join("\n"),
      )
      .replace(
        "#include <emissivemap_fragment>",
        [
          "#include <emissivemap_fragment>",
          // which rooms are lit, and how warm, varies window to window
          "float rcOn = step(0.6, rcLit) * (1.0 - rcShop) * uNight;",
          "vec3 rcWarm = mix(vec3(1.0, 0.80, 0.52), vec3(0.88, 0.93, 1.0), step(0.8, rcVar));",
          "totalEmissiveRadiance += rcWarm * rcOn * (0.8 + 1.0 * rcVar) * mix(1.0, 0.45, rcBlind) * mix(1.0, 0.6, rcCurtain);",
          // the shop's own lights, on all day, brighter after dark
          "totalEmissiveRadiance += rcShopWall * rcShop * (0.3 + 1.1 * uNight);",
          // daylight on blinds and curtains, which sit right behind the glass
          "totalEmissiveRadiance += rcInterior * (0.35 * (1.0 - uNight)) * max(rcBlind, rcCurtain);",
        ].join("\n"),
      );
  };
  m.customProgramCacheKey = () => "real-city-glass";
  return m;
}

/**
 * Streams the real city's merged building chunks in and out around the
 * player (within `FACADE_RADIUS` for the detail tier), plus decals, glass,
 * attachments (`facadeProps`) and the low-tier far stand-in. Renders nothing
 * itself: it adds its group to the scene. Sets canvas `data-architecture` for
 * tests.
 */
export function RealBuildings() {
  const scene = useThree((s) => s.scene);
  const canvas = useThree((s) => s.gl.domElement);
  const invalidate = useThree((s) => s.invalidate);
  const detail = useDetail();
  const indoor = useIndoorWalkIn(detail === "low");
  const realistic = useQuality() === "ultra";
  const day = useDaylight();
  // the grid's power (1; less in a blackout) scales the lit windows and boards
  const power = useCityPower();
  const night = useMemo(() => ({ value: 0 }), []);
  night.value = day.neon * power;
  const [arrays, setArrays] = useState<Arrays | null>(null);
  useEffect(() => {
    let live = true;
    void wallArrays().then((a) => {
      if (live) setArrays(a);
    });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!realistic) {
      aoUniforms.uAoActive.value = 0;
      return;
    }
    let live = true;
    void wallAoArray().then((ao) => {
      if (!live) return;
      aoUniforms.uAo.value = ao;
      aoUniforms.uAoActive.value = 1;
      invalidate();
    });
    return () => {
      live = false;
      aoUniforms.uAoActive.value = 0;
    };
  }, [realistic, invalidate]);
  const materials = useMemo(() => {
    if (!arrays) return null;
    return [
      wallMaterial(arrays),
      glassMaterial(night),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.5,
        metalness: 0.6,
      }),
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        metalness: 0,
      }),
      signMaterial(),
      decalMaterial(),
    ];
  }, [arrays, night]);
  // the boards light up with the neon
  const signs = materials?.[4];
  if (signs) signs.emissiveIntensity = 0.5 * day.neon * power;
  const group = useMemo(() => new THREE.Group(), []);
  // the low tier's far stand-in; the high tier's radius covers the city
  const standIn = useMemo(
    () => (detail === "low" ? createFarStandIn(CHUNKS) : null),
    [detail],
  );
  useEffect(() => {
    standIn?.setLight(day.sun, day.neon);
  }, [standIn, day.sun, day.neon]);
  useEffect(() => {
    if (standIn) standIn.group.visible = !indoor;
  }, [standIn, indoor]);
  const built = useMemo(() => new Map<string, THREE.Mesh>(), []);
  const hung = useMemo(() => new Map<string, Attachments>(), []);
  const { at } = cityReal.use();

  useEffect(() => {
    if (!standIn) return;
    group.add(standIn.group);
    return () => {
      group.remove(standIn.group);
      standIn.dispose();
    };
  }, [group, standIn]);

  useEffect(() => {
    if (!materials) return;
    let grew = false;
    const standing = new Set<string>();
    for (const [key, list] of CHUNKS) {
      const [cx, cz] = key.split(",").map((n) => (Number(n) + 0.5) * 64);
      const near =
        Math.hypot((cx ?? 0) - at[0], (cz ?? 0) - at[1]) < RADIUS[detail];
      let mesh = built.get(key);
      if (near && !mesh) {
        const out: Attachments = { ac: [], escape: [] };
        mesh = new THREE.Mesh(chunkGeometry(list, out), materials);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.name = `real-city ${key}`;
        built.set(key, mesh);
        hung.set(key, out);
        grew = true;
        group.add(mesh);
      }
      if (mesh) mesh.visible = near;
      if (mesh && near) standing.add(key);
    }
    // the stand-in draws only the chunks whose real facades are not standing
    standIn?.hideChunks(standing);
    if (grew) {
      const all = [...hung.values()];
      facadeProps.set({
        ac: all.flatMap((h) => h.ac),
        escape: all.flatMap((h) => h.escape),
      });
    }
    // the chunks around her stand: screenshots and tests wait on these
    canvas.dataset.architecture = "ready";
    canvas.dataset.architectureMetal = "ready";
  }, [at, built, canvas, detail, group, hung, materials, standIn]);

  useEffect(() => {
    scene.add(group);
    return () => {
      scene.remove(group);
      for (const mesh of built.values()) mesh.geometry.dispose();
      built.clear();
      group.clear();
      facadeProps.set({ ac: [], escape: [] });
    };
  }, [built, group, scene]);

  useEffect(
    () => () => {
      if (!materials) return;
      for (const m of materials) m.dispose();
    },
    [materials],
  );

  // keep the static type honest: one material per `GROUPS` entry (six)
  if (materials && materials.length !== GROUPS.length)
    throw new Error("real city materials");
  return null;
}
