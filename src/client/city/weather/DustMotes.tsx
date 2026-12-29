// Subtle GPU-animated atmospheric dust motes floating in the city air on
// Balanced and Realistic (CityScene skips it on Performance and reduced
// motion). Visibility by hour and weather comes from `dustVisibility`
// (game/city/weather/atmosphere.ts); this file only draws.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { ShaderMaterial } from "three";
import { dustVisibility } from "../../../game/city/weather/atmosphere.ts";
import { hash } from "../../../game/city/hash.ts";

// Vertex shader: 240 motes wrap inside a 28 m square and 11 m tall box that
// follows the camera, drifting slowly; they fade near the camera, at the box
// edge and near the ground and the top.
const VERTEX = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  varying float vFade;
  varying float vTwinkle;

  void main() {
    const float span = 28.0;
    const float height = 11.0;
    vec3 drift = vec3(
      sin(uTime * 0.28 + aSeed * 19.0) * 0.8 + uTime * 0.16,
      sin(uTime * 0.42 + aSeed * 31.0) * 0.45 + uTime * 0.08,
      cos(uTime * 0.25 + aSeed * 23.0) * 0.8
    );
    vec2 offset = mod(position.xz + drift.xz - cameraPosition.xz + span * 0.5, span) - span * 0.5;
    float y = 0.6 + mod(position.y + drift.y, height);
    vec3 p = vec3(cameraPosition.x + offset.x, y, cameraPosition.z + offset.y);
    vec4 view = viewMatrix * vec4(p, 1.0);
    vFade = smoothstep(1.5, 4.0, -view.z)
      * (1.0 - smoothstep(9.0, 14.0, max(abs(offset.x), abs(offset.y))))
      * smoothstep(0.6, 1.6, y) * (1.0 - smoothstep(9.0, 11.6, y));
    vTwinkle = 0.55 + 0.45 * sin(uTime * (0.9 + aSeed) + aSeed * 40.0);
    gl_PointSize = (2.4 + aSeed * 2.6) * clamp(12.0 / max(-view.z, 1.0), 0.35, 1.35);
    gl_Position = projectionMatrix * view;
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uWarmth;
  varying float vFade;
  varying float vTwinkle;

  void main() {
    float r = length(gl_PointCoord - 0.5);
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.08, r);
    vec3 col = mix(vec3(0.74, 0.84, 1.0), vec3(1.0, 0.88, 0.62), uWarmth);
    gl_FragColor = vec4(col, soft * vFade * vTwinkle * uOpacity);
    #include <colorspace_fragment>
  }
`;

/**
 * The mote field. `sun` and `golden` (0..1) and `rain` (0..1) and `storm` set
 * how visible and how warm it is, through `dustVisibility`.
 */
export function DustMotes({
  sun,
  golden,
  rain,
  storm,
}: {
  sun: number;
  golden: number;
  rain: number;
  storm: boolean;
}) {
  const { positions, seeds } = useMemo(() => {
    const count = 240;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos.set([hash(i, 31) * 28, hash(i, 32) * 11, hash(i, 33) * 28], i * 3);
      seed[i] = hash(i, 34);
    }
    return { positions: pos, seeds: seed };
  }, []);

  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: 0.25 },
      uWarmth: { value: 0.5 },
    }),
    [],
  );

  const look = useMemo(() => ({ opacity: 0, warmth: 0 }), []);
  useFrame(({ clock }) => {
    if (!material.current) return;
    dustVisibility({ sun, golden, rain, storm }, look);
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uOpacity.value = look.opacity;
    material.current.uniforms.uWarmth.value = look.warmth;
  });

  return (
    <points name="city-dust-motes" frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}
