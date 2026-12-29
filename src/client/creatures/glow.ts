// Self-lit creature materials: a fish in a lit tank is bright from inside as
// well as from the lights around it, so a model's own colors (vertex colors
// included) are added to its emitted light at a fraction `k`. One material
// per (source material, k) pair, shared by every fish of that species. Used by
// `Creature.tsx` when its `glow` prop is above 0 (the aquarium and tank fish).
import * as THREE from "three";

// source material -> (strength k -> its glowing clone); weak, so a material
// that is dropped takes its clones with it.
const cache = new WeakMap<THREE.Material, Map<number, THREE.Material>>();

/** `material` made to glow with its own color at strength `k`. Returns the
 * original unchanged when `k` is 0 or less or it is not a `MeshStandardMaterial`;
 * otherwise a cached clone whose emission gains `diffuse color * k`. The clones
 * are never disposed (they are shared for the page's life). */
export function lit(material: THREE.Material, k: number): THREE.Material {
  if (k <= 0 || !(material instanceof THREE.MeshStandardMaterial)) {
    return material;
  }
  let byK = cache.get(material);
  if (!byK) cache.set(material, (byK = new Map<number, THREE.Material>()));
  let made = byK.get(k);
  if (!made) {
    const m = material.clone();
    m.onBeforeCompile = (shader) => {
      // diffuseColor already holds color * vertex color at this point
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * ${k.toFixed(3)};`,
      );
    };
    m.customProgramCacheKey = () => `glow${k.toFixed(3)}`;
    byK.set(k, (made = m));
  }
  return made;
}
