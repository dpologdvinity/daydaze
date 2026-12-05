// World-space rain/snow streaks and raindrop ground splashes, animated in shaders.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { BufferAttribute, ShaderMaterial } from "three";
import { rainSplashY } from "../../game/city/atmosphere.ts";
import { hash } from "../../game/city/hash.ts";

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uSnow;
  varying float vFade;

  void main() {
    const float span = 38.0;
    float tip = float(gl_VertexID % 2);
    float y = mod(position.y - uTime * mix(8.5 + position.y * 0.12, 1.6, uSnow), 21.0);
    vec2 offset = mod(position.xz + vec2(y * 0.13, -y * 0.05)
      - cameraPosition.xz + span * 0.5, span) - span * 0.5;
    vec3 p = vec3(cameraPosition.x + offset.x, y, cameraPosition.z + offset.y);
    vec4 view = viewMatrix * vec4(p, 1.0);
    vFade = smoothstep(1.5, 4.0, -view.z)
      * (1.0 - smoothstep(12.0, 19.0, max(abs(offset.x), abs(offset.y))))
      * (1.0 - smoothstep(17.0, 21.0, y)) * smoothstep(0.0, 1.0, y);
    p += mix(vec3(0.065, 0.53, -0.026), vec3(0.12, 0.12, 0.0), uSnow) * tip;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uRain;
  uniform float uNight;
  uniform float uSnow;
  varying float vFade;

  void main() {
    vec3 rainColor = mix(mix(vec3(0.15, 0.25, 0.34), vec3(0.52, 0.67, 0.82), uNight), vec3(0.9), uSnow);
    gl_FragColor = vec4(rainColor, vFade * uRain * 0.67);
    #include <colorspace_fragment>
  }
`;

const SPLASH_VERTEX = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  varying float vPhase;
  varying float vFade;

  void main() {
    float life = fract(uTime * (1.8 + aSeed * 1.1) + aSeed * 17.0);
    float cycle = floor(uTime * (1.8 + aSeed * 1.1) + aSeed * 17.0);
    vec2 jitter = (vec2(
      fract(sin(cycle * 91.7 + aSeed * 43.1) * 43758.5),
      fract(cos(cycle * 63.3 + aSeed * 19.7) * 28461.9)
    ) - 0.5) * 1.8;
    vec3 p = vec3(position.x + jitter.x, position.y, position.z + jitter.y);
    vec2 offset = p.xz - cameraPosition.xz;
    vec4 view = viewMatrix * vec4(p, 1.0);
    vPhase = life;
    vFade = smoothstep(1.2, 3.0, -view.z)
      * (1.0 - smoothstep(8.0, 13.0, max(abs(offset.x), abs(offset.y))));
    gl_PointSize = mix(5.0, 16.0, life) * clamp(14.0 / max(-view.z, 1.0), 0.35, 1.4);
    gl_Position = projectionMatrix * view;
  }
`;

const SPLASH_FRAGMENT = /* glsl */ `
  uniform float uRain;
  uniform float uNight;
  varying float vPhase;
  varying float vFade;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float ringR = mix(0.08, 0.44, vPhase);
    float ring = smoothstep(0.08, 0.0, abs(r - ringR));
    float crown = smoothstep(0.14, 0.0, length(uv + vec2(0.0, 0.14 * (1.0 - vPhase)))) * (1.0 - vPhase);
    float alpha = (ring * 0.55 + crown * 0.45) * (1.0 - vPhase) * vFade * uRain * 0.55;
    vec3 col = mix(vec3(0.68, 0.78, 0.88), vec3(0.75, 0.85, 1.0), uNight);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

function RainSplashes({
  amount,
  low,
  night,
}: {
  amount: number;
  low: boolean;
  night: number;
}) {
  const { offsets, positions, seeds } = useMemo(() => {
    const count = low ? 160 : 380;
    const off = new Float32Array(count * 2);
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const ox = (hash(i, 11) - 0.5) * 26;
      const oz = (hash(i, 12) - 0.5) * 26;
      off.set([ox, oz], i * 2);
      pos.set([ox, rainSplashY(ox, oz), oz], i * 3);
      seed[i] = hash(i, 13);
    }
    return { offsets: off, positions: pos, seeds: seed };
  }, [low]);
  const posAttr = useRef<BufferAttribute>(null);
  const lastCam = useRef({ x: 0, z: 0, ready: false });
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRain: { value: 0 },
      uNight: { value: 0 },
    }),
    [],
  );
  useFrame(({ clock, camera }) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uRain.value = amount;
    material.current.uniforms.uNight.value = night;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const last = lastCam.current;
    if (
      posAttr.current &&
      (!last.ready || Math.hypot(cx - last.x, cz - last.z) > 2)
    ) {
      last.ready = true;
      last.x = cx;
      last.z = cz;
      const count = seeds.length;
      for (let i = 0; i < count; i++) {
        const wx = cx + offsets[i * 2];
        const wz = cz + offsets[i * 2 + 1];
        positions[i * 3] = wx;
        positions[i * 3 + 1] = rainSplashY(wx, wz);
        positions[i * 3 + 2] = wz;
      }
      posAttr.current.needsUpdate = true;
    }
  });
  return (
    <points name="city-rain-splashes" frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute
          ref={posAttr}
          attach="attributes-position"
          args={[positions, 3]}
        />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 1]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={SPLASH_VERTEX}
        fragmentShader={SPLASH_FRAGMENT}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </points>
  );
}

export function Rain({
  amount,
  low,
  night,
  snow,
}: {
  amount: number;
  low: boolean;
  night: number;
  snow: boolean;
}) {
  const positions = useMemo(() => {
    const count = snow ? (low ? 1520 : 3000) : low ? 760 : 1500;
    const data = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = hash(i, 1) * 38;
      const y = hash(i, 2) * 21;
      const z = hash(i, 3) * 38;
      data.set([x, y, z, x, y, z], i * 6);
    }
    return data;
  }, [low, snow]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRain: { value: 0 },
      uNight: { value: 0 },
      uSnow: { value: 0 },
    }),
    [],
  );
  useFrame(({ clock }) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uRain.value = amount;
    material.current.uniforms.uNight.value = night;
    material.current.uniforms.uSnow.value = snow ? 1 : 0;
  });
  return (
    <>
      <lineSegments name="city-rain" frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <shaderMaterial
          ref={material}
          uniforms={uniforms}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
      {!snow && <RainSplashes amount={amount} low={low} night={night} />}
    </>
  );
}
