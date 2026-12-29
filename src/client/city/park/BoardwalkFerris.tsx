// The Ferris wheel at the boardwalk's Fairground end: Arif's animated model
// (Poly Pizza, CC-BY; public/models/beach/ferris-animated.glb), turning slowly
// on its own clips. One instance, drawn only when the city plan's center
// (`cityFurniture.at`, refreshed as the player walks far enough to reload the
// plan, not every frame) is within DRAWN meters; it turns quarter-way around
// to face along the boardwalk. Its motor hum is mixed by the same distance
// (audio/rideAudio.ts).

import { useAnimations, useGLTF } from "@react-three/drei";
import { Suspense, useEffect, useRef, type JSX } from "react";
import { getSharedAudioBus } from "../../../audio/audioBus.ts";
import {
  BOARDWALK_FERRIS_RANGE,
  FerrisMotorLoop,
  ferrisMotorParams,
} from "../../../audio/rideAudio.ts";
import { FERRIS } from "../../../game/city/buildings/boardwalk.ts";
import { useReducedMotion } from "../../motion.ts";
import { cityFurniture } from "../street/CityFurniture.tsx";

/** Arif's animated Ferris wheel (CC-BY, Poly Pizza). */
const URL = "/models/beach/ferris-animated.glb";
/** The model is 6.2 m tall; the wheel stands 26 m. */
const SCALE = 4.2;
/** Its lowest point sits 3.77 m below its origin. */
const BASE = 3.77 * SCALE;
/** The boardwalk deck height (m). */
const GROUND = 0.14;
/** Meters from the plan center past which it is left out. */
const DRAWN = 280;
/** How fast the clips play: a slow, restful turn. */
const SPEED = 0.25;

/** The model, with its clips playing slowly (stopped under reduced motion). */
function Wheel(): JSX.Element {
  const gltf = useGLTF(URL);
  const { actions } = useAnimations(gltf.animations, gltf.scene);
  const reduced = useReducedMotion();
  useEffect(() => {
    for (const action of Object.values(actions)) {
      if (!action) continue;
      action.timeScale = reduced ? 0 : SPEED;
      action.play();
    }
  }, [actions, reduced]);
  return (
    <primitive
      object={gltf.scene}
      position={[FERRIS.x, GROUND + BASE, FERRIS.z]}
      rotation={[0, Math.PI / 2, 0]}
      scale={SCALE}
    />
  );
}

/** The wheel and its motor loop; the wheel mounts only within `DRAWN`. */
export function BoardwalkFerris(): JSX.Element | null {
  const { at } = cityFurniture.use();
  const reduced = useReducedMotion();
  const distance = Math.hypot(at[0] - FERRIS.x, at[1] - FERRIS.z);
  const near = distance < DRAWN;
  const motor = useRef<FerrisMotorLoop | null>(null);

  useEffect(() => {
    const loop = (motor.current ??= new FerrisMotorLoop());
    const apply = () => {
      const { level, freq } = ferrisMotorParams(
        distance,
        BOARDWALK_FERRIS_RANGE,
        false,
        near && !reduced,
        SPEED,
      );
      loop.update(level, freq);
    };
    apply();
    const ctx = getSharedAudioBus().getContext();
    if (!ctx) return;
    // Retry once the shared AudioContext resumes even if the player stays still.
    ctx.addEventListener("statechange", apply);
    return () => {
      ctx.removeEventListener("statechange", apply);
    };
  }, [distance, near, reduced]);

  useEffect(() => {
    return () => {
      motor.current?.stop();
    };
  }, []);

  // its own Suspense: the wheel's file never holds the rest of the city
  return near ? (
    <Suspense fallback={null}>
      <Wheel />
    </Suspense>
  ) : null;
}
