// New York street-name signs: at every intersection of the road graph a
// green pole on one corner carries two green blades with white names, one
// per road. Avenues run north-south and are numbered by their x; streets run
// east-west and are numbered by their z. One merged mesh for the blades (a
// canvas atlas of the names) and one instanced pole, built once.
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ROAD_EDGES, ROAD_NODES } from "../../game/city/layout.ts";
import { signCorner } from "../../game/city/streetPoles.ts";
import { isMesh } from "../world/guards.ts";

const BLADE_W = 0.9;
const BLADE_H = 0.22;
const POLE_H = 3.2;

/** The name of the road an edge belongs to, from its axis and position. */
function roadName(x0: number, z0: number, x1: number, z1: number): string {
  const ordinal = (n: number) =>
    `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;
  if (Math.abs(x1 - x0) < Math.abs(z1 - z0)) {
    // an avenue: numbered west to east
    const n = Math.round((x0 + 260) / 64) + 1;
    return `${ordinal(Math.max(1, n))} Ave`;
  }
  const n = Math.round((-z0 + 340) / 32) + 1;
  return `E ${Math.max(1, n)} St`;
}

/** Every intersection: its corner position and the two names it carries. */
function corners(): { x: number; z: number; names: [string, string] }[] {
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const byNode = new Map<string, Set<string>>();
  for (const e of ROAD_EDGES) {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) continue;
    const name = roadName(a[0], a[1], b[0], b[1]);
    for (const id of [e.from, e.to]) {
      const set = byNode.get(id) ?? new Set<string>();
      set.add(name);
      byNode.set(id, set);
    }
  }
  const out: { x: number; z: number; names: [string, string] }[] = [];
  for (const [id, names] of byNode) {
    const list = [...names];
    const p = at.get(id);
    if (!p || list.length < 2) continue;
    const [a, b] = list;
    if (a === undefined || b === undefined) continue;
    // the north-east corner of the crossing, on the sidewalk
    const [x, z] = signCorner(p);
    out.push({ x, z, names: [a, b] });
  }
  return out;
}

/** A canvas atlas with one green blade per name. */
function atlas(names: readonly string[]): {
  texture: THREE.Texture;
  uv: (name: string) => [number, number, number, number];
} {
  const w = 256;
  const h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h * names.length;
  const g = canvas.getContext("2d");
  if (g) {
    names.forEach((name, i) => {
      const y = i * h;
      g.fillStyle = "#1f6b3a";
      g.fillRect(0, y, w, h);
      g.fillStyle = "#ffffff";
      g.font = '700 34px "Helvetica Neue", Arial, sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(name.toUpperCase(), w / 2, y + h / 2 + 2);
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return {
    texture,
    uv: (name) => {
      const i = Math.max(0, names.indexOf(name));
      const v1 = 1 - i / names.length;
      const v0 = 1 - (i + 1) / names.length;
      return [0, v0, 1, v1];
    },
  };
}

export function StreetSigns() {
  const scene = useThree((s) => s.scene);
  const group = useMemo(() => {
    const spots = corners();
    const names = [...new Set(spots.flatMap((s) => s.names))];
    const { texture, uv } = atlas(names);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    // a blade: a two-sided plane hung off the pole, turned along its road
    const blade = (
      x: number,
      y: number,
      z: number,
      yaw: number,
      name: string,
    ) => {
      const [u0, v0, u1, v1] = uv(name);
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (const side of [1, -1]) {
        const base = positions.length / 3;
        const pts: [number, number][] = [
          [0.05, -BLADE_H / 2],
          [0.05 + BLADE_W, -BLADE_H / 2],
          [0.05 + BLADE_W, BLADE_H / 2],
          [0.05, BLADE_H / 2],
        ];
        for (const [a, b] of pts) {
          positions.push(x + c * a, y + b, z - s * a);
          normals.push(s * side, 0, c * side);
        }
        uvs.push(
          side > 0 ? u0 : u1,
          v0,
          side > 0 ? u1 : u0,
          v0,
          side > 0 ? u1 : u0,
          v1,
          side > 0 ? u0 : u1,
          v1,
        );
        if (side > 0)
          index.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else index.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    };
    for (const spot of spots) {
      // the avenue name reads along the avenue (north-south), the street's
      // along the street, stacked at the top of the pole
      const [a, b] = spot.names;
      const aAve = a.endsWith("Ave");
      blade(spot.x, POLE_H - 0.15, spot.z, aAve ? Math.PI / 2 : 0, a);
      blade(spot.x, POLE_H - 0.42, spot.z, aAve ? 0 : Math.PI / 2, b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(normals, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    const blades = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: texture,
        roughness: 0.6,
        metalness: 0.2,
      }),
    );
    blades.castShadow = true;
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.035, 0.035, POLE_H, 8),
      new THREE.MeshStandardMaterial({
        color: "#2a3b2e",
        roughness: 0.6,
        metalness: 0.5,
      }),
      spots.length,
    );
    const m = new THREE.Matrix4();
    spots.forEach((spot, i) => {
      m.makeTranslation(spot.x, POLE_H / 2, spot.z);
      poles.setMatrixAt(i, m);
    });
    poles.instanceMatrix.needsUpdate = true;
    poles.castShadow = true;
    const g = new THREE.Group();
    g.name = "street-signs";
    g.add(blades, poles);
    return g;
  }, []);
  useEffect(() => {
    scene.add(group);
    return () => {
      scene.remove(group);
      group.traverse((o) => {
        if (!isMesh(o)) return;
        o.geometry.dispose();
        const mat: unknown = o.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          mat.map?.dispose();
          mat.dispose();
        }
      });
    };
  }, [group, scene]);
  return null;
}
