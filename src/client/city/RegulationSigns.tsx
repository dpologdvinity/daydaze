// Regulation signs on poles down both sides of every road, the way a New
// York block is posted: NO PARKING ANYTIME, NO STANDING, ONE WAY, a speed
// limit, street cleaning and a bus stop plate, in a fixed rotation by
// position. The plates are a canvas atlas on one merged two-sided mesh; the
// poles are one instanced cylinder. Built once from the road graph.
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ROAD_EDGES, ROAD_NODES } from "../../game/city/layout.ts";
import { hash } from "../../game/city/hash.ts";
import { isMesh } from "../world/guards.ts";

const POLE_H = 2.7;
/** Plate width and height in meters, by design (ONE WAY is a wide plate). */
const SIZES: readonly [number, number][] = [
  [0.3, 0.45],
  [0.3, 0.45],
  [0.9, 0.3],
  [0.45, 0.6],
  [0.3, 0.45],
  [0.3, 0.45],
];

/** The atlas: six 256x384 cells across a 1536x384 canvas. */
function atlas(): THREE.Texture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement("canvas");
  canvas.width = w * SIZES.length;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (g) {
    g.textAlign = "center";
    g.textBaseline = "middle";
    const lines = (x: number, color: string, rows: string[], size: number) => {
      g.fillStyle = color;
      g.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
      rows.forEach((t, i) =>
        g.fillText(
          t,
          x + w / 2,
          h / 2 + (i - (rows.length - 1) / 2) * size * 1.15,
          w - 24,
        ),
      );
    };
    const plate = (x: number, bg: string, border: string) => {
      g.fillStyle = bg;
      g.fillRect(x, 0, w, h);
      g.strokeStyle = border;
      g.lineWidth = 8;
      g.strokeRect(x + 10, 10, w - 20, h - 20);
    };
    // 0: no parking anytime, red P in a slashed circle
    plate(0, "#f4f4f2", "#c8102e");
    g.strokeStyle = "#c8102e";
    g.lineWidth = 10;
    g.beginPath();
    g.arc(w / 2, 120, 62, 0, Math.PI * 2);
    g.moveTo(w / 2 - 46, 76);
    g.lineTo(w / 2 + 46, 164);
    g.stroke();
    lines(0, "#1b1b1b", ["P"], 84);
    g.fillStyle = "#1b1b1b";
    g.font = '700 84px "Helvetica Neue", Arial, sans-serif';
    g.fillText("P", w / 2, 124);
    lines(0, "#c8102e", ["", "", "NO PARKING", "ANY TIME"], 32);
    // 1: no standing anytime
    plate(w, "#f4f4f2", "#c8102e");
    lines(w, "#c8102e", ["NO", "STANDING", "ANY TIME"], 40);
    // 2: one way, white arrow on black (drawn sideways in a tall cell,
    // the plate is laid out wide by SIZES)
    plate(2 * w, "#141414", "#f4f4f2");
    g.save();
    g.translate(2 * w + w / 2, h / 2);
    g.rotate(-Math.PI / 2);
    g.fillStyle = "#f4f4f2";
    g.fillRect(-150, -34, 220, 68);
    g.beginPath();
    g.moveTo(70, -80);
    g.lineTo(150, 0);
    g.lineTo(70, 80);
    g.closePath();
    g.fill();
    g.fillStyle = "#141414";
    g.font = '900 44px "Helvetica Neue", Arial, sans-serif';
    g.fillText("ONE WAY", -40, 2);
    g.restore();
    // 3: speed limit
    plate(3 * w, "#f4f4f2", "#1b1b1b");
    lines(3 * w, "#1b1b1b", ["SPEED", "LIMIT", "25"], 44);
    g.fillStyle = "#1b1b1b";
    g.font = '900 120px "Helvetica Neue", Arial, sans-serif';
    g.fillText("25", 3 * w + w / 2, 270);
    // 4: street cleaning
    plate(4 * w, "#f4f4f2", "#c8102e");
    lines(
      4 * w,
      "#c8102e",
      ["NO PARKING", "8:30-10AM", "MON & THU", "STREET", "CLEANING"],
      30,
    );
    // 5: bus stop
    plate(5 * w, "#f4f4f2", "#1b1b1b");
    lines(5 * w, "#1b1b1b", ["BUS", "STOP", "NO", "STANDING"], 36);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

type Spot = { x: number; z: number; yaw: number; sign: number };

/** A pole every 26 m down both curbs of every road, clear of the corners,
 * its plate square to the road so a driver reads it. */
function spots(): Spot[] {
  const at = new Map(ROAD_NODES.map((n) => [n.id, n.position]));
  const out: Spot[] = [];
  ROAD_EDGES.forEach((e, k) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b) return;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    const ux = dx / len;
    const uz = dz / len;
    const off = e.width / 2 + 0.55;
    for (let s = 21, i = 0; s < len - 16; s += 26, i++) {
      for (const side of [1, -1]) {
        const r = hash(k * 13 + i, side * 7);
        const sign =
          r < 0.3
            ? 0
            : r < 0.5
              ? 1
              : r < 0.62
                ? 2
                : r < 0.72
                  ? 3
                  : r < 0.92
                    ? 4
                    : 5;
        out.push({
          x: a[0] + ux * s - uz * off * side,
          z: a[1] + uz * s + ux * off * side,
          // the plate spans across the road, so its face looks along it
          yaw: Math.atan2(ux, uz),
          sign,
        });
      }
    }
  });
  return out;
}

export function RegulationSigns() {
  const scene = useThree((s) => s.scene);
  const group = useMemo(() => {
    const list = spots();
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    for (const p of list) {
      const [pw, ph] = SIZES[p.sign] ?? [0.3, 0.45];
      const u0 = p.sign / SIZES.length;
      const u1 = (p.sign + 1) / SIZES.length;
      // the plate hangs on the pole's road side, its top at the pole top
      const c = Math.cos(p.yaw);
      const s = Math.sin(p.yaw);
      const y1 = POLE_H - 0.05;
      const y0 = y1 - ph;
      for (const side of [1, -1]) {
        const base = positions.length / 3;
        const pts: [number, number][] = [
          [-pw / 2, y0],
          [pw / 2, y0],
          [pw / 2, y1],
          [-pw / 2, y1],
        ];
        for (const [a, y] of pts) {
          positions.push(
            p.x + c * a + s * 0.04 * side,
            y,
            p.z - s * a + c * 0.04 * side,
          );
          normals.push(s * side, 0, c * side);
        }
        uvs.push(
          side > 0 ? u0 : u1,
          0,
          side > 0 ? u1 : u0,
          0,
          side > 0 ? u1 : u0,
          1,
          side > 0 ? u0 : u1,
          1,
        );
        if (side > 0)
          index.push(base, base + 1, base + 2, base, base + 2, base + 3);
        else index.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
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
    const plates = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({
        map: atlas(),
        roughness: 0.55,
        metalness: 0.1,
      }),
    );
    plates.castShadow = true;
    plates.name = "regulation-plates";
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.03, 0.03, POLE_H, 8),
      new THREE.MeshStandardMaterial({
        color: "#8a8f94",
        roughness: 0.5,
        metalness: 0.7,
      }),
      list.length,
    );
    poles.name = "regulation-poles";
    const m = new THREE.Matrix4();
    list.forEach((p, i) => {
      m.makeTranslation(p.x, POLE_H / 2 + 0.14, p.z);
      poles.setMatrixAt(i, m);
    });
    poles.instanceMatrix.needsUpdate = true;
    poles.castShadow = true;
    const g = new THREE.Group();
    g.name = "regulation-signs";
    g.add(plates, poles);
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
