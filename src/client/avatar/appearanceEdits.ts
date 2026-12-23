// Reversible art edits: clones only changed resources, never the cached GLB.
import * as THREE from "three";
import {
  meshEditKey,
  type AppearanceSettings,
  type PartEdit,
  type SplitMode,
} from "./appearanceSettings.ts";
import { splitGeometry } from "./splitGeometry.ts";

type Original = {
  mesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  visible: boolean;
  partMatrix: THREE.Matrix4;
  geometryCopy: THREE.BufferGeometry | null;
  materials: THREE.Material[];
  colorOverride: boolean;
  /** A piece's own key (its source mesh's key and its label), not its position in the list. */
  editKey?: string;
  /** For a piece, the mesh it was split from: that mesh's edits are its baseline. */
  source?: Original;
};
export type AppearancePart = {
  key: string;
  label: string;
  meshes: {
    key: string;
    label: string;
    /** Set on a mesh that was split: how, and so that it can be merged back. */
    split?: SplitMode;
    /** A mesh made by splitting another (it cannot be split again). */
    piece?: true;
    /** A split was asked for but this mesh cannot be split that way. */
    splitFailed?: true;
  }[];
};

/** A mesh for one piece of `source`: same skeleton, material, transform and morph targets. */
function pieceMesh(
  source: THREE.Mesh,
  geometry: THREE.BufferGeometry,
  label: string,
): THREE.Mesh {
  let piece: THREE.Mesh;
  if (source instanceof THREE.SkinnedMesh) {
    const skinned = new THREE.SkinnedMesh(geometry, source.material);
    skinned.bind(source.skeleton, source.bindMatrix);
    skinned.bindMode = source.bindMode;
    piece = skinned;
  } else piece = new THREE.Mesh(geometry, source.material);
  piece.name = `${source.name} · ${label}`;
  piece.position.copy(source.position);
  piece.quaternion.copy(source.quaternion);
  piece.scale.copy(source.scale);
  piece.frustumCulled = source.frustumCulled;
  piece.renderOrder = source.renderOrder;
  piece.castShadow = source.castShadow;
  piece.receiveShadow = source.receiveShadow;
  piece.layers.mask = source.layers.mask;
  piece.morphTargetDictionary = source.morphTargetDictionary;
  piece.morphTargetInfluences = source.morphTargetInfluences;
  source.parent?.add(piece);
  return piece;
}

function restBounds(geometry: THREE.BufferGeometry): THREE.Box3 {
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  const position = geometry.getAttribute("position");
  if (!position) return bounds;
  for (let i = 0; i < position.count; i++)
    bounds.expandByPoint(point.fromBufferAttribute(position, i));
  return bounds;
}

function fittingMatrix(edit: PartEdit, pivot: THREE.Vector3): THREE.Matrix4 {
  const q = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      THREE.MathUtils.degToRad(edit.rotation[0]),
      THREE.MathUtils.degToRad(edit.rotation[1]),
      THREE.MathUtils.degToRad(edit.rotation[2]),
    ),
  );
  return new THREE.Matrix4()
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
}

/** Rest-space edits run before skinning so clothes follow the rig. */
function transformGeometry(g: THREE.BufferGeometry, matrix: THREE.Matrix4) {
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
  g.applyMatrix4(matrix);
  // Relative morph deltas are vectors. Apply the linear transform only.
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
  const linear = new THREE.Matrix3().setFromMatrix4(matrix);
  for (const attr of g.morphAttributes.position) {
    for (let i = 0; i < attr.count; i++) {
      v.fromBufferAttribute(attr, i);
      if (g.morphTargetsRelative) v.applyMatrix3(linear);
      else v.applyMatrix4(matrix);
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
    if (edit.wireframe !== null) material.wireframe = edit.wireframe;
  }
  material.needsUpdate = true;
}

function syncMaterialMaps(
  copy: THREE.MeshStandardMaterial,
  source: THREE.MeshStandardMaterial,
) {
  const changed =
    copy.map !== source.map ||
    copy.normalMap !== source.normalMap ||
    copy.alphaMap !== source.alphaMap ||
    copy.roughnessMap !== source.roughnessMap ||
    copy.metalnessMap !== source.metalnessMap ||
    copy.aoMap !== source.aoMap ||
    copy.emissiveMap !== source.emissiveMap ||
    copy.bumpMap !== source.bumpMap ||
    copy.displacementMap !== source.displacementMap ||
    copy.envMap !== source.envMap;
  if (!changed) return;
  copy.map = source.map;
  copy.normalMap = source.normalMap;
  copy.alphaMap = source.alphaMap;
  copy.roughnessMap = source.roughnessMap;
  copy.metalnessMap = source.metalnessMap;
  copy.aoMap = source.aoMap;
  copy.emissiveMap = source.emissiveMap;
  copy.bumpMap = source.bumpMap;
  copy.displacementMap = source.displacementMap;
  copy.envMap = source.envMap;
  copy.needsUpdate = true;
}

function hasTransformEdit(edit: PartEdit | undefined) {
  return (
    edit &&
    (edit.position.some((n) => n !== 0) ||
      edit.rotation.some((n) => n !== 0) ||
      edit.scale.some((n) => n !== 1))
  );
}

function hasMaterialEdit(edit: PartEdit | undefined) {
  return (
    edit &&
    (edit.color !== null ||
      edit.opacity !== null ||
      edit.roughness !== null ||
      edit.metalness !== null ||
      edit.alphaTest !== null ||
      edit.doubleSided !== null ||
      edit.wireframe !== null)
  );
}

/** The key a mesh's edits are saved under: a piece's own key, else its index in the part. */
function editKeyOf(part: string, original: Original, index: number): string {
  return original.editKey ?? meshEditKey(part, original.mesh.name, index);
}

/** A doll owns one registry, updated when a part mounts or an editor changes. */
export class AppearanceEdits {
  private settings: AppearanceSettings = { version: 1, parts: {}, bones: {} };
  private parts = new Map<string, Original[]>();
  private materialCopies = new Set<Original>();
  private hiddenMeshes = new Set<THREE.Mesh>();
  /** The meshes made by splitting, and the split ones they came from. */
  private pieces = new Set<THREE.Mesh>();
  private splitSources = new Map<THREE.Mesh, SplitMode>();
  private failedSplits = new Set<THREE.Mesh>();
  /** Each part's meshes as registered, to rebuild its pieces when the splits change. */
  private sources = new Map<
    string,
    { meshes: THREE.Mesh[]; space: THREE.Object3D | null | undefined }
  >();

  register(
    key: string,
    meshes: THREE.Mesh[] | null,
    space = meshes?.[0]?.parent,
  ) {
    for (const old of this.parts.get(key) ?? []) this.discard(old);
    this.parts.delete(key);
    this.sources.delete(key);
    if (!meshes) return;
    this.sources.set(key, { meshes, space });
    space?.updateWorldMatrix(true, false);
    const inverse = new THREE.Matrix4();
    if (space) inverse.copy(space.matrixWorld).invert();
    const original = (mesh: THREE.Mesh): Original => {
      mesh.updateWorldMatrix(true, false);
      return {
        mesh,
        geometry: mesh.geometry,
        material: mesh.material,
        visible: mesh.visible,
        partMatrix: new THREE.Matrix4().multiplyMatrices(
          inverse,
          mesh.matrixWorld,
        ),
        geometryCopy: null,
        materials: [],
        colorOverride: false,
      };
    };
    const originals = meshes.map(original);
    // split meshes hide and their pieces follow the part's own meshes, so the
    // keys of the meshes that were there stay put
    const count = originals.length;
    for (let index = 0; index < count; index++) {
      const sourceOriginal = originals[index];
      const source = sourceOriginal?.mesh;
      const sourceKey = source ? meshEditKey(key, source.name, index) : "";
      const mode = this.settings.splits?.[sourceKey];
      if (!sourceOriginal || !source || !mode) continue;
      const bones =
        source instanceof THREE.SkinnedMesh
          ? source.skeleton.bones.map((bone) => bone.name)
          : [];
      const made = splitGeometry(source.geometry, mode, bones);
      if (!made || Array.isArray(source.material)) {
        this.failedSplits.add(source);
        continue;
      }
      for (const { label, geometry } of made) {
        const piece = pieceMesh(source, geometry, label);
        this.pieces.add(piece);
        originals.push({
          ...original(piece),
          editKey: `${sourceKey}/${label}`,
          source: sourceOriginal,
        });
      }
      source.visible = false;
      this.hiddenMeshes.add(source);
      this.splitSources.set(source, mode);
    }
    originals.forEach((o, index) => {
      o.mesh.userData.appearancePart = key;
      o.mesh.userData.appearanceKey = editKeyOf(key, o, index);
    });
    this.parts.set(key, originals);
    this.apply(key, originals);
  }

  list(): AppearancePart[] {
    return [...this.parts].map(([key, originals]) => ({
      key,
      label: key,
      meshes: originals.map((o, i) => {
        const split = this.splitSources.get(o.mesh);
        return {
          key: editKeyOf(key, o, i),
          label: o.mesh.name || `Mesh ${i + 1}`,
          ...(split ? { split } : {}),
          ...(this.pieces.has(o.mesh) ? { piece: true as const } : {}),
          ...(this.failedSplits.has(o.mesh)
            ? { splitFailed: true as const }
            : {}),
        };
      }),
    }));
  }

  update(settings: AppearanceSettings) {
    const resplit =
      JSON.stringify(settings.splits ?? {}) !==
      JSON.stringify(this.settings.splits ?? {});
    this.settings = settings;
    // new or removed splits change which meshes a part has: build them again
    if (resplit)
      for (const [key, { meshes, space }] of [...this.sources])
        this.register(key, meshes, space);
    for (const [key, originals] of this.parts) {
      for (const original of originals) this.restore(original);
      this.apply(key, originals);
    }
  }

  /** Face paint arrives asynchronously after a body mounts. Keep texture
   * pointers current without overwriting the artist's material overrides. */
  synchronize() {
    for (const mesh of this.hiddenMeshes) mesh.visible = false;
    for (const original of this.materialCopies) {
      for (let index = 0; index < original.materials.length; index++) {
        const copy = original.materials[index];
        const source = Array.isArray(original.material)
          ? original.material[index]
          : original.material;
        if (
          !(source instanceof THREE.MeshStandardMaterial) ||
          !(copy instanceof THREE.MeshStandardMaterial)
        )
          continue;
        syncMaterialMaps(copy, source);
        if (!original.colorOverride) copy.color.copy(source.color);
      }
    }
  }

  dispose() {
    for (const originals of this.parts.values())
      for (const original of originals) this.discard(original);
    this.parts.clear();
    this.sources.clear();
  }

  /** Restores a mesh, and removes it if splitting made it. */
  private discard(original: Original) {
    this.splitSources.delete(original.mesh);
    this.failedSplits.delete(original.mesh);
    this.restore(original);
    if (!this.pieces.delete(original.mesh)) return;
    original.mesh.removeFromParent();
    original.mesh.geometry.dispose();
  }

  private restore(original: Original) {
    this.materialCopies.delete(original);
    const wasHidden = this.hiddenMeshes.delete(original.mesh);
    original.mesh.geometry = original.geometry;
    original.mesh.material = original.material;
    if (wasHidden)
      original.mesh.visible = original.mesh.visible || original.visible;
    // a split mesh stays hidden behind its pieces
    if (this.splitSources.has(original.mesh)) {
      original.mesh.visible = false;
      this.hiddenMeshes.add(original.mesh);
    }
    original.geometryCopy?.dispose();
    original.geometryCopy = null;
    for (const material of original.materials) material.dispose();
    original.materials = [];
  }

  private shade(original: Original, edits: (PartEdit | undefined)[]) {
    if (!edits.some(hasMaterialEdit)) return;
    const sources = Array.isArray(original.material)
      ? original.material
      : [original.material];
    original.colorOverride = edits.some((edit) => Boolean(edit?.color));
    original.materials = sources.map((source) => {
      const material = source.clone();
      material.onBeforeCompile = source.onBeforeCompile;
      material.customProgramCacheKey = source.customProgramCacheKey;
      for (const edit of edits) if (edit) changeMaterial(material, edit);
      return material;
    });
    original.mesh.material = Array.isArray(original.material)
      ? original.materials
      : (original.materials[0] ?? original.material);
    this.materialCopies.add(original);
  }

  /** A copy of the mesh's geometry with the whole-part fit applied. */
  private partGeometry(
    original: Original,
    partEdit: PartEdit | undefined,
    pivot: THREE.Vector3,
  ): THREE.BufferGeometry {
    const g = original.geometry.clone();
    if (partEdit && hasTransformEdit(partEdit))
      transformGeometry(
        g,
        original.partMatrix
          .clone()
          .invert()
          .multiply(fittingMatrix(partEdit, pivot))
          .multiply(original.partMatrix),
      );
    return g;
  }

  private apply(key: string, originals: Original[]) {
    const partEdit = this.settings.parts[key];
    const meshEdits = originals.map(
      (original, index) => this.settings.parts[editKeyOf(key, original, index)],
    );
    // a piece starts from the edits of the mesh it was split from
    const baseEdits = originals.map((original) =>
      original.source
        ? this.settings.parts[
            editKeyOf(key, original.source, originals.indexOf(original.source))
          ]
        : undefined,
    );
    if (!partEdit && !meshEdits.some(Boolean)) return;
    const pivot = new THREE.Vector3();
    if (hasTransformEdit(partEdit)) {
      const bounds = new THREE.Box3();
      for (const original of originals) {
        bounds.union(
          restBounds(original.geometry).applyMatrix4(original.partMatrix),
        );
      }
      if (!bounds.isEmpty()) bounds.getCenter(pivot);
    }
    originals.forEach((original, index) => {
      const meshEdit = meshEdits[index];
      const baseEdit = baseEdits[index];
      if (!partEdit && !meshEdit && !baseEdit) return;
      if (
        hasTransformEdit(partEdit) ||
        hasTransformEdit(baseEdit) ||
        hasTransformEdit(meshEdit)
      ) {
        const g = this.partGeometry(original, partEdit, pivot);
        if (baseEdit && original.source && hasTransformEdit(baseEdit)) {
          // the source's fit pivots on the source's own center, not the piece's
          const whole = this.partGeometry(original.source, partEdit, pivot);
          transformGeometry(
            g,
            fittingMatrix(
              baseEdit,
              restBounds(whole).getCenter(new THREE.Vector3()),
            ),
          );
          whole.dispose();
        }
        if (meshEdit && hasTransformEdit(meshEdit)) {
          transformGeometry(
            g,
            fittingMatrix(
              meshEdit,
              restBounds(g).getCenter(new THREE.Vector3()),
            ),
          );
        }
        original.mesh.geometry = g;
        original.geometryCopy = g;
      }
      this.shade(original, [partEdit, baseEdit, meshEdit]);
      if (
        partEdit?.visible === false ||
        baseEdit?.visible === false ||
        meshEdit?.visible === false
      ) {
        original.visible = original.mesh.visible;
        original.mesh.visible = false;
        this.hiddenMeshes.add(original.mesh);
      }
    });
  }
}
