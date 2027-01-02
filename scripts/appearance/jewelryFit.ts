// Measures each shipped garment's front neck opening and wrist coverage, and
// every necklace's rest drop. Run after updating doll or garment models.
// node --experimental-strip-types scripts/appearance/jewelryFit.ts
import { readFileSync, writeFileSync } from "node:fs";
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
  type Object3D,
} from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { isBone, isSkinnedMesh } from "../../src/client/world/guards.ts";
import { JEWELRY } from "../../src/game/avatar/jewelry.ts";
import { GARMENTS, garmentAsset } from "../../src/game/avatar/wardrobe.ts";
import type {
  GarmentCoverage,
  JewelryFitProfile,
} from "../../src/game/avatar/jewelryFit.ts";
import { geometryOnly } from "./geometryOnly.ts";

const DOLL = new URL("../../public/models/doll/", import.meta.url);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
const material = new MeshBasicMaterial({ side: DoubleSide });
const ray = new Raycaster();

/** Makes a raycast surface from the model's posed rest vertices. */
async function readModel(file: string, skinOnly = false) {
  const bytes = Uint8Array.from(readFileSync(new URL(file, DOLL)));
  const { scene } = await loader.parseAsync(geometryOnly(bytes), "");
  scene.updateMatrixWorld(true);
  const surfaces: Mesh[] = [];
  const bones = new Map<string, Vector3>();
  scene.traverse((o: Object3D) => {
    if (isBone(o)) bones.set(o.name, o.getWorldPosition(new Vector3()));
    if (!isSkinnedMesh(o) || (skinOnly && !/body/i.test(o.name))) return;
    const count = o.geometry.getAttribute("position").count;
    const rest = new Float32Array(count * 3);
    const point = new Vector3();
    for (let i = 0; i < count; i++) {
      o.getVertexPosition(i, point);
      o.localToWorld(point).toArray(rest, i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(rest, 3));
    if (o.geometry.index) g.setIndex(o.geometry.index.clone());
    surfaces.push(new Mesh(g, material));
  });
  return { surfaces, bones };
}

/** Name of a landmark in the shipped model's skeleton. */
function joint(bones: Map<string, Vector3>, name: string) {
  const point = bones.get("mixamorig" + name);
  if (!point) throw new Error("Missing joint " + name);
  return point;
}

function hit(surfaces: Mesh[], at: Vector3, direction: Vector3, far = 0.5) {
  ray.set(at, direction);
  ray.far = far;
  return ray.intersectObjects(surfaces, false)[0]?.distance;
}

/** Sample the body's own front surface once per body. Every garment is
 * measured against an identical set of rays. */
function frontRows(body: Mesh[], neck: Vector3) {
  const direction = new Vector3(0, 0, -1);
  const rows = [];
  for (let depth = -0.06; depth < 0.4; depth += 0.005) {
    const samples = [-0.012, 0, 0.012].map((x) => {
      const at = new Vector3(x, neck.y - depth, neck.z + 0.4);
      return { at, skin: hit(body, at, direction) };
    });
    rows.push({ depth, samples });
  }
  return rows;
}

/** Measure the uppermost continuous center-front cloth below the neck joint.
 * Ignore back-only intersections and sparse drawstrings by requiring coverage
 * on two of three nearby front rays on consecutive 5 mm rows. */
function neckline(garment: Mesh[], rows: ReturnType<typeof frontRows>) {
  const direction = new Vector3(0, 0, -1);
  let covered = false;
  let opening: number | null = null;
  let clearance = 0;
  for (const { depth, samples } of rows) {
    const hits = samples.flatMap(({ at, skin }) => {
      if (skin === undefined) return [];
      const cloth = hit(garment, at, direction);
      return cloth !== undefined && cloth <= skin + 0.002 ? [skin - cloth] : [];
    });
    const row = hits.length >= 2;
    if (covered && row && opening === null)
      opening = Math.round((depth - 0.005) * 1000) / 1000;
    if (row && depth < 0.22) clearance = Math.max(clearance, ...hits);
    covered = row;
  }
  return {
    neckline: opening,
    neckClearance: Math.round(clearance * 1000) / 1000,
  };
}

/** Sleeve thickness from skin at watch-band and bracelet sections. Count
 * rays around the wrist to avoid treating another garment part as a cuff. */
function sleeve(garment: Mesh[], body: Mesh[], hand: Vector3, fore: Vector3) {
  const axis = hand.clone().sub(fore).normalize();
  const u = new Vector3(0, 0, 1).cross(axis).normalize();
  const v = axis.clone().cross(u);
  let covered = false;
  let clearance = 0;
  for (const back of [0.012, 0.026]) {
    const at = hand.clone().addScaledVector(axis, -back);
    const hits: number[] = [];
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      const direction = u
        .clone()
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(v, Math.sin(angle));
      const skin = hit(body, at, direction, 0.085);
      const cloth = hit(garment, at, direction, 0.085);
      if (skin !== undefined && cloth !== undefined && cloth >= skin - 0.002)
        hits.push(cloth - skin);
    }
    if (hits.length >= 4) {
      covered = true;
      clearance = Math.max(clearance, ...hits);
    }
  }
  return { covered, clearance: Math.round(clearance * 1000) / 1000 };
}

/** Front-most low point includes pendants, measured below the neck joint. */
function drop(surfaces: Mesh[], neck: Vector3) {
  let bottom = Infinity;
  for (const mesh of surfaces) {
    const pts = mesh.geometry.getAttribute("position");
    for (let i = 0; i < pts.count; i++)
      if (pts.getZ(i) >= neck.z && Math.abs(pts.getX(i)) < 0.07)
        bottom = Math.min(bottom, pts.getY(i));
  }
  if (!Number.isFinite(bottom))
    throw new Error("Jewelry has no front vertices");
  return Math.round((neck.y - bottom) * 1000) / 1000;
}

const profiles: Record<string, JewelryFitProfile> = {};
for (const suffix of ["", "-m"]) {
  const body = await readModel(`body${suffix}.glb`, true);
  const neck = joint(body.bones, "Neck");
  const left = [
    joint(body.bones, "LeftHand"),
    joint(body.bones, "LeftForeArm"),
  ] as const;
  const right = [
    joint(body.bones, "RightHand"),
    joint(body.bones, "RightForeArm"),
  ] as const;
  const profile: JewelryFitProfile = { garments: {}, drops: {} };
  const rows = frontRows(body.surfaces, neck);
  for (const garment of GARMENTS) {
    if (
      garment.slot !== "top" &&
      garment.slot !== "dress" &&
      garment.slot !== "outer"
    )
      continue;
    const asset = garmentAsset(garment.slot, garment.id);
    const { surfaces } = await readModel(`${asset.model}${suffix}.glb`);
    const l = sleeve(surfaces, body.surfaces, ...left);
    const r = sleeve(surfaces, body.surfaces, ...right);
    const coverage: GarmentCoverage = {
      ...neckline(surfaces, rows),
      sleeveL: l.covered,
      sleeveR: r.covered,
      wristClearanceL: l.clearance,
      wristClearanceR: r.clearance,
    };
    profile.garments[garment.id] = coverage;
    for (const mesh of surfaces) mesh.geometry.dispose();
  }
  for (const piece of JEWELRY) {
    if (piece.kind !== "necklace" && piece.kind !== "collar") continue;
    const { surfaces } = await readModel(`jewelry-${piece.id}${suffix}.glb`);
    profile.drops[piece.id] = drop(surfaces, neck);
    for (const mesh of surfaces) mesh.geometry.dispose();
  }
  profiles[suffix] = profile;
}
writeFileSync(
  new URL("jewelry-fit.json", DOLL),
  JSON.stringify(profiles) + "\n",
);
console.log("Measured both bodies' garment coverage and necklace drops");
