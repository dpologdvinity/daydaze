// Rewind Video on Maple Drive in Suburbia: a neighborhood rental store with
// blue walls, gray gondolas of black cases under hanging genre signs, a wall of
// new releases, fluorescent troffers in a drop ceiling over checker vinyl, a
// counter with a till, candy and a CRT rolling color bars, a popcorn machine
// and Tasha at the register, plus the store's minigame hotspot pads. Layout
// comes from src/game/videoStore.ts; the static fit-out is one merged group
// (video/build.ts) and the cases are one instanced mesh.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, type JSX } from "react";
import * as THREE from "three";
import type { MinigameId } from "../../game/hotspots.ts";
import { hotspotsIn } from "../../game/hotspots.ts";
import type { Look } from "../../game/look.ts";
import { ROOMS } from "../../game/rooms.ts";
import { BOUNDS, CLERK, COUNTER } from "../../game/videoStore.ts";
import { useReducedMotion } from "../motion.ts";
import { isMesh } from "../world/guards.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { CrowdFigure } from "./shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "./shared/Floor.tsx";
import { GamePad } from "./shared/GamePad.tsx";
import { HdriLight } from "./shared/HdriLight.tsx";
import { MARQUEE, NeonText } from "./shared/Neon.tsx";
import { PortalPads } from "./shared/PortalPads.tsx";
import { TalkingNpc } from "./shared/TalkingNpc.tsx";
import { ShopSet } from "./real/ShopSet.tsx";
import { spineMesh } from "./real/shop.ts";
import {
  CASE_COLORS,
  H,
  barsTexture,
  buildVideo,
  ceilingMaterial,
  floorTexture,
} from "./video/build.ts";

const { x0, x1, z0, z1 } = BOUNDS;
const W = x1 - x0;
const D = z1 - z0;

const CLERK_LOOK: Look = {
  skin: "#94603f",
  hairStyle: "braids",
  hairColor: "#1b1014",
  lips: "lips-90s-caramel-ombre",
  brows: "brows-sculpted-espresso",
  outfit: "tracksuit-y2k",
  outfitColor: "#3fe0d0",
  shadow: "#3fe0d0",
};
const BROWSER: Look = {
  ...CLERK_LOOK,
  skin: "#f3d4c4",
  hairStyle: "pixie",
  hairColor: "#ff4fb3",
  outfit: "jeans",
  outfitColor: "#141018",
  shadow: "#ff2f9a",
};

/** The merged store, its cases, its ceiling, floor map and the CRT picture. */
function useStore() {
  const built = useMemo(() => {
    const { group, cases } = buildVideo();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const boxes = spineMesh(cases, CASE_COLORS, 0.4);
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, 0);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling, boxes);
    return {
      group,
      boxes,
      ceilingMat,
      floor: floorTexture(),
      bars: barsTexture(),
    };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      const m = built.boxes.material;
      if (!Array.isArray(m)) {
        if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
        m.dispose();
      }
      built.boxes.dispose();
      built.ceilingMat.map?.dispose();
      built.ceilingMat.dispose();
      built.floor.dispose();
      built.bars.dispose();
    },
    [built],
  );
  return built;
}

/**
 * Rewind Video on Maple Drive: blue walls, gray gondolas of cases under
 * hanging genre signs, a wall of new releases, a CRT rolling color bars on
 * the counter, the return box and a popcorn machine. Throwback Trivia waits
 * at the counter with Tasha.
 */
export function VideoStore({
  onPick,
  onGame,
}: {
  onPick: PickHandler;
  onGame: (game: MinigameId) => void;
}): JSX.Element {
  const calm = useReducedMotion();
  const store = useStore();
  useFrame((_, dt) => {
    if (!calm) store.bars.offset.y = (store.bars.offset.y + dt * 0.15) % 1;
  });
  const ccz = (COUNTER.z0 + COUNTER.z1) / 2;
  const tv = useMemo(() => [[4.95, 1.03, ccz + 0.05, 0]] as const, [ccz]);
  const till = useMemo(
    () => [[6.8, 1.03, ccz - 0.05, Math.PI]] as const,
    [ccz],
  );
  const clock = useMemo(() => [[2.5, 2.35, z0 + 0.04, 0]] as const, []);
  return (
    <>
      <color attach="background" args={["#0a1430"]} />
      <HdriLight file="anniversary_lounge" intensity={0.2} />
      {/* fluorescents, 4500 K and slightly green, from the troffers overhead */}
      <hemisphereLight args={["#f2f6ec", "#7d86a0", 2]} />
      <pointLight
        position={[-1, 2.7, 0]}
        color="#f4f8ec"
        intensity={11}
        distance={16}
      />
      <pointLight
        position={[5.5, 2.5, 0.5]}
        color="#ffe8c8"
        intensity={4}
        distance={8}
      />
      <Floor
        width={W}
        depth={D}
        color="#b9bcc0"
        map={store.floor}
        low={{ metalness: 0, roughness: 0.5 }}
        roughness={0.5}
        mirror={0}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["video-store"]} color="#4fe3ff" />
      <primitive object={store.group} />
      <ShopSet
        model="Television_01"
        width={0.62}
        depth={0.55}
        height={0.55}
        at={tv}
        screen={store.bars}
      />
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={till}
      />
      <ShopSet
        model="wall_clock"
        width={0.4}
        depth={0.06}
        height={0.4}
        at={clock}
      />
      <NeonText
        text="REWIND"
        color="#ffd84f"
        font={MARQUEE}
        width={2.4}
        k={3}
        position={[5.7, 2.45, z0 + 0.06]}
      />
      <TalkingNpc
        name="Tasha"
        role="cashier"
        look={CLERK_LOOK}
        mood="idle"
        at={[CLERK[0], 0, CLERK[1]]}
        rot={0}
        seed={491}
        greet
        context={{ venue: "video-store", neighborhood: "suburbia" }}
      />
      <group position={[-3.5, 0, -2]} rotation-y={-Math.PI / 2}>
        <CrowdFigure look={BROWSER} move="chatting" seed={492} />
      </group>
      {hotspotsIn("video-store").map((spot) => (
        <GamePad key={spot.id} spot={spot} onGame={onGame} />
      ))}
    </>
  );
}
