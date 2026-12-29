// New York street-name signs: at every intersection of the road graph (spots
// from game/city/street/streetPoles.ts) a green pole on one corner carries two
// green blades with white names, one per road. Avenues run north-south and are
// numbered by their x; streets run east-west and are numbered by their z (a
// name ending in "Ave" is the avenue). One merged mesh for the blades (a
// canvas atlas of the names) and one instanced pole, built once.
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { streetSignCorners } from "../../../game/city/street/streetPoles.ts";
import { isMesh } from "../../world/guards.ts";

/** Blade width and height (m). */
const BLADE_W = 0.9;
const BLADE_H = 0.22;
/** Pole height (m), measured from y 0. */
const POLE_H = 3.2;

/** A canvas atlas with one green blade per name; `uv(name)` gives its [u0, v0, u1, v1] rectangle (a missing name falls back to the first row). */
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

/** Adds the blades and poles to the scene once; removes and disposes them on unmount. */
export function StreetSigns() {
  const scene = useThree((s) => s.scene);
  const group = useMemo(() => {
    const spots = streetSignCorners();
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
      // the avenue name reads along the avenue (north-south, yaw PI/2 runs the
      // blade along -z), the street's along the street (+x), stacked at the top
      // of the pole; spot.names holds exactly one of each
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
