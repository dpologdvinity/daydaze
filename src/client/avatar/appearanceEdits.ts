// Reversible art edits: clones only changed resources, never the cached GLB.
import * as THREE from "three";
import {
  meshEditKey,
  type AppearanceSettings,
  type PartEdit,
} from "./appearanceSettings.ts";

type Original = {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  visible: boolean;
  geometryCopy: THREE.BufferGeometry | null;
  materials: THREE.Material[];
};
export type AppearancePart = {
  key: string;
  label: string;
  meshes: { key: string; label: string }[];
};

/** Rest-space edits run before skinning, so clothes continue following the rig. */
function transformGeometry(
  g: THREE.BufferGeometry,
  edit: PartEdit,
  pivot: THREE.Vector3,
) {
  // Optimized GLBs store normalized integers; edits need floating-point
  // attributes or moving a vertex outside [-1, 1] silently wraps/clips it.
  for (const name of ["position", "normal"]) {
    const attr = g.getAttribute(name);
    if (!attr) continue;
    const values = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) {
      values[i * 3] = attr.getX(i);
      values[i * 3 + 1] = attr.getY(i);
      values[i * 3 + 2] = attr.getZ(i);
    }
    g.setAttribute(name, new THREE.BufferAttribute(values, 3));
  }
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(...edit.rotation.map(THREE.MathUtils.degToRad)),
  );
  const matrix = new THREE.Matrix4()
    .makeTranslation(...edit.position)
    .multiply(new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z))
    .multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(),
        q,
        new THREE.Vector3(...edit.scale),
      ),
    )
    .multiply(
      new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z),
    );
  g.applyMatrix4(matrix);
  // Relative morph deltas are vectors: translating them would distort the face.
  const delta = g.morphTargetsRelative
    ? new THREE.Matrix4()
        .extractRotation(matrix)
        .scale(new THREE.Vector3(...edit.scale))
    : matrix;
  const v = new THREE.Vector3();
  const morphs = g.morphAttributes.position ?? [];
  g.morphAttributes.position = morphs.map((attr) => {
    const values = new Float32Array(attr.count * 3);
    for (let i = 0; i < attr.count; i++) {
      values[i * 3] = attr.getX(i);
      values[i * 3 + 1] = attr.getY(i);
      values[i * 3 + 2] = attr.getZ(i);
    }
    return new THREE.BufferAttribute(values, 3);
  });
  const linear = new THREE.Matrix3().setFromMatrix4(delta);
  for (const attr of g.morphAttributes.position) {
    for (let i = 0; i < attr.count; i++) {
      v.fromBufferAttribute(attr, i);
      if (g.morphTargetsRelative) v.applyMatrix3(linear);
      else v.applyMatrix4(delta);
      attr.setXYZ(i, v.x, v.y, v.z);
    }
    attr.needsUpdate = true;
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
}

function changeMaterial(material: THREE.Material, edit: PartEdit) {
  if (edit.color !== null && material instanceof THREE.MeshStandardMaterial)
    material.color.set(edit.color);
  if (edit.opacity !== null) {
    material.opacity = edit.opacity;
    material.transparent = edit.opacity < 1;
    material.depthWrite = edit.opacity >= 1;
  }
  if (edit.alphaTest !== null) material.alphaTest = edit.alphaTest;
  if (edit.doubleSided !== null)
    material.side = edit.doubleSided ? THREE.DoubleSide : THREE.FrontSide;
  if (material instanceof THREE.MeshStandardMaterial) {
    if (edit.roughness !== null) material.roughness = edit.roughness;
    if (edit.metalness !== null) material.metalness = edit.metalness;
    material.wireframe = edit.wireframe;
  }
  material.needsUpdate = true;
}

/** A doll owns one registry, updated when a part mounts or an editor changes. */
export class AppearanceEdits {
  private settings: AppearanceSettings = { version: 1, parts: {}, bones: {} };
  private parts = new Map<string, Original[]>();

  register(key: string, meshes: THREE.Mesh[] | null) {
    for (const old of this.parts.get(key) ?? []) this.restore(old);
    this.parts.delete(key);
    if (!meshes) return;
    const originals = meshes.map((mesh) => ({
      mesh,
      geometry: mesh.geometry,
      material: mesh.material,
      visible: mesh.visible,
      geometryCopy: null,
      materials: [],
    }));
    originals.forEach(({ mesh }, index) => {
      mesh.userData.appearancePart = key;
      mesh.userData.appearanceKey = meshEditKey(key, mesh.name, index);
    });
    this.parts.set(key, originals);
    this.apply(key, originals);
  }

  list(): AppearancePart[] {
    return [...this.parts].map(([key, originals]) => ({
      key,
      label: key,
      meshes: originals.map(({ mesh }, i) => ({
        key: meshEditKey(key, mesh.name, i),
        label: mesh.name || `Mesh ${i + 1}`,
      })),
    }));
  }

  update(settings: AppearanceSettings) {
    this.settings = settings;
    for (const [key, originals] of this.parts) {
      for (const original of originals) this.restore(original);
      this.apply(key, originals);
    }
  }

  dispose() {
    for (const originals of this.parts.values())
      for (const original of originals) this.restore(original);
    this.parts.clear();
  }

  private restore(original: Original) {
    original.mesh.geometry = original.geometry;
    original.mesh.material = original.material;
    original.mesh.visible = original.visible;
    original.geometryCopy?.dispose();
    original.geometryCopy = null;
    for (const material of original.materials) material.dispose();
    original.materials = [];
  }

  private apply(key: string, originals: Original[]) {
    const partEdit = this.settings.parts[key];
    const bounds = new THREE.Box3();
    for (const original of originals) {
      original.geometry.computeBoundingBox();
      if (original.geometry.boundingBox)
        bounds.union(original.geometry.boundingBox);
    }
    const pivot = bounds.isEmpty()
      ? new THREE.Vector3()
      : bounds.getCenter(new THREE.Vector3());
    originals.forEach((original, index) => {
      const meshEdit =
        this.settings.parts[meshEditKey(key, original.mesh.name, index)];
      if (!partEdit && !meshEdit) return;
      const g = original.geometry.clone();
      if (partEdit) transformGeometry(g, partEdit, pivot);
      if (meshEdit) {
        g.computeBoundingBox();
        transformGeometry(
          g,
          meshEdit,
          g.boundingBox?.getCenter(new THREE.Vector3()) ?? pivot,
        );
      }
      original.mesh.geometry = g;
      original.geometryCopy = g;
      const sources = Array.isArray(original.material)
        ? original.material
        : [original.material];
      original.materials = sources.map((source) => {
        const material = source.clone();
        material.onBeforeCompile = source.onBeforeCompile;
        material.customProgramCacheKey = source.customProgramCacheKey;
        if (partEdit) changeMaterial(material, partEdit);
        if (meshEdit) changeMaterial(material, meshEdit);
        return material;
      });
      original.mesh.material = Array.isArray(original.material)
        ? original.materials
        : (original.materials[0] ?? original.material);
      original.mesh.visible =
        original.visible &&
        (partEdit?.visible ?? true) &&
        (meshEdit?.visible ?? true);
    });
  }
}
