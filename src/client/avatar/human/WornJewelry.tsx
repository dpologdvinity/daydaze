// The jewelry a doll wears beyond piercings: earrings, necklaces, rings,
// bracelets, watches, anklets and hair pieces (src/game/avatar/jewelry.ts).
// Mounted by `HumanDoll.tsx`; piercings are `Jewelry.tsx`. Each worn piece is a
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
import type { Jewelry } from "../../../game/avatar/jewelry.ts";
import type { Wear } from "../../../game/avatar/wardrobe.ts";
import {
  isJewelryFitProfiles,
  jewelryFit,
  jewelryFitScale,
  jewelryFitVerticalOffset,
  type JewelryFitProfiles,
  type JewelryFitProfile,
} from "../../../game/avatar/jewelryFit.ts";
import { applyJewelryFit } from "./jewelryMorph.ts";
import { isMesh, isSkinnedMesh } from "../../world/guards.ts";
import { useGraphics, useDetail } from "../../world/quality.ts";
import {
  hairWorn,
  jewelryFiles,
  partTint,
  type JewelryBucket,
  type WornFile,
} from "./jewelryParts.ts";
import {
  hairMeshes,
  isHairAnchorFile,
  readLibrary,
  type HairBuild,
  type HairKit,
} from "./hairPieces.ts";
import { mergeGarments, type Piece } from "./mergeGarments.ts";

// Loads the jewelry models (meshopt-compressed) outside drei's cache.
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder());
// each model is parsed once however many sets it's worn in, and each set of
// files resolves once, so a re-render never starts a new load
// model URL -> its parsed scene (an empty group when it failed to load)
const models = new Map<string, Promise<THREE.Object3D>>();
// joined URL list ("a|b|c") -> the scenes in that order
const sets = new Map<string, Promise<THREE.Object3D[]>>();
// a failed load stays cached as nothing for this long before it's tried
// again: dropping it at once would have every re-render start a new load
// and suspend again, and a doll waits for her jewelry before she first shows
const RETRY_MS = 30_000;

/** One model's scene; a file that fails to load shows nothing, and is tried
 * again a while later. */
function loadModel(url: string): Promise<THREE.Object3D> {
  let model = models.get(url);
  if (!model) {
    model = loader.loadAsync(url).then(
      (gltf) => gltf.scene,
      (err: unknown) => {
        console.warn("jewelry model failed to load", url, err);
        setTimeout(() => {
          models.delete(url);
          for (const key of sets.keys())
            if (key.split("|").includes(url)) sets.delete(key);
        }, RETRY_MS);
        return new THREE.Group();
      },
    );
    models.set(url, model);
  }
  return model;
}

// the hair pieces' shapes and every hairstyle's anchors, loaded once when a
// doll first wears a hair piece; null if either fails (no hair pieces show)
let hairKit: Promise<HairKit | null> | null = null;
// resolved when there is nothing to load, so `use` below never suspends for it
const NO_KIT: Promise<null> = Promise.resolve(null);
/** The shared hair kit's load (started once; a failure resolves to null and is retried after `RETRY_MS`). */
function loadHairKit(): Promise<HairKit | null> {
  hairKit ??= Promise.all([
    loadModel("/models/doll/hair-pieces.glb"),
    fetch("/models/doll/hair-anchors.json").then(
      (r): Promise<unknown> | null => (r.ok ? r.json() : null),
    ),
  ])
    .then(([scene, anchors]) => {
      if (!isHairAnchorFile(anchors)) throw new Error("bad hair anchors");
      // a model that failed to load is an empty group: retried later too
      const lib = readLibrary(scene);
      if (!lib.size) throw new Error("no hair pieces");
      return { lib, anchors };
    })
    .catch((err: unknown) => {
      console.warn("hair pieces failed to load", err);
      setTimeout(() => {
        hairKit = null;
      }, RETRY_MS);
      return null;
    });
  return hairKit;
}

// All clothing-fit measurements are shared between worn dolls. An unavailable
// profile leaves jewelry on its existing skin fit, and can be retried later.
let fitProfiles: Promise<JewelryFitProfiles | null> | null = null;
function loadFitProfiles() {
  fitProfiles ??= fetch("/models/doll/jewelry-fit.json")
    .then((response): Promise<unknown> | null =>
      response.ok ? response.json() : null,
    )
    .then((data) => {
      if (!isJewelryFitProfiles(data))
        throw new Error("bad jewelry fit profiles");
      return data;
    })
    .catch((err: unknown) => {
      console.warn("jewelry fit profiles failed to load", err);
      setTimeout(() => {
        fitProfiles = null;
      }, RETRY_MS);
      return null;
    });
  return fitProfiles;
}

/** Every model of a set (the URLs, in order), loaded together; the same list is resolved once. */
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

/** A model's skinned parts as clones re-bound to the doll's own bones (matched by name; an unmatched bone keeps the model's own). */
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

/** The merged meshes for the worn files and hair pieces: one per bucket in use
 * (or one per part, should a merge fail). `rich` picks the richer materials
 * for stones and pearls. Lace parts stay as their own alpha-tested meshes. */
function buildJewelry(
  files: readonly WornFile[],
  scenes: readonly THREE.Object3D[],
  bones: Map<string, THREE.Bone>,
  rich: boolean,
  hair: HairBuild | null,
  wear: Wear,
  profile: JewelryFitProfile | null,
): THREE.Group {
  const buckets = new Map<JewelryBucket, Piece[]>();
  const group = new THREE.Group();
  for (const { mesh, color, bucket } of hair ? hairMeshes(hair, bones) : []) {
    const list = buckets.get(bucket) ?? [];
    list.push({ mesh, color });
    buckets.set(bucket, list);
  }
  files.forEach((file, i) => {
    const scene = scenes[i];
    if (!scene) return;
    const fit = profile
      ? jewelryFit(file.piece, file.slot, wear, profile)
      : null;
    const verticalOffset = profile
      ? jewelryFitVerticalOffset(file.piece, file.slot, wear, profile)
      : 0;
    for (const mesh of rebound(scene, bones)) {
      applyJewelryFit(
        mesh,
        fit,
        fit && profile
          ? jewelryFitScale(fit, file.slot, wear, profile, verticalOffset)
          : 1,
        verticalOffset,
      );
      const role = Array.isArray(mesh.material) ? "" : mesh.material.name;
      // The lace's holes and detail come from its original UV texture.
      if (
        role === "lace" &&
        mesh.material instanceof THREE.MeshStandardMaterial
      ) {
        mesh.material = mesh.material.clone();
        mesh.material.alphaTest = 0.5;
        mesh.material.transparent = false;
        mesh.frustumCulled = false;
        mesh.morphTargetInfluences?.fill(0);
        group.add(mesh);
        continue;
      }
      const tint = partTint(role, file.metal, file.stone);
      if (!tint) {
        if (mesh.userData.ownGeometry === true) mesh.geometry.dispose();
        mesh.skeleton.dispose();
        continue;
      }
      const list = buckets.get(tint.bucket) ?? [];
      list.push({ mesh, color: tint.color });
      buckets.set(tint.bucket, list);
    }
  });
  for (const [bucket, pieces] of buckets) {
    const material = bucketMaterial(bucket, rich);
    const merged = mergeGarments(pieces);
    if (merged) {
      // The merge copied each private fit into its own geometry. Release the
      // intermediate clones, leaving cached model geometry untouched.
      for (const { mesh } of pieces) {
        if (mesh.userData.ownGeometry === true) mesh.geometry.dispose();
        mesh.skeleton.dispose();
      }
    }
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
 * A doll's jewelry. `jewelry` is what she wears, `suffix` picks her model set
 * ("" or "-m"), `bones` is her skeleton by bone name, `far` hides it past the
 * LOD distance, and `onMeshes` hands the meshes to the doll so its body
 * sliders reach them (null on unmount). Suspends (React `use`) until the
 * models, and the hair kit when hair pieces are worn, have loaded. Frees its
 * own geometry, skeletons and materials on unmount.
 */
export function WornJewelry({
  jewelry,
  wear,
  suffix,
  bones,
  restInverse,
  hairKey,
  far,
  onMeshes,
}: {
  jewelry: Jewelry;
  /** Actual worn clothing (empty on the bare body or in swimwear). */
  wear: Wear;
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
  // above the low model-detail tier: dense twins for a few pieces, richer stone and pearl materials
  const useHighDetail = useDetail() !== "low";
  const files = useMemo(
    () => jewelryFiles(jewelry, suffix, useHighDetail),
    [jewelry, suffix, useHighDetail],
  );
  const worn = useMemo(() => hairWorn(jewelry), [jewelry]);
  // both loads start at once, so hair pieces add no wait after the rest
  const kitLoad = worn.length && hairKey ? loadHairKit() : NO_KIT;
  const scenes = use(loadSet(files.map((f) => f.url)));
  const kit = use(kitLoad);
  const needsFit =
    Boolean(wear.top || wear.dress || wear.outer) &&
    files.some(
      ({ slot }) =>
        slot === "neck" ||
        slot === "chest" ||
        slot === "wristL" ||
        slot === "wristR",
    );
  const profiles = use(needsFit ? loadFitProfiles() : NO_KIT);
  const profile = profiles?.[suffix === "-m" ? "-m" : ""] ?? null;
  const hair = useMemo(
    () =>
      kit && hairKey && worn.length
        ? { worn, key: hairKey, suffix, kit, restInverse }
        : null,
    [kit, hairKey, worn, suffix, restInverse],
  );
  const rich = useHighDetail;
  const { shadows } = useGraphics();
  const group = useMemo(
    () => buildJewelry(files, scenes, bones, rich, hair, wear, profile),
    [files, scenes, bones, rich, hair, wear, profile],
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
