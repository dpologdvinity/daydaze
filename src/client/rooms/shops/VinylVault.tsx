// Vinyl Vault, the Gallery Row record shop: charcoal walls under a flyer
// collage, three long bins of record sleeves with hand-lettered dividers, wall
// racks of covers under track spots, a counter with two decks (the left one
// spins), a glass listening booth and Nico behind the counter. Layout comes
// from src/game/venues/dining/vinylVault.ts; the static fit-out is one merged group
// (vinyl/build.ts) and the sleeves are one instanced mesh. Part of the shops
// rooms (see ./README.md). Axes: +x east (the counter and booth), +z south
// (the door), -z north (the back wall); the room is centered on the origin.

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, type JSX } from "react";
import * as THREE from "three";
import type { Look } from "../../../game/avatar/look.ts";
import { ROOMS } from "../../../game/rooms.ts";
import { meshyDir } from "../../../game/city/street/meshyModels.ts";
import {
  BOOTH,
  BOUNDS,
  CLERK,
  SOUND_CROWN,
} from "../../../game/venues/dining/vinylVault.ts";
import { useReducedMotion } from "../../motion.ts";
import { isMesh } from "../../world/guards.ts";
import { disposeGroup, DOWN } from "./food/real/kit.ts";
import { AssetBoundary } from "../shared/AssetBoundary.tsx";
import { FootprintFallback } from "../shared/FootprintFallback.tsx";
import { CrowdFigure } from "../shared/CrowdFigure.tsx";
import { Floor, type PickHandler } from "../shared/Floor.tsx";
import { HdriLight } from "../shared/HdriLight.tsx";
import { MARQUEE, NeonText } from "../shared/Neon.tsx";
import { PortalPads } from "../shared/PortalPads.tsx";
import { Prop } from "../shared/Prop.tsx";
import { TalkingNpc } from "../shared/TalkingNpc.tsx";
import { ShopSet } from "../real/ShopSet.tsx";
import { sleeveTexture, spineMesh } from "../real/shop.ts";
import {
  DECK_TOP,
  DECK_X,
  DECK_Z,
  SLEEVE_COLORS,
  buildVinyl,
  ceilingMaterial,
  H,
} from "./vinyl/build.ts";

const { x0, x1, z0, z1 } = BOUNDS;
/** Room width (x) and depth (z) in meters. */
const W = x1 - x0;
const D = z1 - z0;

/** Nico, the clerk behind the counter. */
const CLERK_LOOK: Look = {
  skin: "#c48d68",
  hairStyle: "shag",
  hairColor: "#1b1014",
  lips: "lips-burgundy-cherry",
  brows: "brows-y2k-thin",
  outfit: "jeans",
  outfitColor: "#141018",
  shadow: "#ff2f9a",
};
/** The shopper digging through the bins, a recolor of the clerk's look. */
const DIGGER: Look = {
  ...CLERK_LOOK,
  skin: "#f3d4c4",
  hairStyle: "pigtails",
  hairColor: "#ff4fb3",
  outfit: "baby-tee-mini",
  outfitColor: "#3fe0d0",
  shadow: "#3fe0d0",
};

/**
 * The merged shop, its instanced record sleeves (with a shared detail
 * texture) and its one-sided ceiling, built once on mount and disposed on
 * unmount.
 */
function useShop() {
  const built = useMemo(() => {
    const { group, sleeves } = buildVinyl();
    // none of it takes clicks: only the floor does
    group.traverse((o) => {
      if (isMesh(o)) o.raycast = () => {};
    });
    const detail = sleeveTexture();
    const records = spineMesh(sleeves, SLEEVE_COLORS, 0.55, detail);
    const ceilingMat = ceilingMaterial();
    const ceiling = new THREE.Mesh(DOWN.clone(), ceilingMat);
    ceiling.position.set(0, H, 0);
    ceiling.scale.set(W, 1, D);
    ceiling.raycast = () => {};
    group.add(ceiling, records);
    return { group, records, detail, ceilingMat };
  }, []);
  useEffect(
    () => () => {
      disposeGroup(built.group);
      built.detail.dispose();
      const m = built.records.material;
      if (!Array.isArray(m)) m.dispose();
      built.records.dispose();
      built.ceilingMat.dispose();
    },
    [built],
  );
  return built.group;
}

/**
 * The downloaded props, each an instanced set with rows [x, y, z, yaw]: the
 * till on the counter (turned to face the clerk, north), a boombox and a
 * radio on the east wall shelves, a cassette deck and stool in the listening
 * booth, and crates in the south corners.
 */
function Props() {
  const bcx = (BOOTH.x0 + BOOTH.x1) / 2;
  const till = useMemo(() => [[7.05, 1.005, -0.75, Math.PI]] as const, []);
  const boombox = useMemo(
    () => [[x1 - 0.16, 1.72, -1.9, -Math.PI / 2]] as const,
    [],
  );
  const radio = useMemo(
    () => [[x1 - 0.16, 2.32, -2.4, -Math.PI / 2]] as const,
    [],
  );
  const cassette = useMemo(
    () => [[bcx + 0.35, 0.775, z0 + 0.4, 0.3]] as const,
    [bcx],
  );
  const stool = useMemo(() => [[bcx, 0, z0 + 1.4, 0]] as const, [bcx]);
  const crates = useMemo(
    () =>
      [
        [x0 + 0.6, 0, z1 - 0.7, 0.1],
        [x0 + 0.6, 0.3, z1 - 0.7, 0.4],
        [x0 + 1.3, 0, z1 - 0.7, 0],
        [x1 - 0.7, 0, z1 - 0.7, 0.2],
      ] as const,
    [],
  );
  return (
    <>
      <ShopSet
        model="CashRegister_01"
        width={0.4}
        depth={0.4}
        height={0.36}
        at={till}
      />
      <ShopSet
        model="boombox"
        width={0.5}
        depth={0.22}
        height={0.26}
        at={boombox}
      />
      <ShopSet
        model="vintage_radio_transceiver"
        width={0.36}
        depth={0.24}
        height={0.26}
        at={radio}
      />
      <ShopSet
        model="cassette_player"
        width={0.26}
        depth={0.2}
        height={0.1}
        at={cassette}
      />
      <ShopSet
        model="metal_stool_01"
        width={0.36}
        depth={0.36}
        height={0.65}
        at={stool}
      />
      <ShopSet
        model="wooden_crate_02"
        width={0.5}
        depth={0.4}
        height={0.3}
        at={crates}
      />
    </>
  );
}

/** The Meshy sound crown: an arch behind the counter's clerk (optional decor,
 * so a failed load leaves the shop as it was). Metal is lowered: the room's
 * light has little for it to reflect and it would render near black. */
function SoundCrown(): JSX.Element {
  const [x, z] = SOUND_CROWN.at;
  // a failed load leaves plain boxes over the blockers, not invisible walls
  return (
    <AssetBoundary
      fallback={
        <FootprintFallback
          footprints={SOUND_CROWN.legs}
          height={2}
          color="#5a3d78"
        />
      }
    >
      <Suspense fallback={null}>
        <Prop
          model="vinyl-vault-sound-crown"
          dir={meshyDir("vinyl-vault-sound-crown")}
          position={[x, 0, z]}
          metalness={0.3}
          {...SOUND_CROWN.fit}
        />
      </Suspense>
    </AssetBoundary>
  );
}

/**
 * Vinyl Vault on Gallery Row: charcoal walls under gig flyers, bins of
 * records to dig through, covers racked on the walls, a counter with two
 * decks (the left one has a spinning record), a listening booth and Nico
 * behind the counter under the Meshy sound crown.
 */
export function VinylVault({ onPick }: { onPick: PickHandler }): JSX.Element {
  const calm = useReducedMotion();
  const shop = useShop();
  const platter = useRef<THREE.Mesh>(null);
  // spin the left deck's record (rotation only, frame-rate independent),
  // still under reduced motion
  useFrame((_, dt) => {
    if (platter.current && !calm) platter.current.rotation.y += dt * 3.5;
  });
  return (
    <>
      <color attach="background" args={["#1a1208"]} />
      <HdriLight file="aft_lounge" intensity={0.25} />
      <hemisphereLight args={["#ffe9cf", "#5a4a3c", 2.6]} />
      {/* 3500 K track spots, stood in for by one warm light over the bins and
          an amber one at the counter */}
      <pointLight
        position={[-1.5, 2.8, -0.5]}
        color="#ffe0b8"
        intensity={9}
        distance={15}
      />
      <pointLight
        position={[5.8, 2.4, -0.8]}
        color="#ffb870"
        intensity={4}
        distance={7}
      />
      <Floor
        width={W}
        depth={D}
        color="#c4beb4"
        texture={{ id: "floor_tiles_06", scale: 0.9 }}
        matte
        roughness={0.7}
        low={{ metalness: 0, roughness: 0.55 }}
        onPick={onPick}
      />
      <PortalPads room={ROOMS["vinyl-vault"]} color="#ffe066" />
      <primitive object={shop} />
      <Props />
      <SoundCrown />
      {/* a record spinning on the left deck */}
      <mesh ref={platter} position={[DECK_X[0], DECK_TOP + 0.02, DECK_Z]}>
        <cylinderGeometry args={[0.18, 0.18, 0.012, 32]} />
        <meshStandardMaterial
          color="#141018"
          roughness={0.15}
          metalness={0.4}
        />
      </mesh>
      <NeonText
        text="VINYL VAULT"
        color="#ffe066"
        font={MARQUEE}
        width={3.4}
        k={2.6}
        position={[-1.5, 2.85, z0 + 0.06]}
      />
      <TalkingNpc
        name="Nico"
        role="cashier"
        look={CLERK_LOOK}
        mood="idle"
        at={[CLERK[0], 0, CLERK[1]]}
        rot={0}
        seed={471}
        greet
        context={{ venue: "vinyl-vault", neighborhood: "arts-district" }}
      />
      <group position={[-3, 0, -1]} rotation-y={Math.PI / 2}>
        <CrowdFigure look={DIGGER} move="chatting" seed={472} />
      </group>
    </>
  );
}
