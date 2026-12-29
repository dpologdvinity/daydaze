// The walk-in venues' shells inside their city buildings (issue #665): each
// pilot's floor, inner walls, front wall with its door and window openings,
// ceiling, clear storefront glass, sill and a few furnishing proxies,
// placed by the registry in game/city/buildings/walkIns.ts so they line up with the
// facade openings realFacade.ts (this folder) leaves and the walls the walker
// stops at. Shell-local coordinates: +z points out toward the street, the
// facade plane is at `bounds.z1`, and `floor.yaw`/`floor.origin` place it in
// the city.
// All shells merge into one mesh per material (WALK_IN_DRAW_CALLS), built
// once; all venues' furnishing proxies share one merged mesh whose index
// buffer hides venues while WalkInInteriors.tsx (`mountedInteriors`) draws their
// real rooms inside.
import { useEffect, useLayoutEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WALK_INS, type WalkIn } from "../../../game/city/buildings/walkIns.ts";
import {
  compactProxyIndices,
  type ProxyIndexRange,
} from "../../../game/city/buildings/walkInShells.ts";
import { surface } from "../worldTexture.ts";
import {
  WARM,
  addGlass,
  filled,
  setInteriorFill,
  spillAt,
} from "../../rooms/shared/interiorFill.ts";
import { SKY_UNIFORMS, useDaylight } from "../weather/daylight.ts";
import { mountedInteriors } from "./WalkInInteriors.tsx";

/** The floor's top sits a centimeter under the room's own floor (y = 0),
 * so a mounted room's floor shows and the two never fight. */
const FLOOR_TOP = -0.01;
/** Inner faces stand this far (m) inside the facade's planes, clear of them. */
const SKIN = 0.02;

// Geometry pieces of one shell, grouped by material so each group merges
// into one draw call.
type Parts = {
  walls: THREE.BufferGeometry[];
  floor: THREE.BufferGeometry[];
  ceiling: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  frames: THREE.BufferGeometry[];
  spill: THREE.BufferGeometry[];
  props: THREE.BufferGeometry[];
};

/** A local box x0..x1, y0..y1, z0..z1 (meters), optionally vertex-colored. */
function box(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  color?: string,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate(
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    (z0 + z1) / 2,
  );
  if (color) {
    const c = new THREE.Color(color);
    const n = g.getAttribute("position").count;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
  }
  return g;
}

/**
 * One shell's pieces, built in its room-local frame and moved into the city
 * by its floor placement, appended to the matching lists of `into`.
 */
function shellParts(w: WalkIn, into: Parts): void {
  const { bounds, wall, front, height, door, entrance, windows, props } =
    w.shell;
  const { x0, x1, z0, z1 } = bounds;
  const inner = z1 - front;
  const ix0 = x0 + wall,
    ix1 = x1 - wall;
  const place = new THREE.Matrix4()
    .makeRotationY(w.floor.yaw)
    .setPosition(w.floor.origin[0], w.floor.origin[1], w.floor.origin[2]);
  const add = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry) =>
    list.push(g.applyMatrix4(place));

  // side and back walls, their outer faces just inside the facade's
  add(
    into.walls,
    box(x0 + SKIN, 0, z0 + SKIN, ix1 + wall - SKIN, height, z0 + wall),
  );
  add(into.walls, box(x0 + SKIN, 0, z0 + wall, ix0, height, inner));
  add(into.walls, box(ix1, 0, z0 + wall, x1 - SKIN, height, inner));
  // the front wall's inner skin, holed for the door and the windows: piers
  // full height, with strips under the sills and over the openings
  const holes = [
    {
      a: entrance[0] - door.width / 2,
      b: entrance[0] + door.width / 2,
      sill: 0,
      top: door.height,
    },
    ...windows.map((o) => ({ a: o.x0, b: o.x1, sill: o.sill, top: o.top })),
  ].sort((p, q) => p.a - q.a);
  const skin = (a: number, b: number, y0: number, y1: number) => {
    if (b - a > 1e-3 && y1 - y0 > 1e-3)
      add(into.walls, box(a, y0, inner, b, y1, inner + 0.04));
  };
  let cursor = ix0;
  for (const h of holes) {
    skin(cursor, h.a, 0, height);
    skin(h.a, h.b, 0, h.sill);
    skin(h.a, h.b, h.top, height);
    cursor = h.b;
  }
  skin(cursor, ix1, 0, height);

  // floor and ceiling over the whole inside
  add(into.floor, box(ix0, -0.05, z0 + wall, ix1, FLOOR_TOP, inner));
  // a centimeter over the room's own ceiling, which a mounted room draws
  add(
    into.ceiling,
    box(ix0, height + 0.01, z0 + wall, ix1, height + 0.13, inner),
  );
  // clear glass halfway through each window's reveal
  for (const o of windows)
    add(
      into.glass,
      new THREE.PlaneGeometry(o.x1 - o.x0, o.top - o.sill).translate(
        (o.x0 + o.x1) / 2,
        (o.sill + o.top) / 2,
        z1 - front / 2,
      ),
    );
  // dark aluminum storefront framing around every light: stiles, head and
  // sill rail and a center mullion on the windows, jambs and a head on the
  // door, all at the glass line
  const gz = z1 - front / 2;
  const F = 0.05; // frame bar width (m)
  const rail = (a: number, b: number, y0: number, y1: number) =>
    add(into.frames, box(a, y0, gz - 0.035, b, y1, gz + 0.035));
  for (const o of windows) {
    rail(o.x0, o.x0 + F, o.sill, o.top);
    rail(o.x1 - F, o.x1, o.sill, o.top);
    rail(o.x0, o.x1, o.top - F, o.top);
    rail(o.x0, o.x1, o.sill, o.sill + F * 1.5);
    const mid = (o.x0 + o.x1) / 2;
    rail(mid - F / 2, mid + F / 2, o.sill, o.top);
  }
  const d0 = entrance[0] - door.width / 2,
    d1 = entrance[0] + door.width / 2;
  rail(d0, d0 + F, 0, door.height);
  rail(d1 - F, d1, 0, door.height);
  rail(d0, d1, door.height - F, door.height);
  // after dark, warm light falls out of each opening onto the sidewalk:
  // bright at the facade, fading to nothing 2.4 m out
  for (const [a, b] of [
    [d0, d1],
    ...windows.map((o): [number, number] => [o.x0, o.x1]),
  ] as const) {
    const half = (b - a) / 2 + 0.3;
    const g = new THREE.PlaneGeometry(2 * half, 2.4, 4, 1)
      .rotateX(-Math.PI / 2)
      // just over the sidewalk's slabs, whose tops stand 0.14 m up (plan.ts)
      .translate((a + b) / 2, 0.152, z1 + 1.2);
    const pos = g.getAttribute("position");
    const rgb = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      // fading out from the facade, and to nothing at either side
      const out = 1 - (pos.getZ(i) - z1) / 2.4;
      const side = Math.abs(pos.getX(i) - (a + b) / 2) > half - 1e-6 ? 0 : 1;
      const v = out * side;
      rgb.set([v, v, v], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    add(into.spill, g);
  }
  // a stone sill through the doorway, out onto the sidewalk edge
  add(
    into.props,
    box(
      entrance[0] - door.width / 2,
      0,
      inner,
      entrance[0] + door.width / 2,
      0.01,
      z1 + 0.06,
      "#b9b2a6",
    ),
  );
  // the counter or tables, so the room reads as a shop from outside
  for (const [a, b, c, d, h] of props)
    add(into.props, box(a, 0, b, c, h, d, "#8a5a3c"));
}

/** Every shell merged per material (plus a `props` entry with its index ranges per venue), built once and shared; the furnishing
 * proxies merge into one indexed mesh so mounted rooms hide by index range. */
function buildShells() {
  const parts: Parts = {
    walls: [],
    floor: [],
    ceiling: [],
    glass: [],
    frames: [],
    spill: [],
    props: [],
  };
  const merged = (list: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(list, false);
    for (const piece of list) piece.dispose();
    if (!g) throw new Error("walk-in shell pieces did not merge");
    return g;
  };
  const propParts: THREE.BufferGeometry[] = [];
  const propRanges: ProxyIndexRange[] = [];
  let indexCursor = 0;
  for (const w of WALK_INS) {
    shellParts(w, parts);
    let count = 0;
    for (const piece of parts.props) {
      const idx = piece.getIndex();
      count += idx ? idx.count : piece.getAttribute("position").count;
    }
    propRanges.push({ venue: w.venue, start: indexCursor, count });
    indexCursor += count;
    propParts.push(...parts.props.splice(0));
  }
  const propsGeometry = merged(propParts);
  const idx = propsGeometry.getIndex();
  if (!idx) throw new Error("walk-in proxy geometry must be indexed");
  const arr = idx.array;
  if (!(arr instanceof Uint16Array) && !(arr instanceof Uint32Array))
    throw new Error("walk-in proxy index must be Uint16 or Uint32");
  const fullIndices =
    arr instanceof Uint32Array ? new Uint32Array(arr) : new Uint16Array(arr);
  return {
    walls: merged(parts.walls),
    floor: merged(parts.floor),
    ceiling: merged(parts.ceiling),
    glass: merged(parts.glass),
    frames: merged(parts.frames),
    spill: merged(parts.spill),
    props: {
      geometry: propsGeometry,
      index: idx,
      fullIndices,
      ranges: propRanges,
    },
  };
}

/** The storefront glass: a light tint, a sky sheen that grows toward
 * grazing angles, and a little of the interior fill after dark. */
function pane(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: "#9fb6bb",
    transparent: true,
    opacity: 0.1,
    roughness: 0.03,
    metalness: 0,
    envMapIntensity: 0.6,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (shader) => addGlass(shader, SKY_UNIFORMS.uHorizon);
  m.customProgramCacheKey = () => "walk-in-glass";
  return m;
}

/** A lit material's interior-fill copy (the material itself if it takes
 * none). */
function lit(m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  return filled(m) ?? m;
}

/** The walk-in shells, for CityScene: one mesh per material, glowing with the interior fill after dark. */
export function WalkInShells(): JSX.Element {
  const geometry = useMemo(buildShells, []);
  const mounted = mountedInteriors.use().venues;
  // the shells glow by the interior fill (rooms/shared/interiorFill.ts),
  // as the rooms drawn inside them do, so a row of shops lights up at dusk
  const day = useDaylight();
  const spill = spillAt(day.neon);
  useEffect(() => setInteriorFill(day.neon), [day.neon]);
  const materials = useMemo(
    () => ({
      walls: lit(
        surface("painted_plaster_wall", { scale: 0.6, color: "#cdb89a" }),
      ),
      floor: lit(surface("wood_floor", { scale: 0.6, color: "#d9b99a" })),
      ceiling: lit(
        new THREE.MeshStandardMaterial({ color: "#f6f0e6", roughness: 0.9 }),
      ),
      glass: pane(),
      frames: new THREE.MeshStandardMaterial({
        color: "#2a2c30",
        metalness: 0.6,
        roughness: 0.38,
      }),
      // added on top of the sidewalk; its color is the night's spill level
      spill: new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      props: lit(
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      ),
    }),
    [],
  );
  const hasVisibleProps = geometry.props.ranges.some(
    (r) => !mounted.includes(r.venue),
  );
  useLayoutEffect(() => {
    const { geometry: g, index, fullIndices, ranges } = geometry.props;
    const out = index.array;
    if (!(out instanceof Uint16Array) && !(out instanceof Uint32Array)) return;
    const count = compactProxyIndices(out, fullIndices, ranges, mounted);
    index.needsUpdate = true;
    g.setDrawRange(0, count);
  }, [geometry, mounted]);
  useEffect(
    () => () => {
      const { props, ...merged } = geometry;
      for (const g of Object.values(merged)) g.dispose();
      props.geometry.dispose();
      // our filled copies go; the box-mapped originals are shared and cached
      for (const m of Object.values(materials)) m.dispose();
    },
    [geometry, materials],
  );
  return (
    <group name="walk-in-shells">
      <mesh
        geometry={geometry.walls}
        material={materials.walls}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={geometry.floor}
        material={materials.floor}
        receiveShadow
      />
      <mesh
        geometry={geometry.ceiling}
        material={materials.ceiling}
        castShadow
      />
      <mesh
        geometry={geometry.props.geometry}
        material={materials.props}
        // a mounted room has its own counter and tables
        visible={hasVisibleProps}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={geometry.glass}
        material={materials.glass}
        renderOrder={1}
      />
      <mesh geometry={geometry.frames} material={materials.frames} castShadow />
      {/* by day there is nothing to spill: not drawn at all */}
      <mesh
        geometry={geometry.spill}
        material={materials.spill}
        material-color={WARM.clone().multiplyScalar(spill)}
        visible={spill > 0.01}
        renderOrder={2}
      />
    </group>
  );
}
