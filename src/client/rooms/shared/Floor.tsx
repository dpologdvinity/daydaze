// The walkable floor every room stands on: a plane that turns a click into a
// walk order, mirrored with MeshReflectorMaterial when reflections are on and a plain
// glossy material when off. A drag (over 6 px) is taken as a camera orbit and
// ignored. Every room's ground; reflections are always off when the room is
// drawn inside the city (`embedded.ts`), which would otherwise render the whole
// city a second time.

import { MeshReflectorMaterial } from "@react-three/drei";
import type { ThreeEvent } from "@react-three/fiber";
import type * as THREE from "three";
import type { Vec2 } from "../../../game/core/walk.ts";
import { useGraphics } from "../../world/quality.ts";
import { useEmbedded } from "./embedded.ts";
import { tiledMaps } from "../../city/worldTexture.ts";

/**
 * Called with the clicked floor point as [x, z] (the world-space hit point,
 * which is room space for a room at the origin), to walk the player there.
 */
export type PickHandler = (point: Vec2) => void;

/**
 * The walkable ground. With reflections on it mirrors the room; off, it
 * keeps the same color as a plain glossy surface. `width` is the x extent and
 * `depth` the z extent, in meters, around `center` ([x, z]); the top face is at
 * y = 0. `color` is the base or tint. `mirror` (0 to 1) is the reflection
 * strength and `mixStrength` how strongly it blends into the surface;
 * `roughness` is the surface's, also used for the plain material when `matte`.
 */
export function Floor({
  width,
  depth,
  center = [0, 0],
  color,
  map,
  texture,
  mirror = 0.7,
  mixStrength = 3.2,
  roughness = 0.55,
  envMapIntensity = 1,
  low = { metalness: 0.6, roughness: roughness * 0.55 },
  matte = false,
  onPick,
}: {
  width: number;
  depth: number;
  /** Center of the floor on the XZ plane. */
  center?: [number, number] | undefined;
  color: string;
  map?: THREE.Texture | undefined;
  /** A Poly Haven CC0 set (public/textures/<id>), `scale` repeats a meter;
   * `color` tints it. With `map` too, `map` stays the color and the set
   * adds its relief (normal and roughness). */
  texture?: { id: string; scale: number } | undefined;
  mirror?: number | undefined;
  mixStrength?: number | undefined;
  roughness?: number | undefined;
  /** How strongly the room's environment map shows in the glossy surface. */
  envMapIntensity?: number | undefined;
  /** Without reflections there is no mirror; a big glossy plane can flood with specular. */
  low?: { metalness: number; roughness: number } | undefined;
  /** A real shop floor: never the mirror, on any tier. Draws the plain
   * material at `roughness` (0.6 to 0.8 reads as concrete, wood or tile) with
   * `low.metalness`. */
  matte?: boolean | undefined;
  onPick: PickHandler;
}) {
  const graphics = useGraphics();
  const embedded = useEmbedded();
  // inside the city a mirror would render the whole city again
  const reflections = graphics.reflections && !embedded;
  const { shadows } = graphics;
  const set = texture && tiledMaps(texture.id, width, depth, texture.scale);
  const maps = set
    ? { ...set, map: map ?? set.map }
    : { map, normalMap: null, roughnessMap: null };
  // `e.delta` is how far the pointer moved, in pixels, between press and release
  const click = (e: ThreeEvent<MouseEvent>) => {
    // a drag is an orbit, not a walk order
    if (e.delta > 6) return;
    e.stopPropagation();
    onPick([e.point.x, e.point.z]);
  };
  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={[center[0], 0, center[1]]}
      onClick={click}
      name="floor"
      receiveShadow={shadows}
    >
      <planeGeometry args={[width, depth]} />
      {!reflections || matte ? (
        <meshStandardMaterial
          color={color}
          map={maps.map ?? null}
          normalMap={maps.normalMap}
          roughnessMap={maps.roughnessMap}
          metalness={low.metalness}
          roughness={matte ? roughness : low.roughness}
          envMapIntensity={envMapIntensity}
        />
      ) : (
        <MeshReflectorMaterial
          blur={[400, 120]}
          resolution={512}
          mixBlur={1}
          mixStrength={mixStrength}
          mixContrast={1.1}
          roughness={roughness}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.3}
          color={color}
          map={maps.map ?? null}
          normalMap={maps.normalMap}
          roughnessMap={maps.roughnessMap}
          metalness={texture ? 0.1 : 0.6}
          envMapIntensity={envMapIntensity}
          mirror={mirror}
        />
      )}
    </mesh>
  );
}
