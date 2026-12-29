// The Plaza's night sky: a violet gradient dome with a pink city glow on the
// horizon, and stars that hold still under reduced motion.
import { Stars } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useReducedMotion } from "../../../motion.ts";
import { canvasTex, hdr } from "../../shared/materials.ts";

// Night sky: violet overhead, a sodium-pink city glow on the horizon.
// Shared across mounts; `h` is the view direction's height (0 at the horizon).
export const SKY = new THREE.ShaderMaterial({
  uniforms: {
    uTop: { value: new THREE.Color("#04020c") },
    uMid: { value: new THREE.Color("#1c0a3a") },
    uGlow: { value: new THREE.Color("#ff4f8a") },
  },
  vertexShader: `varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uGlow; varying vec3 vDir;
    void main() {
      float h = vDir.y;
      vec3 c = mix(uMid, uTop, smoothstep(0.08, 0.55, h));
      // the glow hugs the horizon and dies off below it
      float glow = 1.0 - smoothstep(0.0, 0.22, h);
      c = mix(c, uGlow, pow(glow, 2.2) * 0.85 * smoothstep(-0.06, 0.0, h));
      gl_FragColor = vec4(c, 1.0);
    }`,
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
});

// Texture for the office towers far behind the shops: a 64 px grid of 8 px
// cells, about one in four lit (warm, pink or dim violet), placed by a
// deterministic hash. Repeats [1, 1].
export const WINDOWS = canvasTex(
  64,
  64,
  (ctx) => {
    ctx.fillStyle = "#06030c";
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 2; y < 64; y += 8) {
      for (let x = 2; x < 64; x += 8) {
        const n = Math.sin(x * 91.7 + y * 47.3) * 9631.7;
        const r = n - Math.floor(n);
        if (r < 0.7) continue;
        ctx.fillStyle = r > 0.92 ? "#ff8ad8" : r > 0.8 ? "#ffd27a" : "#5a3c7a";
        ctx.fillRect(x, y, 4, 5);
      }
    }
  },
  [1, 1],
);

/** A row of box towers from x -60 to 60, merged into one geometry. Heights
 * (6 to 18 m), widths and depth jitter come from a seeded hash, so the same
 * `(zFar, seed)` always gives the same skyline; towers stand between `zFar`
 * and 16 m beyond it (north). UVs are scaled so window cells stay 4 m. */
function skylineGeometry(zFar: number, seed: number) {
  const parts: THREE.BufferGeometry[] = [];
  let x = -60;
  let i = 0;
  while (x < 60) {
    const n = Math.sin((i + seed) * 12.3) * 4375.85;
    const r = n - Math.floor(n);
    const w = 3 + r * 5;
    const h = 6 + ((r * 7.3) % 1) * 12;
    const z = zFar - ((r * 3.1) % 1) * 16;
    const g = new THREE.BoxGeometry(w, h, 4);
    // scale UVs so each window cell stays the same size on every tower
    const uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, uv.getX(k) * (w / 4), uv.getY(k) * (h / 4));
    }
    g.translate(x + w / 2, h / 2 - 0.5, z);
    parts.push(g);
    x += w + 0.6 + r * 2;
    i++;
  }
  const merged = mergeGeometries(parts);
  if (!merged) throw new Error("Skyline parts have mismatched attributes.");
  return merged;
}

/** The sky: gradient dome, stars, two rows of towers and a moon, all far
 * behind the shops (north). The dome is centered at the origin and does not
 * follow the camera. Geometry and the cloned window texture are not disposed
 * on unmount. */
export function Sky() {
  const calm = useReducedMotion();
  const skyline = useMemo(() => skylineGeometry(-30, 0), []);
  // a second, fogged row far behind: depth without any new light
  const far = useMemo(() => skylineGeometry(-70, 40), []);
  const windows = useMemo(() => {
    const t = WINDOWS.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    return t;
  }, []);
  useEffect(
    () => () => {
      skyline.dispose();
      far.dispose();
      windows.dispose();
    },
    [skyline, far, windows],
  );
  return (
    <>
      <mesh material={SKY} scale={90} renderOrder={-1}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <Stars
        radius={70}
        depth={10}
        count={1400}
        factor={3}
        saturation={0.6}
        fade
        speed={calm ? 0 : 0.6}
      />
      <mesh geometry={far}>
        <meshBasicMaterial color="#2b1846" />
      </mesh>
      <mesh geometry={skyline}>
        <meshBasicMaterial map={windows} color="#b8a8c8" />
      </mesh>
      {/* the moon, with a soft halo */}
      <group position={[-30, 30, -60]}>
        <mesh>
          <circleGeometry args={[2.4, 40]} />
          <meshBasicMaterial
            color={hdr("#ffe6f4", 1.6)}
            toneMapped={false}
            fog={false}
          />
        </mesh>
        <mesh position-z={-0.1}>
          <circleGeometry args={[7, 40]} />
          <meshBasicMaterial
            color="#ff8ad8"
            transparent
            opacity={0.12}
            depthWrite={false}
            fog={false}
          />
        </mesh>
      </group>
    </>
  );
}
