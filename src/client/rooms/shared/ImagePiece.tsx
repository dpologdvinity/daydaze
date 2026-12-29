// A painting on a wall (Gallery 44, the food rooms): an image piece fitted to
// its slot by the loaded image's own aspect, in the frame the room passes.
// Suspends while the WebP loads, so wrap it in `AssetSlot` (the wall stays bare
// until then, and stays bare if the image fails). Images come from
// `src/game/venues/outdoors/artworks.ts`; `artTexture.ts` loads and caches them.

import type { JSX } from "react";
import * as THREE from "three";
import {
  artworkUrl,
  fitInside,
  type ArtworkId,
} from "../../../game/venues/outdoors/artworks.ts";
import { textureAspect, useArtTexture } from "./artTexture.ts";

/** A unit cube, scaled per piece into the frame slab (shared, never disposed). */
const BOX = new THREE.BoxGeometry(1, 1, 1);

/**
 * A hung painting: `at` and `ry` place its slot's center on the wall (it faces
 * +z turned by `ry`, radians about +y); the picture is the largest that fits
 * `maxW` by `maxH` meters. `frame` is the material of the 5 cm deep slab that
 * stands 5 cm proud of the picture's edge on every side.
 */
export function ImagePiece({
  art,
  at,
  ry,
  maxW,
  maxH,
  frame,
}: {
  art: ArtworkId;
  at: readonly [number, number, number];
  ry: number;
  maxW: number;
  maxH: number;
  frame: THREE.Material;
}): JSX.Element {
  const tex = useArtTexture(artworkUrl(art));
  const { w, h } = fitInside(textureAspect(tex), maxW, maxH);
  return (
    <group position={[...at]} rotation-y={ry}>
      <mesh geometry={BOX} material={frame} scale={[w + 0.1, h + 0.1, 0.05]} />
      <mesh position-z={0.03}>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial map={tex} roughness={0.8} />
      </mesh>
    </group>
  );
}
