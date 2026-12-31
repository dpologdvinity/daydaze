// The curling sheet in the 3D rink: the house rings, the hack and the stones as
// one instanced mesh. While an end is on it takes over the player (seated at
// the hack, then sweeping behind the stone) and the camera through cameraHold,
// and hands both back when she leaves the session or the sheet unmounts. Part of
// `activities/icerink`, composed by `../IceRink.tsx`; the state is
// `./curling.ts` and the panel `./CurlingPanel.tsx`.
//
// Room space: meters, +z south. The sheet runs along +x (east): the hack at
// `HACK_X`, the house centered on `BUTTON_X`, both on z = 0.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import {
  BUTTON_X,
  HACK_X,
  type Slide,
  STONES,
} from "../../../../game/minigames/curling.ts";
import { useReducedMotion } from "../../../motion.ts";
import { cameraHold } from "../../../world/cameraHold.ts";
import { placePlayer, type Player } from "../../../world/PlayerController.tsx";
import { curling, tick } from "./curling.ts";

/** The height of the ice surface the sheet is laid on, meters. */
const ICE_Y = 0.07;
/** The house, outside in: blue 12-foot, white 8-foot, red 4-foot, button. */
const HOUSE = [
  { r: 1.83, color: "#2a5aff" },
  { r: 1.2, color: "#f4f8ff" },
  { r: 0.6, color: "#e0283a" },
  { r: 0.15, color: "#f4f8ff" },
] as const;
/** The yaw that faces +x (down the sheet, toward the house). */
const FACE_X = Math.PI / 2;
/** Scales an unused stone instance to nothing. */
const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
/** Scratch matrix reused every frame (no per-frame allocation). */
const m = new THREE.Matrix4();

/**
 * The curling sheet laid along the rink: the house (four colored rings and a
 * tee line) on the ice at the far end, the hack at the near one, and the
 * stones as one instanced mesh with room for the six at rest plus the one
 * sliding. While an end is on, the player stands at the hack, then sweeps
 * along behind the stone, and the camera looks down the sheet from the west.
 * Every frame it also advances the session (`tick`).
 */
export function CurlingSheet({ player }: { player: Player }): JSX.Element {
  const calm = useReducedMotion();
  const camera = useThree((st) => st.camera);
  const stones = useRef<THREE.InstancedMesh>(null);
  const eye = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  // true while this sheet owns the player's seat and the camera hold
  const holding = useRef(false);
  const slide = useRef<Slide>({ x: 0, z: 0, speed: 0, stopped: false });
  const granite = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#5a5a66", roughness: 0.5 }),
    [],
  );
  // on unmount: end the session and hand the player and camera back
  useEffect(
    () => () => {
      curling.set({ phase: "off" });
      if (holding.current) player.seat = null;
      if (cameraHold.by === "curling") cameraHold.by = null;
    },
    [player],
  );
  useFrame((_, dt) => {
    const now = performance.now();
    const live = tick(now, slide.current);
    const s = curling.get();
    const inst = stones.current;
    if (inst) {
      let i = 0;
      for (const st of s.end.stones) {
        m.makeTranslation(st.x, ICE_Y + 0.055, st.z);
        inst.setMatrixAt(i++, m);
      }
      if (live) {
        m.makeTranslation(live.x, ICE_Y + 0.055, live.z);
        inst.setMatrixAt(i++, m);
      } else if (s.phase === "aim" || s.phase === "weight") {
        m.makeTranslation(HACK_X + 0.6, ICE_Y + 0.055, 0);
        inst.setMatrixAt(i++, m);
      }
      for (; i <= STONES; i++) inst.setMatrixAt(i, hidden);
      inst.instanceMatrix.needsUpdate = true;
    }
    // the session is off (she left, or the sheet is going away): give the
    // player back (placed 1.5 m beside the hack) and the camera, once. While
    // the end is merely `over` she stays seated and the camera stays held
    // until she leaves.
    if (s.phase === "off") {
      if (holding.current) {
        holding.current = false;
        player.seat = null;
        placePlayer(player, HACK_X, 1.5);
        if (cameraHold.by === "curling") cameraHold.by = null;
      }
      return;
    }
    holding.current = true;
    cameraHold.by = "curling";
    // at the hack to throw; then sweeping along just behind (0.9 m west of)
    // the stone and 0.35 m to its side
    const px = live ? live.x - 0.9 : HACK_X - 0.3;
    const pz = live ? live.z + 0.35 : 0;
    // eslint-disable-next-line no-restricted-syntax -- one-time lazy init of the player's seat, not per frame
    player.seat ??= { position: new THREE.Vector3(), yaw: 0 };
    player.seat.position.set(px, ICE_Y, pz);
    player.seat.yaw = FACE_X;
    player.seat.sit = false;
    player.seat.stride = s.phase === "sliding";
    // the camera trails the player down the sheet but stops 2 m short of the
    // button, so the house stays in view
    const cx = Math.max(HACK_X, Math.min(BUTTON_X - 2, px));
    eye.set(cx - 4.5, 3, 0);
    look.set(cx + 4, 0, 0);
    camera.position.lerp(eye, calm ? 1 : 1 - Math.exp(-dt * 2.5));
    camera.lookAt(look);
  });
  return (
    <group>
      {HOUSE.map((ring, i) => (
        <mesh
          key={ring.r}
          position={[BUTTON_X, ICE_Y + 0.001 * i, 0]}
          rotation-x={-Math.PI / 2}
        >
          <circleGeometry args={[ring.r, 40]} />
          <meshStandardMaterial
            color={ring.color}
            roughness={0.2}
            polygonOffset
            polygonOffsetFactor={-1 - i}
          />
        </mesh>
      ))}
      {/* the hack (the throwing foothold) and the tee line across the house */}
      <mesh position={[HACK_X, ICE_Y + 0.01, 0]}>
        <boxGeometry args={[0.12, 0.03, 0.4]} />
        <meshStandardMaterial color="#141018" />
      </mesh>
      <mesh position={[BUTTON_X, ICE_Y + 0.005, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.03, 4]} />
        <meshBasicMaterial color="#141018" />
      </mesh>
      <instancedMesh
        ref={stones}
        args={[undefined, granite, STONES + 1]}
        // its bounds come from the first frame, when no stone is out yet
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.145, 0.15, 0.11, 18]} />
      </instancedMesh>
    </group>
  );
}
