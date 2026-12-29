// The low tier's far stand-in, drawn: every building's plan massing (the pure
// geometry in game/city/crowd/standIn.ts) merged per 320 m sector and colored from
// its recipe, so past the facade radius the skyline reads as a city, sectors
// behind the camera frustum-cull, and the fog does the rest. Walls wear a
// tiled window pattern on a single-texture MeshBasicMaterial that swaps to a
// lit-window tile after dark. RealBuildings hides the chunks whose real facades
// are standing, so a building never draws twice and swaps with no pop.
import * as THREE from "three";
import type { Building } from "../../../game/city/layout.ts";
import {
  standInBox,
  standInSectorFromChunk,
} from "../../../game/city/crowd/standIn.ts";
import { recipeOf, type Recipe } from "../buildings/realFacade.ts";

/** Average color of each wall scan's diffuse map (public/textures/<id>/diff.webp),
 * which the real facade tints with the recipe's color. */
const WALL_AVERAGE: Readonly<Record<Recipe["wall"], string>> = {
  red_brick_03: "#6b534c",
  brown_brick_02: "#b69169",
  yellow_brick: "#a4896c",
  painted_brick: "#789fab",
  white_bricks: "#8c806b",
  dark_brick_wall: "#534839",
  brick_wall_005: "#856b54",
  worn_brick_wall: "#877c70",
  factory_brick: "#876d56",
  large_sandstone_blocks: "#56534b",
  sandstone_blocks_05: "#ae9b84",
  white_sandstone_blocks_02: "#b3a490",
  white_stucco: "#d7d3d0",
  yellow_plaster: "#8b794d",
  grey_plaster_02: "#8e816c",
  blue_plaster_wall: "#7197aa",
  concrete_panels: "#97846f",
  precast_concrete_wall: "#968773",
  bitumen: "#3b3734",
  tarred_gravel: "#403c36",
  painted_plaster_wall: "#aca39f",
  weathered_plank_siding: "#4b3d32",
  white_planks_clean: "#b5a79e",
  grey_roof_01: "#585652",
  roof_slates_02: "#918675",
  painted_metal_shutter: "#7f8386",
};

// Glass tint that tall towers lean toward in `standInColor`.
const GLASS = new THREE.Color("#46586a");
const scratch = new THREE.Color();

/** A building's wall color: its recipe's scan, tinted; towers lean to glass. */
export function standInColor(b: Building, out: THREE.Color): THREE.Color {
  const rc = recipeOf(b);
  out.set(WALL_AVERAGE[rc.wall]).multiply(scratch.set(rc.tint));
  if (rc.archetype === "tower") out.lerp(GLASS, 0.45);
  return out;
}

// Window tile size in pixels: four bays by four floors, one cell each (CELL).
const TILE = 64;
const CELL = TILE / 4;

/** The window tile: `night` paints dark wall silhouettes with ~22% lit warm/blue
 * panes and dark unlit panes; day paints dark panes on white so vertex colors
 * tint each building. The tile's bottom-left pixel is wall, where roofs sample. */
function windowTile(night: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const g = canvas.getContext("2d");
  if (g) {
    g.fillStyle = night ? "#161820" : "#ffffff";
    g.fillRect(0, 0, TILE, TILE);
    let seed = 7;
    for (let row = 0; row < 4; row++)
      for (let col = 0; col < 4; col++) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        if (night) {
          g.fillStyle =
            seed % 100 >= 22 ? "#080a0e" : seed % 7 < 2 ? "#8fa2c4" : "#d9a35c";
        } else g.fillStyle = "#7d8c9b";
        // a pane about a third of a bay wide and half a floor tall, as on the facades
        g.fillRect(col * CELL + 5, row * CELL + 4, 6, 8);
      }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / 4, 1 / 4);
  return tex;
}

// One merged mesh for a sector. `master` holds every building's indices in span
// order; `target` (the live index buffer) is rewritten from it, minus the hidden
// chunks' spans; `lastMask` remembers which chunks were shown, to skip no-ops.
type Sector = {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  index: THREE.BufferAttribute;
  master: Uint16Array | Uint32Array;
  target: Uint16Array | Uint32Array;
  spans: { key: string; start: number; count: number }[];
  lastMask: string;
};

// Merges every building in `entries` (chunk key and buildings) into one sector
// mesh, baking a per-face shade into vertex colors; null when it holds nothing.
function buildSector(
  sectorKey: string,
  entries: readonly (readonly [string, readonly Building[]])[],
  material: THREE.MeshBasicMaterial,
): Sector | null {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const masterList: number[] = [];
  const spans: { key: string; start: number; count: number }[] = [];
  const color = new THREE.Color();
  for (const [key, list] of entries) {
    const start = masterList.length;
    for (const b of list) {
      const box = standInBox(b);
      const offset = positions.length / 3;
      for (const i of box.indices) masterList.push(i + offset);
      positions.push(...box.positions);
      normals.push(...box.normals);
      uvs.push(...box.uvs);
      standInColor(b, color);
      // bake directional sun/sky contrast into vertex colors so MeshBasicMaterial keeps 3D depth
      for (let i = 0; i < box.positions.length / 3; i++) {
        const nx = box.normals[i * 3] ?? 0;
        const ny = box.normals[i * 3 + 1] ?? 0;
        const nz = box.normals[i * 3 + 2] ?? 0;
        const shade =
          ny > 0.5 ? 1 : 0.76 + 0.24 * Math.max(0, nx * 0.6 + nz * -0.4);
        colors.push(color.r * shade, color.g * shade, color.b * shade);
      }
    }
    const count = masterList.length - start;
    if (count > 0) spans.push({ key, start, count });
  }
  if (masterList.length === 0) return null;

  const IndexArray = positions.length / 3 <= 65535 ? Uint16Array : Uint32Array;
  const master = IndexArray.from(masterList);
  const target = new IndexArray(master);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const index = new THREE.BufferAttribute(target, 1);
  index.setUsage(THREE.DynamicDrawUsage);
  geometry.setIndex(index);
  geometry.computeBoundingSphere();

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `far stand-in ${sectorKey}`;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return {
    mesh,
    geometry,
    index,
    master,
    target,
    spans,
    lastMask: "",
  };
}

/** The stand-in layer: add `group` to the scene, drive it with the methods, call `dispose` on unmount. */
export type FarStandIn = {
  group: THREE.Group;
  material: THREE.MeshBasicMaterial;
  /** Draw every building except those in these chunks (keys as chunkKey). */
  hideChunks: (near: ReadonlySet<string>) => void;
  /** `sun` and `neon` are 0..1 (daylight.ts). Follow sun brightness by day and swap to the lit-window tile at night. */
  setLight: (sun: number, neon: number) => void;
  dispose: () => void;
};

/** Sector meshes of every building in `chunks`; `hideChunks` swaps near ones out. */
export function createFarStandIn(
  chunks: ReadonlyMap<string, readonly Building[]>,
): FarStandIn {
  const dayMap = windowTile(false);
  const nightMap = windowTile(true);
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    map: dayMap,
    fog: true,
  });

  const bySector = new Map<string, [string, readonly Building[]][]>();
  for (const [key, list] of chunks) {
    const sKey = standInSectorFromChunk(key);
    const bucket = bySector.get(sKey) ?? [];
    bucket.push([key, list]);
    bySector.set(sKey, bucket);
  }

  const group = new THREE.Group();
  group.name = "far stand-in";
  const sectors: Sector[] = [];
  for (const [sKey, entries] of bySector) {
    const sector = buildSector(sKey, entries, material);
    if (!sector) continue;
    sectors.push(sector);
    group.add(sector.mesh);
  }

  /** Rewrites each changed sector's index in place from the chunks that are
   * not near. It builds only a short mask string per sector and copies into
   * the existing index buffer, and runs only when `at` moves. */
  const hideChunks = (near: ReadonlySet<string>) => {
    for (const s of sectors) {
      let mask = "";
      for (const span of s.spans) mask += near.has(span.key) ? "0" : "1";
      if (mask === s.lastMask) continue;
      s.lastMask = mask;
      let n = 0;
      for (const span of s.spans) {
        if (near.has(span.key)) continue;
        s.target.set(s.master.subarray(span.start, span.start + span.count), n);
        n += span.count;
      }
      s.geometry.setDrawRange(0, n);
      s.mesh.visible = n > 0;
      if (n > 0) s.index.needsUpdate = true;
    }
  };

  const setLight = (sun: number, neon: number) => {
    const night = neon >= 0.5;
    if (night !== (material.map === nightMap)) {
      material.map = night ? nightMap : dayMap;
      material.vertexColors = !night;
      material.needsUpdate = true;
    }
    if (night) {
      material.color.setRGB(1, 1, 1);
    } else {
      const b = 0.3 + 0.7 * Math.max(0, Math.min(1, sun));
      material.color.setRGB(b, b, b);
    }
  };

  return {
    group,
    material,
    hideChunks,
    setLight,
    dispose: () => {
      for (const s of sectors) s.geometry.dispose();
      material.dispose();
      dayMap.dispose();
      nightMap.dispose();
    },
  };
}
