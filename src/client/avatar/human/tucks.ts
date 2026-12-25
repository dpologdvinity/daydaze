/**
 * Garment tucks without morph targets (#590).
 *
 * Each garment's `tuck_<garment>` shape key sinks the skin it covers
 * (doll_outfits.py `tuck`). As morph targets they all sat in the body's morph
 * texture, which three.js uploads whole, worn or not: 118 tucks made it
 * ~72 MB, growing with every garment. Instead the tucks leave the body's
 * morph attributes when it loads (`takeTucks`, once per geometry, kept as
 * sparse CPU arrays), and each doll sums the few it wears into one small
 * float texture (`TuckField`) that the skin shader adds before skinning
 * (skinShading.ts `addTuck`). The sum is what the morph influences of 1 did.
 */
import * as THREE from "three";

/** One tuck: the vertices it moves and their offsets (xyz per vertex). */
export interface Tuck {
  readonly index: Uint32Array;
  readonly delta: Float32Array;
  readonly cover: boolean;
}

export type Tucks = ReadonlyMap<string, Tuck>;

function isTuckName(name: string): boolean {
  return name.startsWith("tuck_") || name.startsWith("cover_");
}
/** Offsets smaller than this (meters) are rounding noise from quantization. */
const EPSILON = 1e-6;
/** The tucks taken off each geometry: GLTFLoader's cache shares geometries. */
const taken = new WeakMap<THREE.BufferGeometry, Tucks>();

function sparse(
  target: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  cover: boolean,
): Tuck {
  const index: number[] = [];
  const delta: number[] = [];
  for (let i = 0; i < target.count; i++) {
    const x = target.getX(i);
    const y = target.getY(i);
    const z = target.getZ(i);
    if (Math.abs(x) + Math.abs(y) + Math.abs(z) < EPSILON) continue;
    index.push(i);
    delta.push(x, y, z);
  }
  return {
    index: Uint32Array.from(index),
    delta: Float32Array.from(delta),
    cover,
  };
}

/**
 * Moves a mesh's `tuck_*` morph targets off its geometry and returns them.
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
    if (isTuckName(name) && target) {
      const cover = name.startsWith("cover_");
      tucks.set(
        cover ? `tuck_${name.slice("cover_".length)}` : name,
        sparse(target, cover),
      );
    }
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

/** Texels per row of the tuck texture (any WebGL 2 GPU takes 4096). */
const WIDTH = 1024;

/**
 * One doll's worn tucks as a float texture, one texel per vertex: the near
 * body's vertices first, then the far LOD body's from `farBase`. The skin
 * shader reads texel `gl_VertexID + base`, the base set to the body shown.
 */
export class TuckField {
  readonly texture: THREE.DataTexture;
  readonly farBase: number;
  private readonly data: Float32Array;
  private readonly near: Tucks;
  private readonly far: Tucks | null;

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

  /** Fills the texture with the sum of the named tucks (unknown names are skipped). */
  wear(names: readonly string[]) {
    const { data } = this;
    data.fill(0);
    const add = (tucks: Tucks | null, base: number) => {
      for (const name of names) {
        const tuck = tucks?.get(name);
        if (!tuck) continue;
        tuck.index.forEach((vertex, k) => {
          const at = (base + vertex) * 4;
          if (tuck.cover) {
            data[at + 3] = 1;
            return;
          }
          data[at] = (data[at] ?? 0) + (tuck.delta[k * 3] ?? 0);
          data[at + 1] = (data[at + 1] ?? 0) + (tuck.delta[k * 3 + 1] ?? 0);
          data[at + 2] = (data[at + 2] ?? 0) + (tuck.delta[k * 3 + 2] ?? 0);
        });
      }
    };
    add(this.near, 0);
    add(this.far, this.farBase);
    this.texture.needsUpdate = true;
  }

  dispose() {
    this.texture.dispose();
  }
}
