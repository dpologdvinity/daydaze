// The outdoor rooms' sky, lit by the city's own clock (the hour from
// `cityHour`, `?time=`, or the dev pin; the light from game/city/weather/daylight.ts):
// a gradient dome whose zenith, horizon and glow follow the hour, a sun disc by
// day and a moon and stars by night, matching fog, a hemisphere fill and a
// directional sun or moon, and the skyline of towers below the deck, its
// windows dark glass by day and lit at night. Used by the outdoor rooms with a
// skyline (Rooftop Bar, Hotel Rooftop, Stadium, Gridiron, Skatepark, Paintball,
// Driving Range, Mini-Golf), so every one shows the same hour as the street.
// Lights here count toward the room's four: a hemisphere fill and one
// directional light (the sun by day, the moon at night). Distances are meters
// from the room's origin: the dome has a 400 m radius, the sun and moon sit
// 300 m out, and the ground disc is 320 m across (a radius), so a skyline from
// `outdoor.ts` (70 to 150 m) stands inside them all.

import { Stars } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useDaylight } from "../../city/weather/daylight.ts";
import { useReducedMotion } from "../../motion.ts";
import { canvasTex } from "../shared/materials.ts";

/** A linear-RGB color from the daylight table's [r, g, b] triple (0 to 1). */
const rgb = (c: readonly [number, number, number]) =>
  new THREE.Color().setRGB(c[0], c[1], c[2]);

/** A day facade for the skyline: pale gray-blue towers, dark glass windows. */
const DAY_WINDOWS = canvasTex(
  64,
  64,
  (ctx) => {
    ctx.fillStyle = "#a4b0bf";
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 2; y < 64; y += 8)
      for (let x = 2; x < 64; x += 8) {
        const n = Math.sin(x * 91.7 + y * 47.3) * 9631.7;
        const r = n - Math.floor(n);
        ctx.fillStyle = r > 0.9 ? "#e8e4d8" : "#5a7490";
        ctx.fillRect(x, y, 4, 5);
      }
  },
  [1, 1],
);

// The dome's gradient, by the height of the direction from the room's origin:
// `uMid` (the horizon color) up to `uTop` (the zenith) over the first 0.6, plus
// a `uGlow` band hugging the horizon (up to 70 percent of it, fading out by
// 0.25 high and cut off below the horizon so the ground edge stays clean).
const SKY_VERTEX = `varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const SKY_FRAGMENT = `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uGlow; varying vec3 vDir;
  void main() {
    float h = vDir.y;
    vec3 c = mix(uMid, uTop, smoothstep(0.0, 0.6, h));
    float glow = 1.0 - smoothstep(0.0, 0.25, h);
    c = mix(c, uGlow, pow(glow, 2.2) * 0.7 * smoothstep(-0.06, 0.0, h));
    gl_FragColor = vec4(c, 1.0);
  }`;

/**
 * Sky, sun or moon, fog, fill light and skyline for a rooftop or a deck.
 * `skyline` is the merged tower geometry, `windows` its night window
 * texture and `streetY` the street's height (the towers sink toward it on a
 * weekly night, see NightSignature). `fog` is [near, far]; `fill` scales the
 * hemisphere light and `sun` the directional one, since each room's tone
 * differs. Night is when `light.neon` is above 0.55 (stars, moon, night
 * windows). The directional light sits 40 m out toward the sun (or the moon
 * once the sun is down), never lower than 6 m high, so shadows and shading
 * stay legible near the horizon even though the visible disc sinks lower.
 */
export function RoofSky({
  skyline,
  windows,
  streetY,
  fog = [60, 220],
  fill = 0.6,
  sun = 2.2,
}: {
  skyline: THREE.BufferGeometry;
  windows: THREE.Texture;
  streetY: number;
  fog?: readonly [number, number];
  fill?: number;
  sun?: number;
}) {
  const calm = useReducedMotion();
  const light = useDaylight();
  const { dome, top, mid, glow } = useMemo(() => {
    const top = new THREE.Color();
    const mid = new THREE.Color();
    const glow = new THREE.Color();
    const dome = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: top },
        uMid: { value: mid },
        uGlow: { value: glow },
      },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    return { dome, top, mid, glow };
  }, []);
  const zenith = useMemo(() => rgb(light.zenith), [light]);
  const horizon = useMemo(() => rgb(light.horizon), [light]);
  useEffect(() => {
    top.copy(zenith);
    mid.copy(horizon);
    glow.setRGB(...light.glow);
  }, [top, mid, glow, zenith, horizon, light]);
  useEffect(() => () => dome.dispose(), [dome]);
  const night = light.neon > 0.55;
  const sunPos = useMemo(
    () => new THREE.Vector3(...light.sunDirection).multiplyScalar(300),
    [light],
  );
  const moonPos = useMemo(
    () => new THREE.Vector3(...light.moonDirection).multiplyScalar(300),
    [light],
  );
  const hemiSky = useMemo(() => rgb(light.hemiSky), [light]);
  const hemiGround = useMemo(() => rgb(light.hemiGround), [light]);
  const fogColor = useMemo(() => rgb(light.fog), [light]);
  return (
    <>
      <color attach="background" args={[zenith]} />
      <fog attach="fog" args={[fogColor, fog[0], fog[1]]} />
      <mesh scale={400} renderOrder={-1} material={dome}>
        <sphereGeometry args={[1, 24, 12]} />
      </mesh>
      {night && (
        <Stars
          radius={200}
          depth={20}
          count={900}
          factor={4}
          saturation={0.3}
          fade
          speed={calm ? 0 : 0.4}
        />
      )}
      {light.sunElevation > 0.02 && light.sun > 0.05 && (
        <mesh position={sunPos}>
          <sphereGeometry args={[14, 12, 8]} />
          <meshBasicMaterial
            color={new THREE.Color("#fff2d0").multiplyScalar(1.8)}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      )}
      {night && (
        <mesh position={moonPos}>
          <sphereGeometry args={[9, 12, 8]} />
          <meshBasicMaterial
            color={new THREE.Color("#e8ecff").multiplyScalar(1.4)}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      )}
      <mesh geometry={skyline} userData={{ skyline: streetY }}>
        <meshBasicMaterial
          map={night ? windows : DAY_WINDOWS}
          color={night ? "#c8b8d8" : "#ffffff"}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={streetY}>
        <circleGeometry args={[320, 32]} />
        <meshBasicMaterial
          color={fogColor.clone().multiplyScalar(night ? 0.5 : 0.7)}
        />
      </mesh>
      <hemisphereLight args={[hemiSky, hemiGround, light.hemi * fill]} />
      <directionalLight
        position={[
          light.sunElevation > 0.02
            ? light.sunDirection[0] * 40
            : light.moonDirection[0] * 40,
          Math.max(
            6,
            (light.sunElevation > 0.02
              ? light.sunDirection[1]
              : light.moonDirection[1]) * 40,
          ),
          (light.sunElevation > 0.02
            ? light.sunDirection[2]
            : light.moonDirection[2]) * 40,
        ]}
        color={
          light.golden > 0.4
            ? "#ffc890"
            : light.sun > 0.3
              ? "#fff0d8"
              : "#a8b8e8"
        }
        intensity={light.sun * sun + (light.sun < 0.3 ? light.moon * 0.25 : 0)}
      />
    </>
  );
}
