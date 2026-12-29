// The city's night sky: a shader dome with clouds, street glow and a skyline
// ring, plus a field of twinkling point stars. Both follow the camera, render
// first and skip fog; they read the shared CITY_CLOCK uniforms.

import { SKY_UNIFORMS } from "./daylight.ts";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { hash } from "../../../game/city/street/dressing.ts";
import { SHORE_Z } from "../../../game/city/layout.ts";
import { CITY_CLOCK } from "../shaders.ts";
import { isMesh, isPoints } from "../../world/guards.ts";

// Dome radius in meters; the camera never leaves it, so it reads as infinitely far.
const RADIUS = 440;
// How many point stars scatter over the upper hemisphere.
const STARS = 420;

// Sky dome vertex shader: passes the unit direction from the dome's center, which
// the fragment shader paints by (the dome is drawn from inside, BackSide).
const SKY_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * The sky's color at the horizon in a direction: the horizon tint plus the
 * city's glow, strongest on the north side. The dome paints it everywhere
 * below the horizon, and the sea (Ocean.tsx) fades to the same color with
 * distance, so sea and sky meet with no band between them.
 */
export const HORIZON_GLSL = `
const vec3 STORM_HORIZON = vec3(0.04, 0.055, 0.085);
vec3 horizonColor(vec3 horizon, vec3 glowColor, float dirZ, float storm) {
  float glow = 0.55 + 0.45 * smoothstep(-0.5, 0.5, -dirZ);
  vec3 clear = horizon + glowColor * glow * 0.2;
  return mix(clear, STORM_HORIZON, clamp(storm * 0.96, 0.0, 1.0));
}`;

// Sky dome fragment shader: gradient, city glow, clouds, far skyline, crescent
// moon and the storm overlay, all from `vDir` (y up, -z north) and the shared
// SKY_UNIFORMS (daylight.ts) and clock uniforms.
const SKY_FRAGMENT =
  HORIZON_GLSL +
  `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGlow;
uniform float uNeon;
uniform float uStorm;
uniform float uLightning;
uniform float uTime;
uniform float uMotion;
uniform float uCamZ;
uniform float uShoreZ;
varying vec3 vDir;

float hash21(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float cloudNoise(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += amp * valueNoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    amp *= 0.5;
  }
  return sum;
}

void main() {
  float up = vDir.y;
  vec3 col = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, up));
  // the city's glow hangs over the skyline, strongest on the north side (-z)
  float glow = exp(-max(up, 0.0) * 7.0) * (0.55 + 0.45 * smoothstep(-0.5, 0.5, -vDir.z));
  col += uGlow * glow * 0.2;

  // clouds: slow noise on a plane above the city, lit from below by the streets
  if (up > 0.02) {
    vec2 p = vDir.xz / (up + 0.15) * 1.6 + vec2(uTime * 0.012 * uMotion, 0.0);
    float cover = smoothstep(0.5, 0.8, cloudNoise(p));
    vec3 cloud = mix(vec3(0.13, 0.12, 0.12), uGlow * 0.45, 0.3 + 0.4 * glow);
    col = mix(col, cloud, cover * 0.6 * smoothstep(0.02, 0.22, up));
  }

  // The far silhouette: flat-roofed apartment blocks and office slabs of
  // uneven height, a few taller towers, like a real skyline past the river.
  float angle = atan(vDir.x, vDir.z);
  float sector = (angle + 3.14159) / 6.28318 * 96.0;
  float column = floor(sector);
  float across = abs(fract(sector) * 2.0 - 1.0);
  float kind = hash21(vec2(column, 19.0));
  float base = 0.012 + 0.03 * hash21(vec2(column, 3.0));
  float crown = (kind > 0.85 ? 0.09 : 0.03) * hash21(vec2(column, 7.0));
  float profile = step(across, 0.92);
  float tower = base + crown * profile;
  float edge = 1.0 - smoothstep(tower, tower + 0.003, up);
  // no towers over the sea: from the shore south, the view out to the water
  // ends in open horizon (the city is behind, not across the waves)
  edge *= 1.0 - smoothstep(0.02, 0.2, vDir.z) * smoothstep(uShoreZ - 120.0, uShoreZ - 20.0, uCamZ);
  vec2 cell = vec2(angle * 140.0, up * 420.0);
  float lit = step(0.72, hash21(floor(cell))) * step(fract(cell.x), 0.55) * step(fract(cell.y), 0.5);
  vec3 nightCol = vec3(0.045, 0.045, 0.055) + uGlow * lit * 0.6;
  // Sunlit ivory, old copper and rose stone dissolve into the atmosphere.
  vec3 stone = mix(vec3(0.68, 0.61, 0.65), vec3(0.38, 0.57, 0.58), step(0.45, kind));
  stone = mix(stone, vec3(0.76, 0.7, 0.59), step(0.8, kind));
  stone *= 0.85 + 0.3 * hash21(vec2(column, 23.0));
  vec3 dayCol = mix(stone, uHorizon, 0.5 + 0.3 * smoothstep(0.0, tower, up)) * (1.0 + 0.25 * lit);
  vec3 towerCol = mix(dayCol, nightCol, uNeon);
  col = mix(col, towerCol, edge);

  // A pale crescent remains visible in the daytime, becoming luminous after
  // dark. Directional sky math keeps it independent of the camera orbit.
  vec3 moonDirection = normalize(vec3(-0.48, 0.42, -0.76));
  float moon = 1.0 - smoothstep(0.026, 0.028, distance(vDir, moonDirection));
  vec3 moonCut = normalize(moonDirection + vec3(0.013, 0.007, -0.004));
  moon *= smoothstep(0.022, 0.024, distance(vDir, moonCut));
  col = mix(col, mix(uHorizon * 0.8 + vec3(0.12), vec3(0.92, 0.84, 0.69), uNeon), moon * mix(0.6, 1.0, uNeon));

  // below the horizon: the horizon's own color, so the sea can fade into it
  if (up < 0.0) {
    col = horizonColor(uHorizon, uGlow, vDir.z / max(length(vDir.xz), 0.0001), uStorm);
  } else if (uStorm > 0.0) {
    // Heavy linear-space thunderheads: dark brooding bellies overhead, slate
    // mist matching STORM_FOG_COLOR at the horizon (no blinding white band),
    // and subtle internal lightning glow when flashes are allowed.
    vec3 stormZenith = vec3(0.014, 0.020, 0.032);
    vec2 sp = vDir.xz / (up + 0.22) * 1.45 + vec2(uTime * 0.035 * uMotion, uTime * 0.012 * uMotion);
    float deck = cloudNoise(sp);
    float anvil = cloudNoise(sp * 2.1 - vec2(uTime * 0.02 * uMotion, 3.7));
    float billow = smoothstep(0.28, 0.78, deck * 0.7 + anvil * 0.35);
    vec3 stormSky = mix(STORM_HORIZON, stormZenith, smoothstep(0.0, 0.55, up));
    vec3 cloudBreak = vec3(0.085, 0.105, 0.145);
    vec3 cloudBelly = vec3(0.011, 0.015, 0.024);
    vec3 stormClouds = mix(cloudBreak, cloudBelly, billow);
    float cloudMask = smoothstep(0.02, 0.26, up);
    stormSky = mix(stormSky, stormClouds, cloudMask * 0.9);
    // Distant skyline drops into dark storm haze instead of glowing white.
    vec3 stormTower = mix(vec3(0.022, 0.028, 0.040), STORM_HORIZON, 0.55) + vec3(0.09, 0.075, 0.045) * lit * 0.5;
    stormSky = mix(stormSky, stormTower, edge * 0.85);
    // Internal sheet-lightning illumination inside cloud breaks (0 under reduced motion).
    float sheet = uLightning * (1.0 - billow * 0.55) * smoothstep(0.02, 0.35, up);
    stormSky += vec3(0.32, 0.38, 0.52) * sheet;
    col = mix(col, stormSky, clamp(uStorm * 0.96, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// Star shaders: one square point per star, soft round in the fragment shader,
// twinkling per `aSeed` unless reduced motion (`uMotion` 0) holds them steady.
const STAR_VERTEX = `
attribute float aSeed;
uniform float uTime;
uniform float uMotion;
varying float vTwinkle;
void main() {
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = 1.5 + 2.0 * fract(aSeed * 13.0);
  vTwinkle = mix(1.0, 0.45 + 0.55 * sin(uTime * (1.2 + aSeed * 3.0) + aSeed * 40.0), uMotion);
}`;

const STAR_FRAGMENT = `
varying float vTwinkle;
void main() {
  float a = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(vec3(0.9, 0.93, 1.0) * a * vTwinkle, a * vTwinkle);
}`;

/**
 * `night` (0..1) is the neon level that shows the stars; `storm` (0..1) hides
 * them behind cloud. A dome of dusk over the city, with stars and the glow of the streets along
 * the horizon. It follows the camera, so it never runs out at the edge of view.
 */
export function CitySky({
  night,
  storm = 0,
}: {
  night: number;
  storm?: number;
}) {
  const uCamZ = useMemo(() => ({ value: 0 }), []);
  useEffect(() => {
    SKY_UNIFORMS.uStorm.value = storm;
  }, [storm]);
  const root = useMemo(() => {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(RADIUS, 24, 16),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        uniforms: {
          // day, dusk, night or storm: shared with Ocean.tsx
          ...SKY_UNIFORMS,
          uTime: CITY_CLOCK.uTime,
          uMotion: CITY_CLOCK.uMotion,
          uCamZ,
          uShoreZ: { value: SHORE_Z },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -1;

    const positions = new Float32Array(STARS * 3);
    const seeds = new Float32Array(STARS);
    for (let i = 0; i < STARS; i++) {
      // upper hemisphere only: the cosine of the polar angle is never negative
      const theta = hash(i, 1) * Math.PI * 2;
      const phi = Math.acos(hash(i, 2));
      const r = RADIUS * 0.95;
      positions.set(
        [
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta),
        ],
        i * 3,
      );
      seeds[i] = hash(i, 3);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(positions, 3),
    );
    starGeometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    const stars = new THREE.Points(
      starGeometry,
      new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        uniforms: { uTime: CITY_CLOCK.uTime, uMotion: CITY_CLOCK.uMotion },
        transparent: true,
        depthWrite: false,
        fog: false,
      }),
    );
    stars.frustumCulled = false;
    stars.renderOrder = -1;

    const group = new THREE.Group();
    group.add(dome, stars);
    return group;
  }, [uCamZ]);

  useFrame(({ camera }) => {
    root.position.copy(camera.position);
    uCamZ.value = camera.position.z;
  });
  // the stars come out as the day goes, hidden behind storm clouds
  useEffect(() => {
    const stars = root.children[1];
    if (stars) stars.visible = night > 0.3 && storm < 0.4;
  }, [root, night, storm]);

  useEffect(() => () => disposeSky(root), [root]);

  return <primitive object={root} />;
}

// Frees the dome's and stars' geometry and materials when the sky unmounts.
function disposeSky(root: THREE.Group) {
  for (const child of root.children) {
    if (isMesh(child) || isPoints(child)) {
      child.geometry.dispose();
      for (const m of [child.material].flat()) m.dispose();
    }
  }
}
