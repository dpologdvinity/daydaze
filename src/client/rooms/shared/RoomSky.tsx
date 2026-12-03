// Shared gradient sky dome for outdoor daytime rooms, replacing flat
// background colors with a zenith-to-horizon blend that matches room fog.
import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";

const VERTEX = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = `
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.24, h));
  col = mix(col, uZenith, smoothstep(0.18, 0.72, h));
  gl_FragColor = vec4(col, 1.0);
}`;

/**
 * Sky dome for outdoor daytime rooms: blends from the horizon (matching the
 * room's fog) up to a softer atmospheric blue at the zenith, so Neutral tone
 * mapping does not read as a flat saturated wall.
 */
export function RoomSky({
  zenith = "#4f8fd4",
  mid = "#8ec0ea",
  horizon = "#d8e9f7",
  radius = 400,
}: {
  zenith?: string;
  mid?: string;
  horizon?: string;
  radius?: number;
}): JSX.Element {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uZenith: { value: new THREE.Color(zenith) },
          uMid: { value: new THREE.Color(mid) },
          uHorizon: { value: new THREE.Color(horizon) },
        },
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [zenith, mid, horizon],
  );

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} renderOrder={-1}>
      <sphereGeometry args={[radius, 32, 16]} />
    </mesh>
  );
}
