// What the park's ground is made of beyond the lawn's grass (meshes.ts draws
// the lawns as a world-mapped grass texture): the pond with a shaped bank that
// rolls from mown lawn to wet mud to dark water, lily pads on it, the trodden
// earth where feet leave the paths and rest in front of benches, and the
// fountain's paved plaza with its wet ring. Each is one draw call: a lathed
// bank, a water disc, instanced pads, instanced wear decals and a ring of
// pavement, plus the fountain's stone basin. Positions come from
// src/game/city/park/park.ts. This file has no frame callback, so nothing is
// allocated per frame; it is built once and only re-tinted as the night comes on.

import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash } from "../../../game/city/hash.ts";
import {
  BASIN_RIM,
  GROUND,
  PARK_FOUNTAIN,
  PLAZA_R,
  POND,
  POND_CREST,
  POND_LEVEL,
  parkLilyPads,
  parkWear,
} from "../../../game/city/park/park.ts";
import { useDaylight } from "../weather/daylight.ts";
import { SIDEWALK_GLOW, sidewalkMaterial } from "../buildings/sidewalkLook.ts";
import { groundMaps, surface, worldMapped } from "../worldTexture.ts";

/** Pond radius (m). */
const R = POND.r;
/** The pond bed, a hair above the lawn so it covers the lawn's cut-out and its corners. */
const BED = GROUND + 0.008;

/**
 * The bank's cross-section from the pond's middle out: `r` meters from the
 * center, height `y`, and how green it is (0 wet mud, 1 mown lawn). The water
 * stands at POND_LEVEL, so the bank breaks the surface at about R - 0.3, peaks
 * at POND_CREST a little past R and rolls down to the lawn by R + 3.
 */
const BANK: readonly (readonly [r: number, y: number, green: number])[] = [
  [0, BED, 0],
  [R - 1.8, BED, 0],
  [R - 0.7, POND_LEVEL - 0.012, 0.02],
  [R - 0.25, POND_LEVEL + 0.02, 0.08],
  [R + 0.35, POND_CREST, 0.3],
  [R + 1.1, POND_CREST - 0.035, 0.6],
  [R + 2.1, GROUND + 0.03, 0.9],
  [R + 3.2, GROUND + 0.006, 1],
];
/** Mud, as a multiplier on the lawn's green photo (linear): dark, wet and brown. */
const MUD = new THREE.Color(0.42, 0.3, 0.2);

/**
 * The lathed bank, its vertex colors blending mud into grass. A lathe's faces
 * point the way its profile turns, so the profile is reversed to run from the
 * lawn in to the middle, which makes the surface face up.
 */
function bankGeometry(): THREE.BufferGeometry {
  const segments = 48;
  const profile = [...BANK].reverse();
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
  const colors = new Float32Array((segments + 1) * profile.length * 3);
  const c = new THREE.Color();
  for (let i = 0; i <= segments; i++)
    profile.forEach(([, , green], j) => {
      c.copy(MUD).lerp(WHITE, green);
      c.toArray(colors, (i * profile.length + j) * 3);
    });
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  g.translate(POND.x, 0, POND.z);
  return g;
}
/** Full green: lerp target of the mud color. */
const WHITE = new THREE.Color(1, 1, 1);

/** A soft-edged, blotchy brown patch on a transparent square: trodden earth. */
function wearTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (g) {
    for (let i = 0; i < 90; i++) {
      // blobs spread over an ellipse, thicker in the middle
      const a = hash(i, 1) * Math.PI * 2;
      const d = Math.sqrt(hash(i, 2)) * 0.82;
      const x = size / 2 + Math.cos(a) * d * size * 0.5;
      const y = size / 2 + Math.sin(a) * d * size * 0.5;
      const r = 6 + hash(i, 3) * 14;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      const alpha = (0.22 + hash(i, 4) * 0.3) * (1.15 - d);
      grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, size, size);
    }
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flat instanced patches on the ground, `place` filling each one's matrix. */
function patches(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
  place: (i: number, m: THREE.Matrix4) => void,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    place(i, m);
    mesh.setMatrixAt(i, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** The fountain's plaza: pavement as the paths' (same world mapping, so it joins them), wet and dark near the basin. */
function plazaGeometry(): THREE.BufferGeometry {
  const g = new THREE.RingGeometry(2.6, PLAZA_R, 40, 5);
  g.rotateX(-Math.PI / 2);
  g.translate(PARK_FOUNTAIN.x, GROUND + 0.004, PARK_FOUNTAIN.z);
  const pos = g.getAttribute("position");
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(
      pos.getX(i) - PARK_FOUNTAIN.x,
      pos.getZ(i) - PARK_FOUNTAIN.z,
    );
    // splashed pavement: dark at the basin, drying out to the plaza's edge
    const dry = THREE.MathUtils.smoothstep(r, 3.6, PLAZA_R - 0.2);
    const k = 0.4 + 0.52 * dry;
    colors.set([k, k, k * 1.02], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/**
 * The fountain, one stone mesh: a round basin `BASIN_RIM` (0.5 m) tall with a 0.4 m wide coping,
 * and inside it a pedestal carrying a shallow bowl and a spout (the water
 * discs and the spray that CityPark.tsx adds are placed to match).
 * Each lathe's profile runs the way its faces point: up the outer wall, across
 * the top, down the inside.
 */
function fountainGeometry(): THREE.BufferGeometry {
  const lathe = (profile: [number, number][], segments: number) =>
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      segments,
    );
  const basin = lathe(
    [
      [3.5, 0],
      [3.5, BASIN_RIM - 0.06],
      [3.44, BASIN_RIM],
      [3.1, BASIN_RIM],
      [3.04, BASIN_RIM - 0.06],
      [3.04, 0.2],
      [0.3, 0.2],
    ],
    40,
  );
  const tier = lathe(
    [
      [0.7, 0.2],
      [0.5, 0.4],
      [0.3, 0.8],
      [0.26, 1.05],
      [0.6, 1.12],
      [1.0, 1.2],
      [1.3, 1.4],
      [1.4, 1.56],
      [1.32, 1.58],
      [1.24, 1.42],
      [0.6, 1.22],
      [0.22, 1.2],
      [0.14, 1.3],
      [0.09, 1.55],
      [0, 1.62],
    ],
    32,
  );
  const g = mergeGeometries([basin, tier], false);
  basin.dispose();
  tier.dispose();
  g.translate(PARK_FOUNTAIN.x, GROUND, PARK_FOUNTAIN.z);
  return g;
}

/** Lily pad base green, varied per pad. */
const LILY = new THREE.Color("#3f6a30");
/** Y axis for the pads' and wear patches' random yaw. */
const UP = new THREE.Vector3(0, 1, 0);

/** The pond (bank, water, lily pads), the worn ground and the fountain plaza. */
export function ParkGround(): JSX.Element {
  const { neon } = useDaylight();
  const parts = useMemo(() => {
    const bank = bankGeometry();
    const bankMaterial = worldMapped(
      new THREE.MeshPhysicalMaterial({
        ...groundMaps("lawn_grass"),
        vertexColors: true,
        roughness: 0.95,
        specularIntensity: 0.15,
        emissive: "#10241a",
        emissiveIntensity: 0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      0.4,
      false,
      0.3,
      true,
    );
    // dark green-brown, glassy: the sky's reflection shows at a low angle
    const water = new THREE.MeshPhysicalMaterial({
      color: "#1f2d22",
      roughness: 0.06,
      metalness: 0,
      // a duller sheen than glass, so the haze does not whiten the pond
      specularIntensity: 0.16,
      transparent: true,
      opacity: 0.93,
    });
    const waterGeometry = new THREE.CircleGeometry(R, 48);
    waterGeometry.rotateX(-Math.PI / 2);
    waterGeometry.translate(POND.x, POND_LEVEL, POND.z);

    const padGeometry = new THREE.CircleGeometry(1, 12);
    padGeometry.rotateX(-Math.PI / 2);
    const padMaterial = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const pads = parkLilyPads();
    const padMesh = patches(padGeometry, padMaterial, pads.length, (i, m) => {
      const p = pads[i];
      if (p)
        m.compose(
          new THREE.Vector3(p.x, POND_LEVEL + 0.012, p.z),
          new THREE.Quaternion().setFromAxisAngle(
            UP,
            hash(i, 85) * Math.PI * 2,
          ),
          new THREE.Vector3(p.r, 1, p.r),
        );
    });
    pads.forEach((_, i) =>
      padMesh.setColorAt(
        i,
        LILY.clone().multiplyScalar(0.8 + hash(i, 86) * 0.5),
      ),
    );

    const wearMap = wearTexture();
    const wearMaterial = new THREE.MeshStandardMaterial({
      map: wearMap,
      color: "#8a6e4b",
      roughness: 1,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const wearGeometry = new THREE.PlaneGeometry(1, 1);
    wearGeometry.rotateX(-Math.PI / 2);
    const wear = parkWear();
    const wearMesh = patches(
      wearGeometry,
      wearMaterial,
      wear.length,
      (i, m) => {
        const w = wear[i];
        if (!w) return;
        m.compose(
          new THREE.Vector3(w.x, GROUND + 0.006, w.z),
          new THREE.Quaternion().setFromAxisAngle(UP, w.yaw),
          new THREE.Vector3(w.w, 1, w.d),
        );
      },
    );

    const plaza = plazaGeometry();
    const plazaMaterial = sidewalkMaterial({ vertexColors: true });
    plazaMaterial.polygonOffset = true;
    plazaMaterial.polygonOffsetFactor = -1;
    plazaMaterial.polygonOffsetUnits = -1;

    const basin = fountainGeometry();
    const basinMaterial = surface("large_sandstone_blocks", {
      scale: 0.7,
      color: "#f0e9dc",
    });

    return {
      basin,
      basinMaterial,
      bank,
      bankMaterial,
      water,
      waterGeometry,
      padGeometry,
      padMaterial,
      padMesh,
      wearMap,
      wearMaterial,
      wearGeometry,
      wearMesh,
      plaza,
      plazaMaterial,
    };
  }, []);
  useEffect(
    () => () => {
      parts.basin.dispose();
      parts.bank.dispose();
      parts.bankMaterial.dispose();
      parts.water.dispose();
      parts.waterGeometry.dispose();
      parts.padGeometry.dispose();
      parts.padMaterial.dispose();
      parts.padMesh.dispose();
      parts.wearMap.dispose();
      parts.wearMaterial.dispose();
      parts.wearGeometry.dispose();
      parts.wearMesh.dispose();
      parts.plaza.dispose();
      parts.plazaMaterial.dispose();
    },
    [parts],
  );
  // dim the water, the decals and the glow with the night
  useEffect(() => {
    parts.water.color.set("#1f2d22").multiplyScalar(1 - 0.6 * neon);
    parts.wearMaterial.color.set("#8a6e4b").multiplyScalar(1 - 0.55 * neon);
    parts.bankMaterial.emissiveIntensity = 0.35 * neon;
    parts.plazaMaterial.emissiveIntensity = SIDEWALK_GLOW * (0.1 + 0.9 * neon);
  }, [parts, neon]);
  return (
    <>
      <mesh
        geometry={parts.basin}
        material={parts.basinMaterial}
        receiveShadow
      />
      <mesh geometry={parts.bank} material={parts.bankMaterial} receiveShadow />
      <mesh geometry={parts.waterGeometry} material={parts.water} />
      <primitive object={parts.padMesh} />
      <primitive object={parts.wearMesh} />
      <mesh
        geometry={parts.plaza}
        material={parts.plazaMaterial}
        receiveShadow
      />
    </>
  );
}
