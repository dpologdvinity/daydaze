// Local, self-contained GLBs only: reject external fetches and release resources.
import * as THREE from "three";
import { GLTFLoader, MeshoptDecoder } from "three-stdlib";
import { isMesh, isSkinnedMesh } from "../../world/guards.ts";
import { isRecord } from "../appearanceSettings.ts";
function isTexture(value: unknown): value is THREE.Texture {
  return value instanceof THREE.Texture;
}

export const MAX_GLB_BYTES = 80 * 1024 * 1024;

/** Check container and URI boundaries before the loader can fetch anything. */
export function checkGlb(data: ArrayBuffer) {
  if (data.byteLength > MAX_GLB_BYTES)
    throw new Error("Use a GLB smaller than 80 MB.");
  if (data.byteLength < 20) throw new Error("This file is not a complete GLB.");
  const view = new DataView(data);
  if (
    view.getUint32(0, true) !== 0x46546c67 ||
    view.getUint32(4, true) !== 2 ||
    view.getUint32(8, true) !== data.byteLength
  )
    throw new Error("Use a valid GLB version 2 file.");
  const length = view.getUint32(12, true);
  if (length > data.byteLength - 20 || view.getUint32(16, true) !== 0x4e4f534a)
    throw new Error("The GLB has an invalid JSON chunk.");
  const json: unknown = JSON.parse(
    new TextDecoder().decode(new Uint8Array(data, 20, length)),
  );
  if (!isRecord(json)) throw new Error("The GLB scene is invalid.");
  for (const list of [json.buffers, json.images]) {
    if (!Array.isArray(list)) continue;
    for (const item of list)
      if (
        isRecord(item) &&
        typeof item.uri === "string" &&
        !item.uri.startsWith("data:")
      )
        throw new Error(
          "Export a self-contained GLB with embedded textures; external files are not supported.",
        );
  }
}

export type ImportedGlb = {
  scene: THREE.Group;
  name: string;
  key: string;
  meshes: THREE.Mesh[];
  morphs: string[];
  triangles: number;
  skinned: boolean;
  fit: ReturnType<typeof nativeFit>;
};
export async function loadLocalGlb(file: File): Promise<ImportedGlb> {
  if (!/\.glb$/i.test(file.name)) throw new Error("Choose a .glb file.");
  if (file.size > MAX_GLB_BYTES)
    throw new Error("Use a GLB smaller than 80 MB.");
  const bytes = await file.arrayBuffer();
  checkGlb(bytes);
  const manager = new THREE.LoadingManager();
  manager.setURLModifier((url) => {
    if (url.startsWith("blob:") || url.startsWith("data:")) return url;
    throw new Error(
      "This GLB references an external file. Embed its textures and export again.",
    );
  });
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder());
  const gltf = await loader.parseAsync(bytes, "");
  const extras: THREE.Object3D[] = [];
  gltf.scene.traverse((node) => {
    if (node instanceof THREE.Light || node instanceof THREE.Camera)
      extras.push(node);
  });
  for (const node of extras) node.removeFromParent();
  const meshes: THREE.Mesh[] = [];
  const morphs = new Set<string>();
  let triangles = 0;
  let skinned = false;
  gltf.scene.traverse((o) => {
    if (!isMesh(o)) return;
    meshes.push(o);
    o.frustumCulled = false;
    triangles +=
      (o.geometry.index?.count ??
        o.geometry.getAttribute("position")?.count ??
        0) / 3;
    if (isSkinnedMesh(o)) skinned = true;
    for (const key of Object.keys(o.morphTargetDictionary ?? {}))
      morphs.add(key);
  });
  if (!meshes.length) {
    disposeImported(gltf.scene);
    throw new Error("This GLB contains no visible meshes.");
  }
  return {
    scene: gltf.scene,
    name: file.name,
    key: `imported:${file.name}`,
    meshes,
    morphs: [...morphs],
    triangles,
    skinned,
    fit: nativeFit(gltf.scene),
  };
}

/** Imported resources belong to this lab, unlike the game's shared useGLTF cache. */
export function disposeImported(scene: THREE.Object3D) {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  const skeletons = new Set<THREE.Skeleton>();
  scene.traverse((o) => {
    if (!isMesh(o)) return;
    geometries.add(o.geometry);
    if (isSkinnedMesh(o)) skeletons.add(o.skeleton);
    for (const material of Array.isArray(o.material)
      ? o.material
      : [o.material]) {
      materials.add(material);
      for (const value of Object.values(material))
        if (isTexture(value)) textures.add(value);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}

/** Initial native fitting, kept with the imported asset. */
export function nativeFit(scene: THREE.Object3D) {
  scene.updateWorldMatrix(true, true);
  scene.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  const parentInverse = scene.parent
    ? scene.parent.matrixWorld.clone().invert()
    : new THREE.Matrix4();
  scene.traverse((node) => {
    if (!isMesh(node)) return;
    let localBounds: THREE.Box3 | null;
    if (isSkinnedMesh(node)) {
      node.computeBoundingBox();
      localBounds = node.boundingBox;
    } else {
      node.geometry.computeBoundingBox();
      localBounds = node.geometry.boundingBox;
    }
    if (localBounds)
      bounds.union(
        localBounds
          .clone()
          .applyMatrix4(
            new THREE.Matrix4().multiplyMatrices(
              parentInverse,
              node.matrixWorld,
            ),
          ),
      );
  });
  const size = bounds.getSize(new THREE.Vector3());
  const scale = 0.35 / Math.max(size.x, 0.001);
  return {
    center: bounds.getCenter(new THREE.Vector3()),
    scale,
    floorOffset: (size.y * scale) / 2,
  };
}
