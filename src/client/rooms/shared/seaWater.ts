// The sea for the water rooms: a glassy physical material whose normals ride
// three crossing swells, so the sun (or the moon) breaks into glints that move
// and the sky shows at a low angle, and whose far water hands over to the
// room's fog (the horizon fade) instead of ending in an edge. One material, one
// draw. `seaClock` is the shared clock: a room's component sets it in useFrame.

import * as THREE from "three";

/** Seconds the swells have run; set from a room's useFrame (zero keeps it still). */
export const seaClock = { value: 0 };

/**
 * A swelling sea surface: a physical material patched with a wave shader.
 * Every sea shares one compiled program (the cache key is fixed); `swell` is a
 * per-material uniform, and the time is the shared `seaClock`.
 * @param color   the water's body color
 * @param opacity how much of the seabed shows through (1 is opaque)
 * @param swell   how far the swells tilt the normal (0.05 calm, 0.2 choppy)
 * @param sheen   how reflective the surface is (0 to 1): the sky's mirror at low angles
 */
export function seaMaterial({
  color,
  opacity,
  swell = 0.1,
  sheen = 0.6,
}: {
  color: string;
  opacity: number;
  swell?: number;
  sheen?: number;
}): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.07,
    metalness: 0,
    specularIntensity: sheen,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uSeaTime = seaClock;
    shader.uniforms.uSwell = { value: swell };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec2 vSeaXZ;\nvoid main() {")
      .replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvSeaXZ = (modelMatrix * vec4(transformed, 1.0)).xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform float uSeaTime;\nuniform float uSwell;\nvarying vec2 vSeaXZ;\nvoid main() {",
      )
      .replace(
        "#include <normal_fragment_maps>",
        [
          "#include <normal_fragment_maps>",
          // three crossing wave trains (long swell, cross chop, fine ripple):
          // the sum's slope tilts the flat surface's normal, in view space
          "vec2 sp = vSeaXZ;",
          "vec2 slope = vec2(0.0);",
          "slope += vec2(0.31, 0.95) * cos(dot(sp, vec2(0.31, 0.95)) * 0.9 + uSeaTime * 0.8) * 0.9;",
          "slope += vec2(-0.8, 0.6) * cos(dot(sp, vec2(-0.8, 0.6)) * 1.7 - uSeaTime * 1.1) * 0.5;",
          "slope += vec2(0.7, 0.7) * cos(dot(sp, vec2(0.7, 0.7)) * 4.3 + uSeaTime * 1.9) * 0.22;",
          "normal = normalize(normal + (viewMatrix * vec4(-slope.x, 0.0, -slope.y, 0.0)).xyz * uSwell);",
        ].join("\n"),
      );
  };
  m.customProgramCacheKey = () => "sea-swell";
  return m;
}
