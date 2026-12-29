// Arrow keys pan an orbit-controlled view (the dressing room and the character
// lab): Up moves the view up, Left moves it left. Sliders, pickers and text
// fields keep their own arrow keys (ignoresKeys). Used by `DressingStudio.tsx`
// and `lab/LabStage.tsx`.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { ignoresKeys } from "../world/keyTargets.ts";

/** Each arrow's (right, up) share of the pan. */
const PAN_KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};
/** Pan speed, as a share of the camera's distance from its target per second. */
const PAN_SPEED = 0.8;
// Scratch vectors reused every frame (no per-frame allocation): the camera's
// right and up axes, this frame's pan, and the orbit target before it moved.
const right = new THREE.Vector3();
const up = new THREE.Vector3();
const delta = new THREE.Vector3();
const from = new THREE.Vector3();

/**
 * Pans `camera` and the orbit target together while an arrow key is held. The
 * target stays within `limit` meters of `home` (no limit by default). The
 * canvas's `data-key-pan` holds the target's world offset from `home` ("x,y"
 * in meters), for tests. `controls` is the orbit controls ref; `home` is the
 * target's resting point (the pan is relative to it). Alt, Ctrl and Meta chords pass through.
 */
export function useKeyPan(
  controls: RefObject<OrbitControlsImpl | null>,
  camera: THREE.Camera,
  home: THREE.Vector3,
  limit = Infinity,
) {
  const gl = useThree((s) => s.gl);
  // a canvas that renders on demand (the lab's still pose) needs a nudge
  const invalidate = useThree((s) => s.invalidate);
  // codes of the arrow keys now down; emptied on blur so a key released
  // off-window cannot leave the view drifting
  const held = useRef(new Set<string>());

  useEffect(() => {
    const keys = held.current;
    const down = (e: KeyboardEvent) => {
      if (!(e.code in PAN_KEYS) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (ignoresKeys(e.target, e.code)) return;
      keys.add(e.code);
      invalidate();
      e.preventDefault();
    };
    const release = (e: KeyboardEvent) => keys.delete(e.code);
    const clear = () => keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", clear);
      keys.clear();
    };
  }, [invalidate]);

  useFrame((_, dt) => {
    const orbit = controls.current;
    if (!orbit || held.current.size === 0) return;
    let x = 0;
    let y = 0;
    for (const code of held.current) {
      x += PAN_KEYS[code]?.[0] ?? 0;
      y += PAN_KEYS[code]?.[1] ?? 0;
    }
    const step = camera.position.distanceTo(orbit.target) * PAN_SPEED * dt;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    from.copy(orbit.target);
    delta
      .set(0, 0, 0)
      .addScaledVector(right, x * step)
      .addScaledVector(up, y * step);
    orbit.target.add(delta);
    // keep the subject in reach: the target stays within `limit` of home
    delta.subVectors(orbit.target, home).clampLength(0, limit);
    orbit.target.copy(home).add(delta);
    camera.position.add(delta.subVectors(orbit.target, from));
    orbit.update();
    invalidate();
    gl.domElement.dataset.keyPan = `${(orbit.target.x - home.x).toFixed(2)},${(orbit.target.y - home.y).toFixed(2)}`;
  });
}
