// World-space rain ribbons (camera-facing quads visible on low-tier and
// software WebGL), snow streaks, and raindrop ground splashes, all animated in
// shaders: the JS side only updates uniforms each frame (the splashes also
// re-anchor their positions when the camera moves). CityScene mounts `Rain`
// whenever rain > 0 and motion is not reduced; each particle field wraps around
// the camera in a box, so a few thousand particles cover the whole city.
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import type { BufferAttribute, ShaderMaterial } from "three";
import { rainSplashY } from "../../../game/city/weather/atmosphere.ts";
import { hash } from "../../../game/city/hash.ts";
import { SKY_UNIFORMS } from "./daylight.ts";

// Rain ribbon vertex shader: each of the four vertices of a quad shares one
// particle position (a point in a 36 x 24 x 36 m box that wraps around the
// camera) and `aCorner` (x -1..1 across, y 0..1 along) widens it into a streak.
const RAIN_VERTEX = /* glsl */ `
  attribute vec2 aCorner;
  attribute float aSeed;
  uniform float uTime;
  uniform float uStorm;
  varying vec2 vUv;
  varying float vFade;

  void main() {
    const vec3 box = vec3(36.0, 24.0, 36.0);
    // Rain slants harder with wind during a thunderstorm.
    vec3 fallDir = normalize(vec3(0.14 + 0.20 * uStorm, -1.0, -0.05 - 0.08 * uStorm));
    float speed = (10.5 + aSeed * 5.0) * (1.0 + 0.55 * uStorm);
    vec3 drift = vec3(-fallDir.x, 1.0, -fallDir.z) * (uTime * speed);
    vec3 offset = mod(position - drift - cameraPosition + box * 0.5, box) - box * 0.5;
    vec3 base = cameraPosition + offset;

    // Keep streaks above street level when the camera is near the ground.
    if (base.y < 0.0) base.y += box.y;

    float len = (0.85 + aSeed * 0.55) * (1.0 + 0.55 * uStorm);
    float halfWidth = 0.015 + 0.011 * uStorm;
    vec3 toCam = cameraPosition - base;
    float dist = max(length(toCam), 0.001);
    vec3 rawSide = cross(-fallDir, toCam / dist);
    float sideLen = length(rawSide);
    vec3 side = sideLen > 0.001 ? rawSide / sideLen : vec3(1.0, 0.0, 0.0);

    vec3 worldPos = base - fallDir * (aCorner.y * len) + side * (aCorner.x * halfWidth);
    vec4 view = viewMatrix * vec4(worldPos, 1.0);
    vUv = aCorner;
    vFade = smoothstep(1.6, 3.8, -view.z)
      * (1.0 - smoothstep(12.0, 18.0, max(abs(offset.x), abs(offset.z))))
      * (1.0 - smoothstep(9.0, 12.0, abs(base.y - cameraPosition.y)));
    gl_Position = projectionMatrix * view;
  }
`;

const RAIN_FRAGMENT = /* glsl */ `
  uniform float uRain;
  uniform float uNight;
  uniform float uStorm;
  uniform float uLightning;
  varying vec2 vUv;
  varying float vFade;

  void main() {
    float across = 1.0 - smoothstep(0.15, 1.0, abs(vUv.x));
    // Brighter leading tip falling toward vUv.y == 0, soft tail above.
    float along = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.2, 1.0, vUv.y));
    vec3 baseCol = mix(vec3(0.42, 0.52, 0.64), vec3(0.68, 0.78, 0.90), max(uStorm, uNight));
    vec3 col = baseCol + vec3(0.32, 0.38, 0.52) * uLightning;
    float alpha = across * along * vFade * uRain * (0.48 + 0.32 * uStorm);
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

// Snow vertex shader: one short line segment per flake in a 38 m wide, 21 m
// tall box around the camera; the second vertex of each pair is offset by `tip`.
const SNOW_VERTEX = /* glsl */ `
  uniform float uTime;
  varying float vFade;

  void main() {
    const float span = 38.0;
    float tip = float(gl_VertexID % 2);
    float y = mod(position.y - uTime * 1.6, 21.0);
    vec2 offset = mod(position.xz + vec2(y * 0.13, -y * 0.05)
      - cameraPosition.xz + span * 0.5, span) - span * 0.5;
    vec3 p = vec3(cameraPosition.x + offset.x, y, cameraPosition.z + offset.y);
    vec4 view = viewMatrix * vec4(p, 1.0);
    vFade = smoothstep(1.5, 4.0, -view.z)
      * (1.0 - smoothstep(12.0, 19.0, max(abs(offset.x), abs(offset.y))))
      * (1.0 - smoothstep(17.0, 21.0, y)) * smoothstep(0.0, 1.0, y);
    p += vec3(0.12, 0.12, 0.0) * tip;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  uniform float uRain;
  varying float vFade;

  void main() {
    gl_FragColor = vec4(vec3(0.9), vFade * uRain * 0.67);
    #include <colorspace_fragment>
  }
`;

// Splash vertex shader: each point loops through a 0..1 `life` at its own rate,
// jumping to a new jittered spot every cycle, and grows from 5 to 17 px.
const SPLASH_VERTEX = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uStorm;
  varying float vPhase;
  varying float vFade;

  void main() {
    float rate = (1.8 + aSeed * 1.1) * (1.0 + 0.4 * uStorm);
    float life = fract(uTime * rate + aSeed * 17.0);
    float cycle = floor(uTime * rate + aSeed * 17.0);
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
    float scale = 1.0 + 0.35 * uStorm;
    gl_PointSize = mix(5.0, 17.0, life) * scale * clamp(14.0 / max(-view.z, 1.0), 0.35, 1.45);
    gl_Position = projectionMatrix * view;
  }
`;

const SPLASH_FRAGMENT = /* glsl */ `
  uniform float uRain;
  uniform float uNight;
  uniform float uStorm;
  varying float vPhase;
  varying float vFade;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float r = length(uv);
    if (r > 0.5) discard;
    float ringR = mix(0.08, 0.44, vPhase);
    float ring = smoothstep(0.09, 0.0, abs(r - ringR));
    float crown = smoothstep(0.15, 0.0, length(uv + vec2(0.0, 0.14 * (1.0 - vPhase)))) * (1.0 - vPhase);
    float alpha = (ring * 0.58 + crown * 0.42) * (1.0 - vPhase) * vFade * uRain * (0.55 + 0.25 * uStorm);
    vec3 col = mix(vec3(0.68, 0.78, 0.88), vec3(0.78, 0.86, 1.0), max(uNight, uStorm));
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

// Ring-and-crown splashes on the ground around the camera (a 26 m square).
// `offsets` are each splash's fixed offset from the camera; once the camera has
// moved more than 2 m the positions are rewritten from them, so each splash
// sits at the ground height under its new spot (rainSplashY).
function RainSplashes({
  amount,
  low,
  night,
  storm,
}: {
  amount: number;
  low: boolean;
  night: number;
  storm: number;
}) {
  const { offsets, positions, seeds } = useMemo(() => {
    const count = low ? 220 : 420;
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
      uStorm: { value: 0 },
    }),
    [],
  );
  useFrame(({ clock, camera }) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uRain.value = amount;
    material.current.uniforms.uNight.value = night;
    material.current.uniforms.uStorm.value = storm;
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

// Snow flakes as tiny line segments; `amount` (0..1) is the opacity.
function SnowLines({ amount, low }: { amount: number; low: boolean }) {
  const positions = useMemo(() => {
    const count = low ? 1520 : 3000;
    const data = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = hash(i, 1) * 38;
      const y = hash(i, 2) * 21;
      const z = hash(i, 3) * 38;
      data.set([x, y, z, x, y, z], i * 6);
    }
    return data;
  }, [low]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRain: { value: 0 },
    }),
    [],
  );
  useFrame(({ clock }) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uRain.value = amount;
  });
  return (
    <lineSegments name="city-rain" frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={SNOW_VERTEX}
        fragmentShader={SNOW_FRAGMENT}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </lineSegments>
  );
}

/**
 * Rain, or snow when `snow` is set. `amount` is 0..1 intensity, `low` halves
 * the particle counts for the low tier, `night` (0..1) lightens the drops and
 * `storm` (0..1) slants, lengthens and speeds them up.
 */
export function Rain({
  amount,
  low,
  night,
  snow,
  storm = 0,
}: {
  amount: number;
  low: boolean;
  night: number;
  snow: boolean;
  storm?: number;
}) {
  const { positions, corners, seeds, indices } = useMemo(() => {
    const count = low ? 900 : 1600;
    const pos = new Float32Array(count * 4 * 3);
    const corner = new Float32Array(count * 4 * 2);
    const seed = new Float32Array(count * 4);
    const idx = new Uint16Array(count * 6);
    for (let i = 0; i < count; i++) {
      const x = hash(i, 1) * 36;
      const y = hash(i, 2) * 24;
      const z = hash(i, 3) * 36;
      const s = hash(i, 4);
      const vBase = i * 4;
      for (let v = 0; v < 4; v++) {
        pos[(vBase + v) * 3] = x;
        pos[(vBase + v) * 3 + 1] = y;
        pos[(vBase + v) * 3 + 2] = z;
        seed[vBase + v] = s;
      }
      corner.set([-1, 0, 1, 0, -1, 1, 1, 1], vBase * 2);
      const iBase = i * 6;
      idx[iBase] = vBase;
      idx[iBase + 1] = vBase + 1;
      idx[iBase + 2] = vBase + 2;
      idx[iBase + 3] = vBase + 2;
      idx[iBase + 4] = vBase + 1;
      idx[iBase + 5] = vBase + 3;
    }
    return { positions: pos, corners: corner, seeds: seed, indices: idx };
  }, [low]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uRain: { value: 0 },
      uNight: { value: 0 },
      uStorm: { value: 0 },
      uLightning: SKY_UNIFORMS.uLightning,
    }),
    [],
  );
  useFrame(({ clock }) => {
    if (!material.current) return;
    material.current.uniforms.uTime.value = clock.elapsedTime;
    material.current.uniforms.uRain.value = amount;
    material.current.uniforms.uNight.value = night;
    material.current.uniforms.uStorm.value = storm;
  });

  if (snow) return <SnowLines amount={amount} low={low} />;

  return (
    <>
      <mesh name="city-rain" frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-aCorner" args={[corners, 2]} />
          <bufferAttribute attach="attributes-aSeed" args={[seeds, 1]} />
          <bufferAttribute attach="index" args={[indices, 1]} />
        </bufferGeometry>
        <shaderMaterial
          ref={material}
          uniforms={uniforms}
          vertexShader={RAIN_VERTEX}
          fragmentShader={RAIN_FRAGMENT}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <RainSplashes amount={amount} low={low} night={night} storm={storm} />
    </>
  );
}
