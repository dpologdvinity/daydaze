// The jewelry a doll wears beyond piercings: earrings, necklaces, rings,
// bracelets, watches and anklets (src/game/jewelry.ts). Each worn piece is a
// small skinned model fitted to her body (art/doll/blender/jewelry.py), so it
// bends with every pose and body slider. Its parts are recolored for the
// slot's metal and stone and merged with every other piece's into one mesh
// per bucket (jewelryParts.ts), so a whole set costs at most four draw calls.
// Jewelry is a pixel or two past the LOD distance, so far dolls hide it.
import { useFrame } from "@react-three/fiber";
import { use, useEffect, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import type { Jewelry } from "../../../game/jewelry.ts";
import { isMesh, isSkinnedMesh } from "../../world/guards.ts";
import { useGraphics, useQuality } from "../../world/quality.ts";
import {
  jewelryFiles,
  partTint,
  type JewelryBucket,
  type WornFile,
} from "./jewelryParts.ts";
import { mergeGarments, type Piece } from "./mergeGarments.ts";

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
// each model is parsed once however many sets it's worn in, and each set of
// files resolves once, so a re-render never starts a new load
const models = new Map<string, Promise<THREE.Object3D>>();
const sets = new Map<string, Promise<THREE.Object3D[]>>();

/** One model's scene; a file that fails to load shows nothing, and is tried
 * again the next time a set wants it. */
function loadModel(url: string): Promise<THREE.Object3D> {
  let model = models.get(url);
  if (!model) {
    model = loader.loadAsync(url).then(
      (gltf) => gltf.scene,
      (err: unknown) => {
        console.warn("jewelry model failed to load", url, err);
        models.delete(url);
        for (const key of sets.keys())
          if (key.split("|").includes(url)) sets.delete(key);
        return new THREE.Group();
      },
    );
    models.set(url, model);
  }
  return model;
}

/** Every model of a set, in order. */
function loadSet(urls: readonly string[]): Promise<THREE.Object3D[]> {
  const key = urls.join("|");
  let set = sets.get(key);
  if (!set) {
    set = Promise.all(urls.map(loadModel));
    sets.set(key, set);
  }
  return set;
}

/** Each bucket's surface; `rich` (above the low tier) gives stones and
 * pearls a clear coat that catches highlights. */
function bucketMaterial(bucket: JewelryBucket, rich: boolean): THREE.Material {
  switch (bucket) {
    case "shine":
      return new THREE.MeshStandardMaterial({
        vertexColors: true,
        metalness: 1,
        roughness: 0.24,
      });
    case "gem":
      return rich
        ? new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            roughness: 0.04,
            clearcoat: 1,
            clearcoatRoughness: 0.02,
            ior: 2.0,
            envMapIntensity: 1.6,
          })
        : new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.06,
            envMapIntensity: 1.6,
          });
    case "pearl":
      return rich
        ? new THREE.MeshPhysicalMaterial({
            vertexColors: true,
            roughness: 0.32,
            clearcoat: 0.8,
            clearcoatRoughness: 0.12,
            iridescence: 0.35,
            sheen: 0.4,
          })
        : new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.3,
          });
    case "matte":
      return new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.62,
      });
  }
}

/** A model's skinned parts, re-bound to the doll's own bones. */
function rebound(
  scene: THREE.Object3D,
  bones: Map<string, THREE.Bone>,
): THREE.SkinnedMesh[] {
  const out: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => {
    if (!isSkinnedMesh(o)) return;
    const mesh = o.clone();
    mesh.bind(
      new THREE.Skeleton(
        o.skeleton.bones.map((b) => bones.get(b.name) ?? b),
        o.skeleton.boneInverses,
      ),
      o.bindMatrix,
    );
    out.push(mesh);
  });
  return out;
}

/** The merged meshes for the worn files: one per bucket in use (or one per
 * part, should a merge fail). */
function buildJewelry(
  files: readonly WornFile[],
  scenes: readonly THREE.Object3D[],
  bones: Map<string, THREE.Bone>,
  rich: boolean,
): THREE.Group {
  const buckets = new Map<JewelryBucket, Piece[]>();
  files.forEach((file, i) => {
    const scene = scenes[i];
    if (!scene) return;
    for (const mesh of rebound(scene, bones)) {
      const role = Array.isArray(mesh.material) ? "" : mesh.material.name;
      const tint = partTint(role, file.metal, file.stone);
      if (!tint) continue;
      const list = buckets.get(tint.bucket) ?? [];
      list.push({ mesh, color: tint.color });
      buckets.set(tint.bucket, list);
    }
  });
  const group = new THREE.Group();
  for (const [bucket, pieces] of buckets) {
    const material = bucketMaterial(bucket, rich);
    const merged = mergeGarments(pieces);
    const meshes = merged
      ? [merged]
      : pieces.map(({ mesh, color }) => {
          // kept apart: each part takes its tint as a vertex-free color
          const own = material.clone();
          if (own instanceof THREE.MeshStandardMaterial) {
            own.vertexColors = false;
            own.color.set(color);
          }
          mesh.material = own;
          return mesh;
        });
    for (const mesh of meshes) {
      if (mesh === merged) {
        if (!Array.isArray(mesh.material)) mesh.material.dispose();
        mesh.material = material;
        // the merge's geometry is this doll's own; a kept-apart part still
        // shares its model's cached one
        mesh.userData.ownGeometry = true;
      }
      mesh.morphTargetInfluences?.fill(0);
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  }
  return group;
}

/**
 * A doll's jewelry. `suffix` picks her model set ("" or "-m"), `far` hides it
 * past the LOD distance, and `onMeshes` hands the meshes to the doll so its
 * body sliders reach them.
 */
export function WornJewelry({
  jewelry,
  suffix,
  bones,
  far,
  onMeshes,
}: {
  jewelry: Jewelry;
  suffix: string;
  bones: Map<string, THREE.Bone>;
  far: { current: boolean };
  onMeshes: (meshes: THREE.Mesh[] | null, lift: number) => void;
}) {
  const files = useMemo(() => jewelryFiles(jewelry, suffix), [jewelry, suffix]);
  const scenes = use(loadSet(files.map((f) => f.url)));
  const rich = useQuality() !== "low";
  const { shadows } = useGraphics();
  const group = useMemo(
    () => buildJewelry(files, scenes, bones, rich),
    [files, scenes, bones, rich],
  );
  useEffect(() => {
    group.traverse((o) => {
      if (isMesh(o)) o.castShadow = shadows;
    });
  }, [group, shadows]);
  useEffect(() => {
    const meshes: THREE.Mesh[] = [];
    group.traverse((o) => {
      if (isMesh(o)) meshes.push(o);
    });
    onMeshes(meshes, 0);
    return () => {
      onMeshes(null, 0);
      for (const mesh of meshes) {
        if (mesh.userData.ownGeometry === true) mesh.geometry.dispose();
        // each part's skeleton is its own (on the doll's bones): its bone
        // texture goes with it
        if (isSkinnedMesh(mesh)) mesh.skeleton.dispose();
        if (!Array.isArray(mesh.material)) mesh.material.dispose();
      }
    };
  }, [group, onMeshes]);
  useFrame(() => {
    const show = !far.current;
    if (group.visible !== show) group.visible = show;
  });
  return <primitive object={group} />;
}
