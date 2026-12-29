// The normal map a rebuilt hair material keeps from its glTF source
// (art/doll/blender/refit_hair.py's `textures`). Our GLBs carry no tangents,
// so three's GLTFLoader flips the map's green channel with normalScale.y = -1;
// a fresh material's default (1, 1) would light every bump from the wrong side.
import type * as THREE from "three";

/** What to copy onto a rebuilt material; scale is a clone, never shared. */
export type KeptNormal = {
  normalMap: THREE.Texture | null;
  normalScale?: THREE.Vector2;
};

/** The source material's normal map and its scale (a copy), if it has one. */
export function keptNormal(old: THREE.MeshStandardMaterial | null): KeptNormal {
  return old?.normalMap
    ? { normalMap: old.normalMap, normalScale: old.normalScale.clone() }
    : { normalMap: null };
}
