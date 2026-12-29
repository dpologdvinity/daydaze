// Dev-only 3D overlay showing sneeze/cough infection cones and distance lines
// between the player and nearby characters. Mounted by DevProbe. Its geometry,
// materials and marker slots are built once and reused; the per-frame update
// writes into them, though the reach query still builds a small record per
// nearby character (collectReachCharacters), so the frame is not allocation-free.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  COUGH_MAX_DIST,
  SNEEZE_HALF_ANGLE,
  SNEEZE_MAX_DIST,
  isSick,
  sickAvoidance,
} from "../../../game/health/cold.ts";
import {
  measureColdReachInto,
  type ReachCharacter,
  type ReachEntry,
} from "../../../game/health/coldReach.ts";
import type { Player } from "../PlayerController.tsx";
import { coldDesk, collectReachCharacters } from "../cold.ts";

/** Characters shown at once (the nearest by reach), and germ clouds shown (matches cold.ts MAX_GERM_CLOUDS). */
const MAX_MARKERS = 8;
const MAX_CLOUDS = 24;
/** Segments of a cone's arc and of a ring. */
const ARC_SEGMENTS = 16;
const RING_SEGMENTS = 32;
/** Heights (meters) above the player's feet for cones and lines, so layers do not z-fight. */
const Y_CONE = 0.06;
const Y_LINE = 0.08;

// Colors: danger = in a sneeze's path or a sick source, range = inside range,
// avoid = inside the player's avoidance radius, safe = out of reach, masked =
// player protected by a mask, cloud = lingering germ cloud.
const COLOR_DANGER = 0xff4d4f;
const COLOR_RANGE = 0xffa940;
const COLOR_AVOID = 0xfadb14;
const COLOR_SAFE = 0x40a9ff;
const COLOR_MASKED = 0x52c41a;
const COLOR_CLOUD = 0xb37feb;

/** Builds a ground-plane sector centered at origin pointing along +Z. */
function makeSectorGeometry(radius: number): THREE.BufferGeometry {
  const positions = new Float32Array((ARC_SEGMENTS + 2) * 3);
  const indices: number[] = [];
  for (let i = 0; i <= ARC_SEGMENTS; i++) {
    const a = -SNEEZE_HALF_ANGLE + (2 * SNEEZE_HALF_ANGLE * i) / ARC_SEGMENTS;
    const o = (i + 1) * 3;
    positions[o] = Math.sin(a) * radius;
    positions[o + 1] = 0;
    positions[o + 2] = Math.cos(a) * radius;
    if (i < ARC_SEGMENTS) indices.push(0, i + 1, i + 2);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geom.setIndex(indices);
  return geom;
}

/** Builds a unit-radius ground ring loop in the XZ plane. */
function makeUnitRingGeometry(): THREE.BufferGeometry {
  const positions = new Float32Array(RING_SEGMENTS * 3);
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const a = (i / RING_SEGMENTS) * Math.PI * 2;
    positions[i * 3] = Math.cos(a);
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = Math.sin(a);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  return geom;
}

/** The reusable meshes for one nearby character: ring, sneeze and cough cones, and a line to the player. */
type MarkerSlot = {
  group: THREE.Group;
  ring: THREE.LineLoop;
  ringMat: THREE.LineBasicMaterial;
  sneezeCone: THREE.Mesh;
  sneezeMat: THREE.MeshBasicMaterial;
  coughCone: THREE.Mesh;
  coughMat: THREE.MeshBasicMaterial;
  line: THREE.Line;
  lineGeom: THREE.BufferGeometry;
  linePos: Float32Array;
  lineMat: THREE.LineBasicMaterial;
};

/** The reusable disc and ring for one germ cloud. */
type CloudSlot = {
  disc: THREE.Mesh;
  discMat: THREE.MeshBasicMaterial;
  ring: THREE.LineLoop;
  ringMat: THREE.LineBasicMaterial;
};

/**
 * Draws the infection geometry: the player's own sneeze and cough cones and
 * avoidance ring, a marker and line per nearby character, and each germ cloud
 * (fading as it expires). Hidden unless `coldDesk.showInfectionRange` is on.
 */
export function ColdReachOverlay({ player }: { player: Player }) {
  const rootRef = useRef<THREE.Group>(null);
  // reused buffers for the reach query, so frames do not rebuild the arrays
  const charsRef = useRef<ReachCharacter[]>([]);
  const entriesRef = useRef<ReachEntry[]>([]);
  const playerRef = useRef({ x: 0, z: 0, yaw: 0, masked: false });
  const optsRef = useRef({ limit: MAX_MARKERS, avoidRadius: 0 });
  // every geometry, material and mesh, created once and disposed on unmount
  const rig = useMemo(() => {
    const sneezeGeom = makeSectorGeometry(SNEEZE_MAX_DIST);
    const coughGeom = makeSectorGeometry(COUGH_MAX_DIST);
    const ringGeom = makeUnitRingGeometry();

    const pSneezeMat = new THREE.MeshBasicMaterial({
      color: COLOR_DANGER,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const pCoughMat = new THREE.MeshBasicMaterial({
      color: COLOR_RANGE,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    const pAvoidMat = new THREE.LineBasicMaterial({
      color: COLOR_AVOID,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
    });
    const pGroup = new THREE.Group();
    const pSneeze = new THREE.Mesh(sneezeGeom, pSneezeMat);
    const pCough = new THREE.Mesh(coughGeom, pCoughMat);
    const pAvoid = new THREE.LineLoop(ringGeom, pAvoidMat);
    pSneeze.position.y = Y_CONE;
    pCough.position.y = Y_CONE + 0.005;
    pAvoid.position.y = Y_CONE + 0.01;
    pSneeze.renderOrder = 996;
    pCough.renderOrder = 997;
    pAvoid.renderOrder = 998;
    pGroup.add(pSneeze, pCough);

    const markers: MarkerSlot[] = [];
    for (let i = 0; i < MAX_MARKERS; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const ringMat = new THREE.LineBasicMaterial({
        color: COLOR_SAFE,
        transparent: true,
        opacity: 0.75,
        depthTest: false,
      });
      const ring = new THREE.LineLoop(ringGeom, ringMat);
      ring.scale.setScalar(SNEEZE_MAX_DIST);
      ring.position.y = Y_CONE;
      ring.renderOrder = 995;

      const sneezeMat = new THREE.MeshBasicMaterial({
        color: COLOR_RANGE,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
      });
      const sneezeCone = new THREE.Mesh(sneezeGeom, sneezeMat);
      sneezeCone.position.y = Y_CONE;
      sneezeCone.renderOrder = 994;

      const coughMat = new THREE.MeshBasicMaterial({
        color: COLOR_DANGER,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
      });
      const coughCone = new THREE.Mesh(coughGeom, coughMat);
      coughCone.position.y = Y_CONE + 0.004;
      coughCone.renderOrder = 994;

      group.add(ring, sneezeCone, coughCone);

      const linePos = new Float32Array(6);
      const lineGeom = new THREE.BufferGeometry();
      lineGeom.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
      const lineMat = new THREE.LineBasicMaterial({
        color: COLOR_SAFE,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      });
      const line = new THREE.Line(lineGeom, lineMat);
      line.visible = false;
      line.frustumCulled = false;
      line.renderOrder = 998;

      markers.push({
        group,
        ring,
        ringMat,
        sneezeCone,
        sneezeMat,
        coughCone,
        coughMat,
        line,
        lineGeom,
        linePos,
        lineMat,
      });
    }

    const cloudDiscGeom = new THREE.CircleGeometry(1, RING_SEGMENTS);
    cloudDiscGeom.rotateX(-Math.PI / 2);
    const clouds: CloudSlot[] = [];
    for (let i = 0; i < MAX_CLOUDS; i++) {
      const discMat = new THREE.MeshBasicMaterial({
        color: COLOR_CLOUD,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(cloudDiscGeom, discMat);
      disc.visible = false;
      disc.renderOrder = 993;

      const ringMat = new THREE.LineBasicMaterial({
        color: COLOR_CLOUD,
        transparent: true,
        opacity: 0.65,
        depthTest: false,
      });
      const ring = new THREE.LineLoop(ringGeom, ringMat);
      ring.visible = false;
      ring.renderOrder = 994;

      clouds.push({ disc, discMat, ring, ringMat });
    }

    return {
      sneezeGeom,
      coughGeom,
      ringGeom,
      cloudDiscGeom,
      pGroup,
      pSneezeMat,
      pCoughMat,
      pAvoid,
      pAvoidMat,
      markers,
      clouds,
    };
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    root.add(rig.pGroup, rig.pAvoid);
    for (const m of rig.markers) root.add(m.group, m.line);
    for (const c of rig.clouds) root.add(c.disc, c.ring);
    return () => {
      root.remove(rig.pGroup, rig.pAvoid);
      for (const m of rig.markers) {
        root.remove(m.group, m.line);
        m.ringMat.dispose();
        m.sneezeMat.dispose();
        m.coughMat.dispose();
        m.lineGeom.dispose();
        m.lineMat.dispose();
      }
      for (const c of rig.clouds) {
        root.remove(c.disc, c.ring);
        c.discMat.dispose();
        c.ringMat.dispose();
      }
      rig.sneezeGeom.dispose();
      rig.coughGeom.dispose();
      rig.ringGeom.dispose();
      rig.cloudDiscGeom.dispose();
      rig.pSneezeMat.dispose();
      rig.pCoughMat.dispose();
      rig.pAvoidMat.dispose();
    };
  }, [rig]);

  useFrame(() => {
    const root = rootRef.current;
    if (!root) return;
    const on = coldDesk.showInfectionRange;
    root.visible = on;
    if (!on) return;

    const px = player.pos.x;
    const py = player.pos.y;
    const pz = player.pos.z;
    const playerYaw = coldDesk.yaw;
    const masked = coldDesk.cold.masked;
    const now = Date.now();
    const playerSick = isSick(coldDesk.cold, now);
    const avoid = sickAvoidance(coldDesk.cold, now);

    rig.pGroup.position.set(px, py, pz);
    rig.pGroup.rotation.y = playerYaw;
    const pColor = masked
      ? COLOR_MASKED
      : playerSick
        ? COLOR_DANGER
        : COLOR_SAFE;
    rig.pSneezeMat.color.setHex(pColor);
    rig.pCoughMat.color.setHex(
      masked ? COLOR_MASKED : playerSick ? COLOR_RANGE : COLOR_SAFE,
    );

    rig.pAvoid.visible = avoid.radius > 0;
    if (avoid.radius > 0) {
      rig.pAvoid.position.set(px, py + Y_CONE + 0.01, pz);
      rig.pAvoid.scale.setScalar(avoid.radius);
    }

    const pArg = playerRef.current;
    pArg.x = px;
    pArg.z = pz;
    pArg.yaw = playerYaw;
    pArg.masked = masked;
    const oArg = optsRef.current;
    oArg.avoidRadius = avoid.radius;
    const count = measureColdReachInto(
      pArg,
      collectReachCharacters(now, charsRef.current),
      entriesRef.current,
      oArg,
    );

    for (let i = 0; i < MAX_MARKERS; i++) {
      const m = rig.markers[i];
      if (i >= count) {
        m.group.visible = false;
        m.line.visible = false;
        continue;
      }
      const e = entriesRef.current[i];
      const active =
        (playerSick && e.outSneeze > 0) ||
        (e.sick && e.inSneeze !== null && e.inSneeze > 0);
      const color = active
        ? COLOR_DANGER
        : e.inSneezeRange
          ? COLOR_RANGE
          : e.inAvoidRadius
            ? COLOR_AVOID
            : COLOR_SAFE;

      m.group.visible = true;
      m.group.position.set(e.x, py, e.z);
      m.ringMat.color.setHex(e.sick ? COLOR_DANGER : color);

      if (e.yaw !== undefined) {
        m.sneezeCone.visible = true;
        m.coughCone.visible = true;
        m.group.rotation.y = e.yaw;
        m.sneezeMat.color.setHex(e.sick ? COLOR_DANGER : COLOR_RANGE);
        m.coughMat.color.setHex(e.sick ? COLOR_DANGER : COLOR_SAFE);
      } else {
        m.sneezeCone.visible = false;
        m.coughCone.visible = false;
        m.group.rotation.y = 0;
      }

      m.line.visible = true;
      m.lineMat.color.setHex(color);
      m.linePos[0] = px;
      m.linePos[1] = py + Y_LINE;
      m.linePos[2] = pz;
      m.linePos[3] = e.x;
      m.linePos[4] = py + Y_LINE;
      m.linePos[5] = e.z;
      const attr = m.lineGeom.getAttribute("position");
      attr.needsUpdate = true;
    }

    const activeClouds = coldDesk.germClouds;
    for (let i = 0; i < MAX_CLOUDS; i++) {
      const slot = rig.clouds[i];
      const cloud = activeClouds[i];
      if (!cloud || now < cloud.createdAt || now >= cloud.expiresAt) {
        slot.disc.visible = false;
        slot.ring.visible = false;
        continue;
      }
      const life = cloud.expiresAt - cloud.createdAt;
      const frac =
        life > 0 ? Math.max(0, 1 - (now - cloud.createdAt) / life) : 0;
      const y = py + Y_CONE + 0.015;
      slot.disc.visible = true;
      slot.ring.visible = true;
      slot.disc.position.set(cloud.pos[0], y, cloud.pos[1]);
      slot.ring.position.set(cloud.pos[0], y + 0.002, cloud.pos[1]);
      slot.disc.scale.setScalar(cloud.radius);
      slot.ring.scale.setScalar(cloud.radius);
      slot.discMat.opacity = 0.08 + 0.24 * frac;
      slot.ringMat.opacity = 0.2 + 0.55 * frac;
    }
  });

  return <group ref={rootRef} visible={false} name="dev-cold-reach" />;
}
