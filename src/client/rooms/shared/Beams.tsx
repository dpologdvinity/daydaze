// Club light beams: additive shader cones that fake volumetric light, since
// real lights are the main per-pixel cost in forward shading. Used by the
// club rooms in `../nightlife/` plus the plaza, roller rink, amusement park
// and Sugar Rush.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useReducedMotion } from "../../motion.ts";
import { hdr } from "./materials.ts";

// One shared 6.5 m cone. The apex sits at the mesh origin (the lamp) and the
// open base points down +z, which is the axis `Object3D.lookAt` aims at the
// target, so a beam always opens away from its lamp toward the aim point.
const BEAM_GEO = (() => {
  const g = new THREE.ConeGeometry(0.85, 6.5, 32, 1, true);
  g.translate(0, -3.25, 0);
  g.rotateX(-Math.PI / 2);
  return g;
})();

// Fragment brightness: strongest where the surface faces the viewer (`core`, so
// the cone has soft edges) and toward the apex (uv.y = 1 there; fades as the
// cone widens). Additive, no depth write, so overlapping beams just add up.
function beamMat(color: string) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: hdr(color, 0.9) } },
    vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV;
      void main() {
        vY = uv.y;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform vec3 uColor; varying float vY; varying vec3 vN; varying vec3 vV;
      void main() {
        float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.5);
        gl_FragColor = vec4(uColor * core * pow(vY, 1.3) * 0.32, 1.0);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** One light beam: where the lamp is, its color, and where it is in the sweep. */
export type Beam = {
  /** The lamp (cone apex), in the parent's local space, meters. */
  position: [number, number, number];
  /** CSS color; boosted to HDR for bloom. */
  color: string;
  /** Radians offset into the sweep, so beams do not move in lockstep. */
  phase: number;
  /** Stretches the 6.5 m cone. */
  length?: number;
};

/**
 * Spotlight cones sweeping around `aim` (x, z) at height `aimY`; they hold
 * still under reduced motion. Each beam's target moves on an ellipse about
 * `aim` with half-axes `spread` = [x, z] meters. `beams` must be stable: its
 * identity rebuilds the shader materials.
 */
export function Beams({
  beams,
  aim,
  aimY = 0,
  spread = [2.2, 1.8],
}: {
  beams: readonly Beam[];
  aim: readonly [number, number];
  aimY?: number;
  spread?: readonly [number, number];
}) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const mats = useMemo(() => beams.map((b) => beamMat(b.color)), [beams]);
  useEffect(
    () => () => {
      for (const m of mats) m.dispose();
    },
    [mats],
  );
  const target = useMemo(() => new THREE.Vector3(), []);
  const calm = useReducedMotion();
  // Beam i turns to look at its own target each frame; `target` is reused.
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    const list = refs.current;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const beam = beams[i];
      if (!m || !beam) continue;
      const ph = beam.phase;
      target.set(
        aim[0] + Math.sin(t * 0.5 + ph) * spread[0],
        aimY,
        aim[1] + Math.cos(t * 0.37 + ph) * spread[1],
      );
      m.lookAt(target);
    }
  });
  return (
    <>
      {beams.map((b, i) => (
        <mesh
          key={i}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={b.position}
          scale={b.length ? b.length / 6.5 : 1}
          geometry={BEAM_GEO}
          material={mats[i]}
        />
      ))}
    </>
  );
}
