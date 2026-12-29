// Little Manila plaza and performance nook renderer (issue #1024, spec:
// docs/specs/2026-12-27-little-manila-plaza.md): streams the heritage paving
// inlays, low masonry curbs, bronze lantern poles, swaying capiz festival
// strings, soft night glow pools (zero extra real lights), and BandShell-style
// acoustic stage props behind the open mango-leaf bandstand center. Benches,
// planters, flower boxes, and palms are instanced by CityFurniture.tsx through
// PLAZA_FURNITURE; the capiz luminaire and bandstand come from
// street/MeshyDecor.tsx. Geometry and placements are pure data in
// game/city/events/littleManilaPlaza.ts. The plaza mounts only within
// `plazaNear` range of the player (a wider range on the high tier).
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useState, type JSX } from "react";
import * as THREE from "three";
import {
  LITTLE_MANILA_PLAZA,
  PLAZA_CENTER,
  PLAZA_CURB,
  PLAZA_LANTERNS,
  PLAZA_LUMINAIRE_AT,
  PLAZA_NOOK,
  PLAZA_POLES,
  PLAZA_POLE_HEIGHT,
  PLAZA_STAGE_PROPS,
  PLAZA_STRINGS,
  PLAZA_Y,
  plazaNear,
} from "../../../game/city/events/littleManilaPlaza.ts";
import { useReducedMotion } from "../../motion.ts";
import { AssetSlot } from "../../rooms/shared/AssetBoundary.tsx";
import { Batch } from "../../rooms/shared/batch.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { isMesh } from "../../world/guards.ts";
import { useDetail } from "../../world/quality.ts";
import { disposeInstanced } from "../dispose.ts";
import { fitOf, propParts } from "../instancedProps.ts";
import { usePreloadNear } from "../preloadNear.ts";
import { dimMeshes } from "../street/CityFurniture.tsx";
import { useDaylight } from "../weather/daylight.ts";

/** Model files for the rear stage props (shared with the park band shell). */
const STAGE_URLS = {
  drum: "/models/park/band-drum.glb",
  stand: "/models/park/band-stand.glb",
} as const;
const STAGE_PATHS = [STAGE_URLS.drum, STAGE_URLS.stand];
/** Meters from the plaza center at which the stage models start downloading. */
const PRELOAD_RANGE = 200;
/** Straight segments per sagging festival string. */
const WIRE_SEGMENTS = 12;

/** Festival capiz palette: warm gold, amber, mango-coral, and jade teal. */
const LANTERN_COLORS = ["#ffe184", "#ffb054", "#ff7aa8", "#6be0c6"];

/** Paving, trim and pole colors. */
const PALETTE = {
  terracotta: "#c97a4b",
  limestone: "#eadcc6",
  jade: "#2e7a6d",
  brass: "#cfa042",
  bronze: "#3b2c25",
  coping: "#f2e6d2",
  wire: "#3a2d28",
} as const;

/** Reused math objects so the per-frame lantern sway allocates nothing. */
const scratch = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(1, 1, 1),
  axis: new THREE.Vector3(1, 0, 0),
  c: new THREE.Color(),
};

/** Returns a cloned geometry carrying a uniform vertex color for single-draw batching. */
function tinted(
  geometry: THREE.BufferGeometry,
  hex: string,
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  const c = new THREE.Color(hex);
  const count = g.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Builds a soft radial glow texture for ground light pools (zero real lights). */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2d context unavailable for plaza glow");
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, "rgba(255, 224, 148, 0.95)");
  grad.addColorStop(0.38, "rgba(255, 196, 108, 0.48)");
  grad.addColorStop(0.75, "rgba(255, 168, 86, 0.14)");
  grad.addColorStop(1, "rgba(255, 168, 86, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Merges paving inlays, edge curbs, medallion, and bronze poles into one
 * batched group sharing `material` (vertex colors carry the palette). The
 * plaza spans x0..x1, z0..z1 with its entrance on the north edge (z0, toward
 * the avenue); curbs run along the west, east and south edges. Heights are
 * offsets above `PLAZA_Y` (m), kept a few millimeters apart so layers do not
 * z-fight.
 */
function buildPlazaStatic(material: THREE.Material): THREE.Group {
  const batch = new Batch();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const oct = new THREE.CylinderGeometry(1, 1, 1, 8);
  const pole = new THREE.CylinderGeometry(0.055, 0.075, 1, 8);
  const finial = new THREE.OctahedronGeometry(0.14, 0);

  const add = (
    g: THREE.BufferGeometry,
    color: string,
    position: [number, number, number],
    scale: [number, number, number],
    rotation?: [number, number, number],
  ) => {
    const t = tinted(g, color);
    batch.add(t, material, { position, scale, rotation });
    t.dispose();
  };

  // plaza rectangle: width `w` (x), depth `d` (z), center (cx, cz)
  const { x0, x1, z0, z1 } = LITTLE_MANILA_PLAZA;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const { width: cw, height: ch } = PLAZA_CURB;

  // Low masonry border curbs on west, east, and south (north opens to the sidewalk).
  const curbY = PLAZA_Y + ch / 2;
  add(box, PALETTE.limestone, [x0 + cw / 2, curbY, cz], [cw, ch, d]);
  add(box, PALETTE.limestone, [x1 - cw / 2, curbY, cz], [cw, ch, d]);
  add(box, PALETTE.limestone, [cx, curbY, z1 - cw / 2], [w, ch, cw]);
  // Cream coping caps along the curbs and brass-topped jade corner posts.
  add(
    box,
    PALETTE.coping,
    [x0 + cw / 2, PLAZA_Y + ch + 0.02, cz],
    [cw + 0.06, 0.04, d],
  );
  add(
    box,
    PALETTE.coping,
    [x1 - cw / 2, PLAZA_Y + ch + 0.02, cz],
    [cw + 0.06, 0.04, d],
  );
  add(
    box,
    PALETTE.coping,
    [cx, PLAZA_Y + ch + 0.02, z1 - cw / 2],
    [w + 0.06, 0.04, cw + 0.06],
  );
  for (const [bx, bz] of [
    [x0 + cw / 2, z0 + cw / 2],
    [x1 - cw / 2, z0 + cw / 2],
    [x0 + cw / 2, z1 - cw / 2],
    [x1 - cw / 2, z1 - cw / 2],
  ] as const) {
    add(box, PALETTE.jade, [bx, PLAZA_Y + 0.16, bz], [0.46, 0.32, 0.46]);
    add(box, PALETTE.brass, [bx, PLAZA_Y + 0.34, bz], [0.5, 0.05, 0.5]);
  }

  // Terracotta border apron inlay framing the cream plaza paving.
  const inlayY = PLAZA_Y + 0.008;
  const band = 0.7;
  add(
    box,
    PALETTE.terracotta,
    [x0 + cw + band / 2, inlayY, cz],
    [band, 0.016, d - cw],
  );
  add(
    box,
    PALETTE.terracotta,
    [x1 - cw - band / 2, inlayY, cz],
    [band, 0.016, d - cw],
  );
  add(
    box,
    PALETTE.terracotta,
    [cx, inlayY, z1 - cw - band / 2],
    [w - cw * 2, 0.016, band],
  );
  add(
    box,
    PALETTE.terracotta,
    [cx, inlayY, z0 + 0.45],
    [w - cw * 2, 0.016, 0.55],
  );

  // Central promenade runner leading straight from the avenue sidewalk to the nook.
  const runZ0 = z0 + 0.7;
  const runZ1 = PLAZA_NOOK.z - 2.6;
  const runLen = runZ1 - runZ0;
  const runMidZ = (runZ0 + runZ1) / 2;
  add(
    box,
    PALETTE.limestone,
    [PLAZA_NOOK.x, PLAZA_Y + 0.01, runMidZ],
    [3.6, 0.018, runLen],
  );
  add(
    box,
    PALETTE.brass,
    [PLAZA_NOOK.x - 1.88, PLAZA_Y + 0.012, runMidZ],
    [0.14, 0.02, runLen],
  );
  add(
    box,
    PALETTE.brass,
    [PLAZA_NOOK.x + 1.88, PLAZA_Y + 0.012, runMidZ],
    [0.14, 0.02, runLen],
  );

  // Forecourt diamond motif (z 19.6 is a hand-placed spot in front of the nook) echoing woven capiz latticework.
  add(
    box,
    PALETTE.jade,
    [PLAZA_NOOK.x, PLAZA_Y + 0.013, 19.6],
    [3.1, 0.018, 3.1],
    [0, Math.PI / 4, 0],
  );
  add(
    box,
    PALETTE.terracotta,
    [PLAZA_NOOK.x, PLAZA_Y + 0.015, 19.6],
    [2.1, 0.018, 2.1],
    [0, Math.PI / 4, 0],
  );
  add(
    box,
    PALETTE.brass,
    [PLAZA_NOOK.x, PLAZA_Y + 0.017, 19.6],
    [0.9, 0.018, 0.9],
    [0, Math.PI / 4, 0],
  );

  // Octagonal heritage mosaic medallion under the mango-leaf bandstand.
  const ny = PLAZA_Y;
  add(
    oct,
    PALETTE.brass,
    [PLAZA_NOOK.x, ny + 0.012, PLAZA_NOOK.z],
    [3.35, 0.024, 3.35],
  );
  add(
    oct,
    PALETTE.jade,
    [PLAZA_NOOK.x, ny + 0.016, PLAZA_NOOK.z],
    [3.12, 0.026, 3.12],
  );
  add(
    oct,
    PALETTE.terracotta,
    [PLAZA_NOOK.x, ny + 0.02, PLAZA_NOOK.z],
    [2.62, 0.028, 2.62],
  );
  add(
    oct,
    PALETTE.limestone,
    [PLAZA_NOOK.x, ny + 0.024, PLAZA_NOOK.z],
    [2.2, 0.03, 2.2],
  );

  // Four slim bronze lantern-string poles with stone plinth collars and finials.
  for (const [px, pz] of PLAZA_POLES) {
    add(box, PALETTE.limestone, [px, PLAZA_Y + 0.14, pz], [0.28, 0.28, 0.28]);
    add(
      pole,
      PALETTE.bronze,
      [px, PLAZA_Y + PLAZA_POLE_HEIGHT / 2, pz],
      [1, PLAZA_POLE_HEIGHT, 1],
    );
    add(
      finial,
      PALETTE.brass,
      [px, PLAZA_Y + PLAZA_POLE_HEIGHT + 0.1, pz],
      [1, 1.3, 1],
    );
  }

  for (const g of [box, oct, pole, finial]) g.dispose();
  const group = batch.build();
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) obj.receiveShadow = true;
  });
  return group;
}

/** Builds the festival strings as `WIRE_SEGMENTS` thin boxes each, along a parabolic sag, as one instanced mesh. */
function buildWires(): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(0.03, 0.03, 1);
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.wire });
  const total = PLAZA_STRINGS.length * WIRE_SEGMENTS;
  const mesh = new THREE.InstancedMesh(geo, mat, total);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const zAxis = new THREE.Vector3(0, 0, 1);
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const m = new THREE.Matrix4();
  let idx = 0;
  for (const str of PLAZA_STRINGS) {
    for (let i = 0; i < WIRE_SEGMENTS; i++) {
      const t0 = i / WIRE_SEGMENTS;
      const t1 = (i + 1) / WIRE_SEGMENTS;
      a.set(
        str.from[0] + (str.to[0] - str.from[0]) * t0,
        str.y - str.sag * 4 * t0 * (1 - t0),
        str.from[1] + (str.to[1] - str.from[1]) * t0,
      );
      b.set(
        str.from[0] + (str.to[0] - str.from[0]) * t1,
        str.y - str.sag * 4 * t1 * (1 - t1),
        str.from[1] + (str.to[1] - str.from[1]) * t1,
      );
      mid.addVectors(a, b).multiplyScalar(0.5);
      dir.subVectors(b, a);
      const len = dir.length();
      q.setFromUnitVectors(zAxis, dir.normalize());
      m.compose(mid, q, s.set(1, 1, len));
      mesh.setMatrixAt(idx++, m);
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

/** Instanced acoustic drum and music stands grounded on the rear nook arc, dimmed at night with the city. */
function StageProps(): JSX.Element {
  const gltfs = useGLTF(STAGE_PATHS);
  const { neon } = useDaylight();
  const parts = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    const drumScene = gltfs[0]?.scene;
    const standScene = gltfs[1]?.scene;
    const surfaceY = PLAZA_Y + 0.039;
    if (drumScene) {
      const fit = fitOf(drumScene);
      const drumSpots = PLAZA_STAGE_PROPS.filter((p) => p.kind === "drum").map(
        (p) => ({
          x: p.at[0],
          y: surfaceY - fit.floor * p.scale,
          z: p.at[1],
          yaw: p.yaw,
          scale: p.scale,
        }),
      );
      if (drumSpots.length > 0) out.push(...propParts(drumScene, drumSpots));
    }
    if (standScene) {
      const fit = fitOf(standScene);
      const standSpots = PLAZA_STAGE_PROPS.filter(
        (p) => p.kind === "stand",
      ).map((p) => ({
        x: p.at[0],
        y: surfaceY - fit.floor * p.scale,
        z: p.at[1],
        yaw: p.yaw,
        scale: p.scale,
      }));
      if (standSpots.length > 0) out.push(...propParts(standScene, standSpots));
    }
    return out;
  }, [gltfs]);
  useEffect(() => () => disposeInstanced(parts, true), [parts]);
  useEffect(() => dimMeshes(parts, 1 - 0.45 * neon), [parts, neon]);
  return (
    <>
      {parts.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  );
}

/** Streamed Little Manila plaza dressing, lights, and acoustic stage props. */
export function LittleManilaPlaza({
  player,
}: {
  player: Player;
}): JSX.Element | null {
  const tier = useDetail() === "low" ? "low" : "high";
  const [near, setNear] = useState(false);
  useFrame(() => {
    const now = plazaNear(player.pos.x, player.pos.z, tier);
    if (now !== near) setNear(now);
  });
  usePreloadNear(player, PLAZA_CENTER, PRELOAD_RANGE, STAGE_PATHS);
  return near ? <PlazaContent /> : null;
}

/** The plaza's meshes, lanterns, glow pools and stage props; mounted only when the player is near. */
function PlazaContent(): JSX.Element {
  const calm = useReducedMotion();
  const { neon } = useDaylight();

  const solidMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.78,
        metalness: 0.08,
      }),
    [],
  );
  const plazaStatic = useMemo(() => buildPlazaStatic(solidMat), [solidMat]);
  const wires = useMemo(() => buildWires(), []);

  const lanterns = useMemo(() => {
    const geo = new THREE.OctahedronGeometry(0.16, 0).scale(1, 1.35, 0.75);
    const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
    const mesh = new THREE.InstancedMesh(geo, mat, PLAZA_LANTERNS.length);
    mesh.frustumCulled = false;
    return mesh;
  }, []);

  const glowTex = useMemo(() => makeGlowTexture(), []);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [glowTex],
  );
  const glowGeo = useMemo(() => new THREE.PlaneGeometry(1, 1), []);

  // Brighten festival capiz lanterns at dusk/night while keeping warm daylight color.
  useEffect(() => {
    const boost = 0.72 + neon * 1.1;
    PLAZA_LANTERNS.forEach((_, i) => {
      scratch.c
        .set(LANTERN_COLORS[i % LANTERN_COLORS.length])
        .multiplyScalar(boost);
      lanterns.setColorAt(i, scratch.c);
    });
    if (lanterns.instanceColor) lanterns.instanceColor.needsUpdate = true;
    glowMat.opacity = neon * 0.34;
  }, [lanterns, glowMat, neon]);

  useEffect(
    () => () => {
      plazaStatic.traverse((obj) => {
        if (isMesh(obj)) obj.geometry.dispose();
      });
      solidMat.dispose();
      wires.geometry.dispose();
      [wires.material].flat().forEach((m) => m.dispose());
      wires.dispose();
      lanterns.geometry.dispose();
      [lanterns.material].flat().forEach((m) => m.dispose());
      lanterns.dispose();
      glowGeo.dispose();
      glowMat.dispose();
      glowTex.dispose();
    },
    [plazaStatic, solidMat, wires, lanterns, glowGeo, glowMat, glowTex],
  );

  // Subtle swaying motion on hanging capiz lanterns (reuses scratch objects; frozen under reduced motion).
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    const { m, q, p, s, axis } = scratch;
    for (let i = 0; i < PLAZA_LANTERNS.length; i++) {
      const l = PLAZA_LANTERNS[i];
      const swing = calm ? 0 : Math.sin(t * 1.15 + l.phase) * 0.1;
      q.setFromAxisAngle(axis, swing);
      m.compose(p.set(l.x, l.y - 0.2, l.z), q, s);
      lanterns.setMatrixAt(i, m);
    }
    lanterns.instanceMatrix.needsUpdate = true;
  });

  return (
    <group name="little-manila-plaza">
      <primitive object={plazaStatic} />
      <primitive object={wires} />
      <primitive object={lanterns} />
      {/* Soft warm night glow pools (additive decals, zero real lights). */}
      <mesh
        geometry={glowGeo}
        material={glowMat}
        rotation-x={-Math.PI / 2}
        position={[
          PLAZA_LUMINAIRE_AT[0],
          PLAZA_Y + 0.032,
          PLAZA_LUMINAIRE_AT[1],
        ]}
        scale={[7.2, 7.2, 1]}
        visible={neon > 0.05}
      />
      <mesh
        geometry={glowGeo}
        material={glowMat}
        rotation-x={-Math.PI / 2}
        position={[PLAZA_NOOK.x, PLAZA_Y + 0.044, PLAZA_NOOK.z]}
        scale={[8.2, 8.2, 1]}
        visible={neon > 0.05}
      />
      <AssetSlot fallback={null}>
        <Suspense fallback={null}>
          <StageProps />
        </Suspense>
      </AssetSlot>
    </group>
  );
}
