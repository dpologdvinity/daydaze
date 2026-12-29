// How the city's sidewalks look, in one place for the instanced strips
// (../meshes.ts) and the corner blocks (../street/StreetPieces.tsx) so they match.
// Poly Haven's Concrete Pavement (CC0): running-bond slabs with joints. The
// photo is a dark warm grey (about sRGB 120, 112, 100), so `SIDEWALK_LIFT`
// multiplies it up (linear) to light, slightly warm concrete; the plan's
// instance colors (src/game/city/plan.ts) stay near white and only tint. Wet-weather puddles and
// damp darkening come from ../weather/wetSurface.ts.
import * as THREE from "three";
import { wetSurface } from "../weather/wetSurface.ts";
import { groundMaps, worldMapped } from "../worldTexture.ts";

/** Texture repeats per meter: the scan holds four slabs a side, each 1.5 m. */
const SCALE = 0.17;
/** Broad stains and patches, 0 to 1 (see worldMapped). */
const WEAR = 0.3;
/** Linear multiplier for the photo, per channel. */
export const SIDEWALK_LIFT = [0.82, 0.84, 0.88] as const;
/** The night glow the sidewalks carry at full night (callers scale it down by day, as meshes.ts does). */
export const SIDEWALK_GLOW = 0.45;

/**
 * The sidewalk material, world-mapped. `vertexColors` is for the corner
 * blocks, whose models carry their own colors (white concrete, dark iron).
 */
export function sidewalkMaterial({ vertexColors = false } = {}) {
  const material = new THREE.MeshStandardMaterial({
    ...groundMaps("concrete_pavement_02"),
    color: new THREE.Color(...SIDEWALK_LIFT),
    vertexColors,
    roughness: 0.85,
    emissive: "#2a1d52",
    emissiveIntensity: SIDEWALK_GLOW,
  });
  return wetSurface(worldMapped(material, SCALE, false, WEAR), {
    puddleThreshold: 0.62,
    dampDarken: 0.24,
    puddleDarken: 0.18,
    dampRoughness: 0.34,
    puddleRoughness: 0.055,
    neonGain: 0.42,
  });
}
