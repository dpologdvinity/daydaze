// The walk-in venues' shells inside their city buildings (issue #665): each
// pilot's floor, inner walls, front wall with its door and window openings,
// ceiling, clear storefront glass, sill and a few furnishing proxies,
// placed by the registry in game/city/walkIns.ts so they line up with the
// facade openings realFacade.ts leaves and the walls the walker stops at.
// All shells merge into one mesh per material (WALK_IN_DRAW_CALLS), built
// once; the furnishing proxies are one small mesh per venue, hidden while
// WalkInInteriors draws that venue's real room inside the shell.
import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { WALK_INS, type WalkIn } from "../../game/city/walkIns.ts";
import { surface } from "./worldTexture.ts";
import type { RoomId } from "../../game/roomTypes.ts";
import { mountedInteriors } from "./WalkInInteriors.tsx";

/** The floor's top sits a centimeter under the room's own floor (y = 0),
 * so a mounted room's floor shows and the two never fight. */
const FLOOR_TOP = -0.01;
/** Inner faces stand this far inside the facade's planes, clear of them. */
const SKIN = 0.02;

type Parts = {
  walls: THREE.BufferGeometry[];
  floor: THREE.BufferGeometry[];
  ceiling: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  props: THREE.BufferGeometry[];
};

/** A local box x0..x1, y0..y1, z0..z1, optionally vertex-colored. */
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

/** One shell's pieces in its room-local frame, moved into the city. */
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

/** Every shell merged per material, built once and shared; the furnishing
 * proxies per venue, so a mounted room can hide its own. */
function buildShells() {
  const parts: Parts = {
    walls: [],
    floor: [],
    ceiling: [],
    glass: [],
    props: [],
  };
  const merged = (list: THREE.BufferGeometry[]) => {
    const g = mergeGeometries(list, false);
    for (const piece of list) piece.dispose();
    if (!g) throw new Error("walk-in shell pieces did not merge");
    return g;
  };
  const props: { venue: RoomId; geometry: THREE.BufferGeometry }[] = [];
  for (const w of WALK_INS) {
    shellParts(w, parts);
    props.push({ venue: w.venue, geometry: merged(parts.props.splice(0)) });
  }
  return {
    walls: merged(parts.walls),
    floor: merged(parts.floor),
    ceiling: merged(parts.ceiling),
    glass: merged(parts.glass),
    props,
  };
}

/** The walk-in shells, for CityScene. */
export function WalkInShells(): JSX.Element {
  const geometry = useMemo(buildShells, []);
  const mounted = mountedInteriors.use().venues;
  const materials = useMemo(
    () => ({
      walls: surface("painted_plaster_wall", { scale: 0.6, color: "#cdb89a" }),
      floor: surface("wood_floor", { scale: 0.6, color: "#d9b99a" }),
      // a lit ceiling stands in for the room's lamps until #667's light rig
      ceiling: new THREE.MeshStandardMaterial({
        color: "#f6f0e6",
        emissive: "#ffe9c4",
        emissiveIntensity: 0.25,
        roughness: 0.9,
      }),
      glass: new THREE.MeshStandardMaterial({
        color: "#a9c3c8",
        transparent: true,
        opacity: 0.08,
        roughness: 0.02,
        metalness: 0,
        envMapIntensity: 0.2,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      props: new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.7,
      }),
    }),
    [],
  );
  useEffect(
    () => () => {
      const { props, ...merged } = geometry;
      for (const g of Object.values(merged)) g.dispose();
      for (const p of props) p.geometry.dispose();
      // the box-mapped surfaces are shared and cached; only ours go
      materials.ceiling.dispose();
      materials.glass.dispose();
      materials.props.dispose();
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
      {geometry.props.map(({ venue, geometry: g }) => (
        <mesh
          key={venue}
          geometry={g}
          material={materials.props}
          // a mounted room has its own counter and tables
          visible={!mounted.includes(venue)}
          castShadow
          receiveShadow
        />
      ))}
      <mesh
        geometry={geometry.glass}
        material={materials.glass}
        renderOrder={1}
      />
    </group>
  );
}
