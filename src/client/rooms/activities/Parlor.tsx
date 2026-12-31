// Ink & Needle, a Lower East Side piercing studio: dark red walls hung with
// flash, checker linoleum, a reclined client chair under a task lamp, glass
// jewelry cases down both walls and a talking piercer. The static fit-out is
// one merged group (`./parlor/build.ts`); the cases keep their twinkling glints.
// Mounted by the room switch in `src/client/rooms/`; the layout (bounds, case
// rectangles, the piercer's spot) is `PARLOR` in
// `src/game/venues/dining/salon.ts`. Frame: x east, z south, the sign on the
// back (north) wall at `bounds.z0`.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { PARLOR } from "../../../game/venues/dining/salon.ts";
import { useReducedMotion } from "../../motion.ts";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { hdr } from "../shared/materials.ts";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "../shops/food/real/kit.ts";
import { HdriLight } from "../shared/HdriLight.tsx";
import {
  H,
  buildParlor,
  ceilingMaterial,
  checkerTexture,
} from "./parlor/build.ts";

// black lacquer cases lined in velvet, lit from inside
const LACQUER = new THREE.MeshStandardMaterial({
  color: "#1c1a1e",
  roughness: 0.3,
});
const VELVET = new THREE.MeshStandardMaterial({
  color: "#7a1f3a",
  roughness: 0.95,
});
/** The shop's signature hot pink: sign and portal pads. */
const PINK = "#ff2f9a";
const { bounds } = PARLOR;
/** Room width (x) and depth (z) in meters. */
const W = bounds.x1 - bounds.x0;
const D = bounds.z1 - bounds.z0;

/** Vix, the piercer's look. */
const PIERCER: Look = {
  skin: "#c48d68",
  hairStyle: "shag",
  hairColor: "#7b4dff",
  lips: "lips-burgundy-cherry",
  brows: "brows-y2k-thin",
  outfit: "baby-tee-mini",
  outfitColor: "#141018",
  shadow: "#d23cff",
};

/** One jewelry case (rectangle `c` from `PARLOR.cases`): a lacquer base, a
 * velvet top lit from inside, a glass hood and eight glints along its length
 * that twinkle (held still under reduced motion). */
function Case({ c }: { c: (typeof PARLOR.cases)[number] }) {
  const calm = useReducedMotion();
  // the group of eight glint spheres, scaled in place each frame
  const glints = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = glints.current;
    if (!g || calm) return;
    for (let i = 0; i < g.children.length; i++) {
      g.children[i].scale.setScalar(
        0.6 + Math.abs(Math.sin(clock.elapsedTime * 2 + i)) * 0.6,
      );
    }
  });
  const cx = (c.x0 + c.x1) / 2;
  const cz = (c.z0 + c.z1) / 2;
  const depth = c.z1 - c.z0;
  return (
    <group position={[cx, 0, cz]}>
      <mesh position-y={0.45} material={LACQUER}>
        <boxGeometry args={[c.x1 - c.x0, 0.9, depth]} />
      </mesh>
      <mesh position-y={0.92} material={VELVET}>
        <boxGeometry args={[c.x1 - c.x0 - 0.1, 0.04, depth - 0.1]} />
      </mesh>
      <mesh position={[0, 0.96, 0]}>
        <boxGeometry args={[c.x1 - c.x0 - 0.12, 0.012, depth - 0.12]} />
        <meshBasicMaterial color={hdr("#f4f8ff", 0.8)} toneMapped={false} />
      </mesh>
      <mesh position-y={1.05}>
        <boxGeometry args={[c.x1 - c.x0, 0.25, depth]} />
        <meshStandardMaterial
          color="#cfe9ff"
          transparent
          opacity={0.18}
          roughness={0.05}
        />
      </mesh>
      <group ref={glints}>
        {Array.from({ length: 8 }, (_, i) => (
          <mesh
            key={i}
            position={[
              ((i % 2) - 0.5) * 0.3,
              0.96,
              -depth / 2 + 0.4 + (i * (depth - 0.8)) / 7,
            ]}
          >
            <sphereGeometry args={[0.025, 8, 6]} />
            <meshBasicMaterial
              color={hdr(
                ["#ffffff", "#ffcb5c", "#f2a98f", "#cfe9ff"][i % 4],
                2,
              )}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/**
 * Ink & Needle on Gallery Row: a moody parlor with flash art on the walls,
 * glass cases of fine jewelry and a reclined piercing chair. Tap Vix, the
 * piercer, or use the parlor's panel to pick a spot and a piece.
 */
export function Parlor({ onPick }: { onPick: PickHandler }): JSX.Element {
  // The static fit-out, a ceiling plane and the checker floor texture, built
  // once and freed on unmount.
  const built = useMemo(() => {
    const group = buildParlor();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    // the ceiling plane spans the room at height H, facing down
    ceiling.position.set(0, H, 0);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling);
    return { group, ceilingMat, floor: checkerTexture() };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.ceilingMat.dispose();
      built.floor.dispose();
    },
    [built],
  );
  return (
    <>
      <color attach="background" args={["#0e0812"]} />
      <HdriLight file="aft_lounge" intensity={0.15} />
      {/* a dim red wash overall, a cold 5000 K task light over the chair */}
      <hemisphereLight args={["#e8b0b8", "#2a0c22", 1.2]} />
      <pointLight
        position={[0, 2.2, -1.8]}
        color="#f4f8ff"
        intensity={7}
        distance={7}
      />
      <pointLight
        position={[0, 2.4, 1.5]}
        color="#ff4a5a"
        intensity={3}
        distance={9}
      />
      <Floor
        width={W}
        depth={D}
        color="#ffffff"
        map={built.floor}
        matte
        roughness={0.6}
        low={{ metalness: 0, roughness: 0.6 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS.piercing} color={PINK} />
      <primitive object={built.group} />
      {PARLOR.cases.map((c) => (
        <Case key={c.x0} c={c} />
      ))}
      <NeonText
        text="INK & NEEDLE"
        color={PINK}
        font={MARQUEE}
        width={3.2}
        k={3.2}
        position={[0, 2.45, bounds.z0 + 0.03]}
        flicker
      />
      <TalkingNpc
        name="Vix"
        role="piercer"
        look={PIERCER}
        mood="idle"
        at={[PARLOR.piercer[0], 0, PARLOR.piercer[1]]}
        rot={-Math.PI / 2}
        seed={361}
        greet
        context={{ venue: "piercing", neighborhood: "arts-district" }}
      />
    </>
  );
}
