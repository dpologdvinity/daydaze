// The jewelry a doll wears beyond piercings: earrings, necklaces, rings,
// bracelets, watches, anklets and hair pieces (src/game/jewelry.ts). Each worn piece is a
// small skinned model fitted to her body (art/doll/blender/jewelry.py), so it
// bends with every pose and body slider. Its parts are recolored for the
// slot's metal and stone and merged with every other piece's into one mesh
// per bucket (jewelryParts.ts), so a whole set costs at most four draw calls.
// Hair pieces are built on her hairstyle's surface instead (hairPieces.ts),
// skinned to the head or pony bone, and join the same buckets.
// Jewelry is a pixel or two past the LOD distance, so far dolls hide it.
import { useFrame } from "@react-three/fiber";
import { use, useEffect, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import type { Jewelry } from "../../../game/jewelry.ts";
import { isMesh, isSkinnedMesh } from "../../world/guards.ts";
import { useGraphics, useQuality } from "../../world/quality.ts";
import {
  hairWorn,
  jewelryFiles,
  partTint,
  type JewelryBucket,
  type WornFile,
} from "./jewelryParts.ts";
import {
  hairPieceParts,
  isHairAnchorFile,
  readLibrary,
  type HairAnchorFile,
  type HairLibrary,
} from "./hairPieces.ts";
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

/** The hair pieces' shapes and every hairstyle's anchors, loaded once when
 * a doll first wears a hair piece; null if either fails (no hair pieces show). */
type HairKit = { lib: HairLibrary; anchors: HairAnchorFile };
let hairKit: Promise<HairKit | null> | null = null;
const NO_KIT: Promise<null> = Promise.resolve(null);
function loadHairKit(): Promise<HairKit | null> {
  hairKit ??= Promise.all([
    loadModel("/models/doll/hair-pieces.glb"),
    fetch("/models/doll/hair-anchors.json").then(
      (r): Promise<unknown> | null => (r.ok ? r.json() : null),
    ),
  ])
    .then(([scene, anchors]) => {
      if (!isHairAnchorFile(anchors)) throw new Error("bad hair anchors");
      return { lib: readLibrary(scene), anchors };
    })
    .catch((err: unknown) => {
      console.warn("hair pieces failed to load", err);
      hairKit = null;
      return null;
    });
  return hairKit;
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

/** What the hair pieces are built from: the worn pieces, the hairstyle's
 * anchors key, the doll's model suffix, the shapes and anchors, and the
 * bones' rest inverses. */
type HairBuild = {
  worn: ReturnType<typeof hairWorn>;
  key: string;
  suffix: string;
  kit: HairKit;
  restInverse: Map<string, THREE.Matrix4>;
};

const HEAD = "mixamorigHead";
const PONY = "pony";

/** Each worn hair piece's parts as meshes skinned wholly to the head (or
 * pony) bone, tinted for their bucket. */
function hairMeshes(
  { worn, key, suffix, kit, restInverse }: HairBuild,
  bones: Map<string, THREE.Bone>,
) {
  const anchors = kit.anchors.sets[key];
  const center = kit.anchors.center[suffix];
  if (!anchors || !center) return [];
  return worn.flatMap(({ piece, metal, stone }) =>
    hairPieceParts(piece, anchors, center, kit.lib).flatMap((part) => {
      const tint = partTint(part.role, metal, stone);
      const name = part.bone === "pony" && bones.has(PONY) ? PONY : HEAD;
      const bone = bones.get(name);
      const inverse = restInverse.get(name);
      if (!tint || !bone || !inverse) return [];
      const g = part.geometry;
      const count = g.getAttribute("position").count;
      g.setAttribute(
        "skinIndex",
        new THREE.Uint16BufferAttribute(new Uint16Array(count * 4), 4),
      );
      const weights = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) weights[i * 4] = 1;
      g.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
      const mesh = new THREE.SkinnedMesh(g);
      // built for this doll: disposed with her jewelry if it isn't merged
      mesh.userData.ownGeometry = true;
      mesh.bind(
        new THREE.Skeleton([bone], [inverse.clone()]),
        new THREE.Matrix4(),
      );
      return [{ mesh, color: tint.color, bucket: tint.bucket }];
    }),
  );
}

/** The merged meshes for the worn files: one per bucket in use (or one per
 * part, should a merge fail). */
function buildJewelry(
  files: readonly WornFile[],
  scenes: readonly THREE.Object3D[],
  bones: Map<string, THREE.Bone>,
  rich: boolean,
  hair: HairBuild | null,
): THREE.Group {
  const buckets = new Map<JewelryBucket, Piece[]>();
  for (const { mesh, color, bucket } of hair ? hairMeshes(hair, bones) : []) {
    const list = buckets.get(bucket) ?? [];
    list.push({ mesh, color });
    buckets.set(bucket, list);
  }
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
  restInverse,
  hairKey,
  far,
  onMeshes,
}: {
  jewelry: Jewelry;
  suffix: string;
  bones: Map<string, THREE.Bone>;
  /** Each bone's inverse world matrix at rest, for the hair pieces. */
  restInverse: Map<string, THREE.Matrix4>;
  /** Her hairstyle's anchors (hairAnchorKey), or null to wear no hair pieces
   * (under a hat or a head covering). */
  hairKey: string | null;
  far: { current: boolean };
  onMeshes: (meshes: THREE.Mesh[] | null, lift: number) => void;
}) {
  const files = useMemo(() => jewelryFiles(jewelry, suffix), [jewelry, suffix]);
  const scenes = use(loadSet(files.map((f) => f.url)));
  const worn = useMemo(() => hairWorn(jewelry), [jewelry]);
  const kit = use(worn.length && hairKey ? loadHairKit() : NO_KIT);
  const hair = useMemo(
    () =>
      kit && hairKey && worn.length
        ? { worn, key: hairKey, suffix, kit, restInverse }
        : null,
    [kit, hairKey, worn, suffix, restInverse],
  );
  const rich = useQuality() !== "low";
  const { shadows } = useGraphics();
  const group = useMemo(
    () => buildJewelry(files, scenes, bones, rich, hair),
    [files, scenes, bones, rich, hair],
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
