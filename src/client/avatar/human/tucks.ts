/**
 * Garment cover masks without morph targets (#590, #1182).
 *
 * Each garment's `cover_<garment>` shape key marks the skin it covers
 * (doll_outfits.py `cover_skin`): those vertices are offset, the rest are
 * not, and the offset itself is never shown. The body never moves to fit a
 * garment (AGENTS.md: clothes fit the body). As morph targets they all sat in
 * the body's morph texture, which three.js uploads whole, worn or not.
 * Instead they leave the body's morph attributes when it loads (`takeTucks`,
 * once per geometry, kept as sparse vertex lists under the wardrobe's
 * `tuck_<garment>` names), and each doll writes the few it wears into one
 * small float texture (`TuckField`), whose alpha the skin shader reads to
 * discard covered skin (skinShading.ts `addTuck`, `addGarmentCover`).
 */
import * as THREE from "three";

/** One garment's mask: the body vertices it covers. */
export interface Tuck {
  /** The covered vertices' indices into the body geometry (the vertices with a nonzero offset). */
  readonly index: Uint32Array;
}

/** A body's masks by their `tuck_<garment>` name. */
export type Tucks = ReadonlyMap<string, Tuck>;

/** Whether a morph target name is a garment cover mask (`tuck_*` or its newer name `cover_*`). */
function isTuckName(name: string): boolean {
  return name.startsWith("tuck_") || name.startsWith("cover_");
}
/** Offsets smaller than this (meters) are rounding noise, not a mark. */
const EPSILON = 1e-6;
/** The tucks taken off each geometry: GLTFLoader's cache shares geometries. */
const taken = new WeakMap<THREE.BufferGeometry, Tucks>();

/** The vertices a morph target moves (the sparse list the mask needs). */
function sparse(
  target: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
): Tuck {
  const index: number[] = [];
  for (let i = 0; i < target.count; i++) {
    const x = target.getX(i);
    const y = target.getY(i);
    const z = target.getZ(i);
    if (Math.abs(x) + Math.abs(y) + Math.abs(z) >= EPSILON) index.push(i);
  }
  return { index: Uint32Array.from(index) };
}

/**
 * Moves a mesh's `tuck_*` and `cover_*` morph targets off its geometry and
 * returns them, each under its `tuck_<garment>` name.
 * The other targets keep their names and influences. Safe to call again, on
 * the same mesh or a clone sharing the geometry: the first call's tucks.
 */
export function takeTucks(mesh: THREE.Mesh): Tucks {
  const { geometry } = mesh;
  const done = taken.get(geometry);
  const dict = mesh.morphTargetDictionary ?? {};
  const influences = mesh.morphTargetInfluences ?? [];
  const names = Object.entries(dict)
    .sort(([, a], [, b]) => a - b)
    .map(([name]) => name);
  const keep = names.filter((name) => !isTuckName(name));
  if (done || keep.length !== names.length) {
    // a clone made before the first call still lists the tucks: drop them
    mesh.morphTargetDictionary = Object.fromEntries(
      keep.map((name, i) => [name, i]),
    );
    mesh.morphTargetInfluences = keep.map(
      (name) => influences[dict[name] ?? -1] ?? 0,
    );
  }
  if (done) return done;
  const tucks = new Map<string, Tuck>();
  const positions = geometry.morphAttributes.position ?? [];
  names.forEach((name, i) => {
    const target = positions[i];
    if (isTuckName(name) && target)
      tucks.set(name.replace(/^cover_/, "tuck_"), sparse(target));
  });
  const morphs = geometry.morphAttributes;
  for (const key of ["position", "normal", "color"] as const) {
    const list = morphs[key]?.filter((_, i) => !isTuckName(names[i] ?? ""));
    if (list?.length) morphs[key] = list;
    else delete morphs[key];
  }
  taken.set(geometry, tucks);
  return tucks;
}

/** Texels per row of the tuck texture (any WebGL 2 GPU takes at least 2048 per side; rows are added as needed). */
const WIDTH = 1024;

/**
 * One doll's worn masks as a float texture, one texel per vertex: the near
 * body's vertices first, then the far LOD body's from `farBase`. Alpha is 1
 * where any worn garment covers the vertex (layers union), else 0. The skin
 * shader reads texel `gl_VertexID + base`, the base set to the body shown.
 */
export class TuckField {
  /** RGBA float texture; only alpha is used. Hand it to the skin shader's `uTuck`. */
  readonly texture: THREE.DataTexture;
  /** The texel where the far body's vertices start (the near body's vertex count). */
  readonly farBase: number;
  private readonly data: Float32Array;
  private readonly near: Tucks;
  private readonly far: Tucks | null;

  /** `near` and `far` are the two bodies' masks (`far` null when there is no far body); the counts are their vertex counts. */
  constructor(
    near: Tucks,
    nearCount: number,
    far: Tucks | null,
    farCount: number,
  ) {
    this.near = near;
    this.far = far;
    this.farBase = nearCount;
    const rows = Math.max(1, Math.ceil((nearCount + farCount) / WIDTH));
    this.data = new Float32Array(WIDTH * rows * 4);
    this.texture = new THREE.DataTexture(
      this.data,
      WIDTH,
      rows,
      THREE.RGBAFormat,
      THREE.FloatType,
    );
    this.texture.needsUpdate = true;
  }

  /** Marks the vertices the named garments cover (unknown names are skipped). */
  wear(names: readonly string[]) {
    const { data } = this;
    data.fill(0);
    const add = (tucks: Tucks | null, base: number) => {
      for (const name of names)
        tucks?.get(name)?.index.forEach((vertex) => {
          data[(base + vertex) * 4 + 3] = 1;
        });
    };
    add(this.near, 0);
    add(this.far, this.farBase);
    this.texture.needsUpdate = true;
  }

  /** Frees the GPU texture. */
  dispose() {
    this.texture.dispose();
  }
}
