// The Haunted House room: a boardwalk walk-through haunt of black plywood
// corridors with cheesecloth sheets, cobwebs, UV paint, a red glow and a
// stuttering green strobe, drifting ghosts and the escape-room set. The walls, floor paint, signs and
// light pools are one merged Kit (./hauntedhouse/build.ts); the gothic bed,
// cabinet, commode, statue, dead tree, rocking chair and lantern are Poly
// Haven models. Positions come from `src/game/rooms.ts` (`HAUNTED_WALLS`), so
// the route is as it was. The escape-room puzzle is `./haunted/EscapeSet.tsx`.
// Frame: the house is 14 x 12 m (x +-7, z +-6, +z south); the route winds
// between the inner walls.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { HAUNTED_WALLS, ROOMS } from "../../../game/rooms.ts";
import { useReducedMotion } from "../../motion.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";

import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop } from "../shared/Prop.tsx";
import { EscapeSet } from "./haunted/EscapeSet.tsx";
import { HauntedDecor } from "./haunted/MeshyDecor.tsx";
import { Kit } from "../shops/food/real/kit.ts";
import { buildHaunt } from "./hauntedhouse/build.ts";
import type { Player } from "../../world/PlayerController.tsx";
import { hdr } from "../shared/materials.ts";

/** Number of sheet ghosts (one instanced mesh). */
const GHOSTS = 7;
/** The up axis, for turning each ghost. */
const Y = new THREE.Vector3(0, 1, 0);
/** Portrait frames with glowing red eyes, hung on the outer walls. */
const PORTRAITS: readonly [number, number, number, number][] = [
  // x, y, z, yaw: frames on the outer walls, eyes that glow
  [-6.9, 1.9, -4.5, Math.PI / 2],
  [-6.9, 1.9, 3, Math.PI / 2],
  [6.9, 1.9, -0.5, -Math.PI / 2],
  [2, 1.9, -5.9, 0],
];

// Scratch objects reused every frame so `useFrame` allocates nothing.
const scratch = {
  m: new THREE.Matrix4(),
  q: new THREE.Quaternion(),
  p: new THREE.Vector3(),
  s: new THREE.Vector3(1, 1, 1),
};

/** A sheet ghost: a rounded dome over a smooth flared skirt, one lathed
 * geometry about 1.2 m tall and 0.84 m across at the hem. */
function ghostGeometry() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.sin(a) * 0.32, 0.9 + Math.cos(a) * 0.32));
  }
  pts.push(new THREE.Vector2(0.36, 0.3), new THREE.Vector2(0.42, 0));
  return new THREE.LatheGeometry(pts, 16);
}

/**
 * The Haunted House: dark rooms joined by gaps in the walls, sheet ghosts
 * drifting through them, portraits whose eyes glow, candles that gutter and
 * a cold blue glow at the back. Spooky, never gory: no zombies. `onPick` is
 * the floor-click handler; `player` goes to the escape-room set.
 */
export function HauntedHouse({
  onPick,
  player,
}: {
  onPick: PickHandler;
  player: Player;
}) {
  const calm = useReducedMotion();
  const ghosts = useRef<THREE.InstancedMesh>(null);
  // lights whose intensity is animated in place each frame
  const candle = useRef<THREE.PointLight>(null);
  const strobe = useRef<THREE.PointLight>(null);
  const ghost = useMemo(ghostGeometry, []);
  // the outer walls and the inner ones that make the route wind: each
  // `HAUNTED_WALLS` polygon is reduced to its bounding box (center and size)
  // and everything is built as one merged Kit. Not disposed on unmount.
  const room = useMemo(() => {
    const inner = HAUNTED_WALLS.map((w) => {
      const xs = w.map(([x]) => x);
      const zs = w.map(([, z]) => z);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const z0 = Math.min(...zs);
      const z1 = Math.max(...zs);
      return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
    });
    const kit = new Kit();
    buildHaunt(kit, [
      { x: 0, z: -6, w: 14, d: 0.2 },
      { x: -7, z: 0, w: 0.2, d: 12 },
      { x: 7, z: 0, w: 0.2, d: 12 },
      ...inner,
    ]);
    return kit.build();
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * (calm ? 0.3 : 1);
    const g = ghosts.current;
    if (g) {
      const { m, q, p, s } = scratch;
      for (let i = 0; i < GHOSTS; i++) {
        // each drifts a slow loop of its own through the rooms
        const a = t * (0.15 + i * 0.02) + i * 1.7;
        p.set(
          Math.sin(a) * (3.5 + (i % 3)),
          0.4 + Math.sin(t * 1.3 + i) * 0.25,
          Math.cos(a * 0.8) * 4.2,
        );
        q.setFromAxisAngle(Y, a);
        g.setMatrixAt(i, m.compose(p, q, s));
      }
      g.instanceMatrix.needsUpdate = true;
    }
    // the green strobe stutters: bright for a third of every 1/3 s step cycle
    // (about three flashes a second); reduced motion holds it steady
    if (strobe.current)
      strobe.current.intensity = calm
        ? 2.4
        : 1.2 + (Math.floor(t * 9) % 3 === 0 ? 3.4 : 0);
    // the candle gutters
    if (candle.current)
      candle.current.intensity =
        2.2 + (calm ? 0 : Math.sin(t * 13) * 0.4 + Math.sin(t * 7.3) * 0.3);
  });
  return (
    <>
      {/* the escape-room puzzle set (its own lights and props) */}
      <EscapeSet player={player} />
      <color attach="background" args={["#050208"]} />
      <fog attach="fog" args={["#0a0414", 6, 24]} />
      <hemisphereLight args={["#9a7ac8", "#2a1a3a", 2.4]} />
      <pointLight
        ref={candle}
        position={[-4.5, 1.6, 3.6]}
        color="#ff9a3c"
        intensity={2.2}
        distance={8}
      />
      <pointLight
        position={[4.5, 1.4, -4.6]}
        color="#ff2a3a"
        intensity={4}
        distance={9}
      />
      <pointLight
        ref={strobe}
        position={[2, 2.2, -1.5]}
        color="#33ff66"
        intensity={2.4}
        distance={8}
      />
      <Floor
        width={14}
        depth={12}
        center={[0, 0]}
        color="#6a5476"
        texture={{ id: "dark_wooden_planks", scale: 0.5 }}
        matte
        roughness={0.85}
        low={{ metalness: 0, roughness: 0.9 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["haunted-house"]} color="#7a5cff" />
      <primitive object={room} />
      <HauntedDecor />
      {PORTRAITS.map(([x, y, z, yaw], i) => (
        <group key={i} position={[x, y, z]} rotation-y={yaw}>
          <mesh>
            <boxGeometry args={[0.9, 1.2, 0.06]} />
            <meshStandardMaterial
              color="#5a3a1a"
              metalness={0.4}
              roughness={0.5}
            />
          </mesh>
          <mesh position={[0, 0, 0.04]}>
            <planeGeometry args={[0.7, 1]} />
            <meshStandardMaterial color="#1a1420" />
          </mesh>
          {[-0.1, 0.1].map((ex) => (
            <mesh key={ex} position={[ex, 0.15, 0.05]}>
              <circleGeometry args={[0.03, 8]} />
              <meshBasicMaterial color={hdr("#ff3a3a", 4)} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      {/* a gothic commode by the door with candles on top, and the haunt's
          set pieces: a bed, a cabinet, a statue, a dead tree, a rocker */}
      <Suspense fallback={null}>
        <Prop
          model="GothicCommode_01"
          dir="nightlife"
          width={1.4}
          depth={0.6}
          height={0.9}
          shade="#9c8f86"
          position={[-4.5, 0, 3.6]}
        />
        <Prop
          model="GothicBed_01"
          dir="nightlife"
          width={1.7}
          depth={2.3}
          height={1.9}
          shade="#a89a90"
          position={[-4.6, 0, -4.5]}
        />
        <Prop
          model="GothicCabinet_01"
          dir="nightlife"
          width={1.2}
          depth={0.6}
          height={2.2}
          shade="#a89a90"
          position={[-1.6, 0, -5.55]}
        />
        <Prop
          model="gothic_statue"
          dir="nightlife"
          width={0.8}
          depth={0.8}
          height={1.9}
          shade="#9aa0b0"
          position={[5.8, 0, -5]}
        />
        <Prop
          model="dead_tree_trunk"
          dir="nightlife"
          width={1.1}
          depth={1.1}
          height={2.5}
          position={[5.9, 0, -1.2]}
        />
        <Prop
          model="Rockingchair_01"
          dir="nightlife"
          width={0.7}
          depth={1.0}
          height={1.0}
          yaw={2.6}
          shade="#a89a90"
          position={[1.2, 0, -4.7]}
        />
        <Prop
          model="Lantern_01"
          dir="nightlife"
          width={0.3}
          depth={0.3}
          height={0.45}
          position={[3.5, 0, -4.9]}
        />
      </Suspense>
      {/* three candle stubs on the commode (the warm point light at the same
          spot makes them gutter) */}
      {[-0.3, 0, 0.3].map((dx) => (
        <mesh key={dx} position={[-4.5 + dx, 0.95, 3.6]}>
          <cylinderGeometry args={[0.04, 0.04, 0.3 - Math.abs(dx) * 0.3, 8]} />
          <meshBasicMaterial color={hdr("#ffd27a", 2)} toneMapped={false} />
        </mesh>
      ))}
      <instancedMesh ref={ghosts} args={[ghost, undefined, GHOSTS]}>
        <meshStandardMaterial
          color="#e8f0ff"
          emissive="#9ab8ff"
          emissiveIntensity={0.6}
          transparent
          opacity={0.55}
          depthWrite={false}
        />
      </instancedMesh>
    </>
  );
}
